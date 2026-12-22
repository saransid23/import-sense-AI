"""Reproducible ingestion pipeline, semantic-record builder, and Chapters 01-98 coverage report."""

import argparse
import csv
import json
import re
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Union

from tariff_foundation.chapters_01_98 import SECTIONS, CHAPTERS
from tariff_foundation.schema import DEFAULT_DB_PATH, init_db
from tariff_foundation.validator import (
    ValidationError,
    check_date_overlap,
    validate_cbic_rate,
    validate_dataset_version,
    validate_dgft_policy,
    validate_hs_code,
    validate_http_url,
    validate_iso_date,
    validate_itc_entry,
)


def seed_sections_and_chapters(conn: sqlite3.Connection) -> None:
    conn.executemany(
        "INSERT OR IGNORE INTO hs_sections (section_code, title) VALUES (?, ?)",
        SECTIONS,
    )
    conn.executemany(
        "INSERT OR IGNORE INTO hs_chapters (chapter_code, section_code, title, is_reserved) VALUES (?, ?, ?, ?)",
        CHAPTERS,
    )
    conn.commit()


def _upsert_dataset_version(conn: sqlite3.Connection, version_meta: dict) -> None:
    clean = validate_dataset_version(version_meta)
    conn.execute(
        """
        INSERT INTO dataset_versions (
            version_id, source_authority, dataset_type, source_url,
            source_notification, effective_from, effective_to, retrieved_at, is_current, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(version_id) DO UPDATE SET
            source_url = excluded.source_url,
            source_notification = excluded.source_notification,
            effective_from = excluded.effective_from,
            effective_to = excluded.effective_to,
            retrieved_at = excluded.retrieved_at,
            is_current = excluded.is_current,
            notes = excluded.notes
        """,
        (
            clean["version_id"],
            clean["source_authority"],
            clean["dataset_type"],
            clean["source_url"],
            clean["source_notification"],
            clean["effective_from"],
            clean["effective_to"],
            clean["retrieved_at"],
            clean["is_current"],
            clean["notes"],
        ),
    )


def ingest_from_records(
    conn: sqlite3.Connection,
    versions: Optional[list[dict]] = None,
    itc_entries: Optional[list[dict]] = None,
    cbic_rates: Optional[list[dict]] = None,
    dgft_policies: Optional[list[dict]] = None,
    notes: Optional[list[dict]] = None,
) -> dict:
    """Validate and ingest structured ITC(HS), CBIC, DGFT, and note records."""
    seed_sections_and_chapters(conn)
    counts = {"versions": 0, "itc_entries": 0, "cbic_rates": 0, "dgft_policies": 0, "notes": 0}

    for v in versions or []:
        _upsert_dataset_version(conn, v)
        counts["versions"] += 1

    for raw in itc_entries or []:
        clean = validate_itc_entry(raw)
        existing = conn.execute(
            "SELECT effective_from, effective_to, dataset_version FROM itc_hs_entries WHERE hs_code = ?",
            (clean["hs_code"],),
        ).fetchall()
        check_date_overlap(
            [(r["effective_from"], r["effective_to"], r["dataset_version"]) for r in existing],
            clean["effective_from"],
            clean["effective_to"],
            clean["dataset_version"],
            clean["hs_code"],
        )
        conn.execute(
            """
            INSERT INTO itc_hs_entries (
                hs_code, hs_level, chapter_code, heading_code, subheading_code,
                official_description, unit, source_page, effective_from, effective_to,
                source_url, source_notification, dataset_version
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                clean["hs_code"],
                clean["hs_level"],
                clean["chapter_code"],
                clean["heading_code"],
                clean["subheading_code"],
                clean["official_description"],
                clean["unit"],
                clean["source_page"],
                clean["effective_from"],
                clean["effective_to"],
                clean["source_url"],
                clean["source_notification"],
                clean["dataset_version"],
            ),
        )
        counts["itc_entries"] += 1

    for raw in cbic_rates or []:
        clean = validate_cbic_rate(raw)
        existing = conn.execute(
            "SELECT effective_from, effective_to, dataset_version FROM cbic_duty_rates WHERE hs_code = ?",
            (clean["hs_code"],),
        ).fetchall()
        check_date_overlap(
            [(r["effective_from"], r["effective_to"], r["dataset_version"]) for r in existing],
            clean["effective_from"],
            clean["effective_to"],
            clean["dataset_version"],
            clean["hs_code"],
        )
        conn.execute(
            """
            INSERT INTO cbic_duty_rates (
                hs_code, bcd_rate, sws_rate, igst_rate, aidc_rate, other_duty_notes,
                effective_from, effective_to, source_url, source_notification, dataset_version
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                clean["hs_code"],
                clean["bcd_rate"],
                clean["sws_rate"],
                clean["igst_rate"],
                clean["aidc_rate"],
                clean["other_duty_notes"],
                clean["effective_from"],
                clean["effective_to"],
                clean["source_url"],
                clean["source_notification"],
                clean["dataset_version"],
            ),
        )
        counts["cbic_rates"] += 1

    for raw in dgft_policies or []:
        clean = validate_dgft_policy(raw)
        existing = conn.execute(
            "SELECT effective_from, effective_to, dataset_version FROM dgft_import_policies WHERE hs_code = ?",
            (clean["hs_code"],),
        ).fetchall()
        check_date_overlap(
            [(r["effective_from"], r["effective_to"], r["dataset_version"]) for r in existing],
            clean["effective_from"],
            clean["effective_to"],
            clean["dataset_version"],
            clean["hs_code"],
        )
        conn.execute(
            """
            INSERT INTO dgft_import_policies (
                hs_code, import_policy_status, policy_conditions,
                effective_from, effective_to, source_url, source_notification, dataset_version
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                clean["hs_code"],
                clean["import_policy_status"],
                clean["policy_conditions"],
                clean["effective_from"],
                clean["effective_to"],
                clean["source_url"],
                clean["source_notification"],
                clean["dataset_version"],
            ),
        )
        counts["dgft_policies"] += 1

    for raw in notes or []:
        scope_type = str(raw.get("scope_type") or "").strip()
        scope_code = str(raw.get("scope_code") or "").strip()
        note_text = str(raw.get("note_text") or "").strip()
        if scope_type not in {"section", "chapter"} or not scope_code or not note_text:
            raise ValidationError("Invalid hs_notes record: requires scope_type, scope_code, and note_text")
        eff_from = validate_iso_date(raw.get("effective_from"), "effective_from")
        eff_to = validate_iso_date(raw.get("effective_to"), "effective_to") if raw.get("effective_to") else None
        source_url = validate_http_url(raw.get("source_url"))
        conn.execute(
            """
            INSERT INTO hs_notes (
                scope_type, scope_code, note_number, note_text,
                effective_from, effective_to, source_url, source_notification, dataset_version
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                scope_type,
                scope_code,
                raw.get("note_number"),
                note_text,
                eff_from,
                eff_to,
                source_url,
                raw.get("source_notification"),
                raw["dataset_version"],
            ),
        )
        counts["notes"] += 1

    conn.commit()
    return counts


def _load_structured_file(path: Union[str, Path]) -> list[dict]:
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"Tariff source file not found: {p}")
    if p.suffix.lower() == ".json":
        data = json.loads(p.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else data.get("records", [])
    if p.suffix.lower() == ".csv":
        with p.open("r", encoding="utf-8-sig", newline="") as f:
            return [dict(row) for row in csv.DictReader(f)]
    raise ValidationError(f"Unsupported file format '{p.suffix}': expected .json or .csv")


def _is_pdf_boilerplate_or_non_entry(line: str) -> bool:
    """Detect page headers, footers, chapter headings, notes, and dashed group headers."""
    stripped = line.strip()
    if not stripped:
        return True
    lower = stripped.lower()
    if re.match(r"^page\s+\d+(\s+of\s+\d+)?$", lower):
        return True
    if lower in {"tariffs", "tariff item", "description of goods", "unit", "import policy", "itc (hs)", "itc(hs)"}:
        return True
    if re.match(r"^(chapter|section)\s+[0-9ivxlcdm]+\b", lower):
        return True
    if re.match(r"^notes?\s*:?$", lower):
        return True
    if re.match(r"^\d+\.\s+(in|for the purposes|this chapter|throughout|heading)\b", lower):
        return True
    if re.match(r"^\([a-z0-9]+\)\s+", stripped):
        return True
    # 4-digit heading, 6-digit subheading, or dashed intermediate group header (e.g. "8471  Automatic..." or "- Portable...")
    if re.match(r"^\d{4}(\s+\d{2})?\s+\D", stripped):
        return True
    if re.match(r"^[-–—]{1,4}\s+\S", stripped):
        return True
    return False


def parse_official_chapter_pdf(
    pdf_path: Union[str, Path],
    source_url: str,
    effective_from: str,
    dataset_version: str,
    source_notification: Optional[str] = None,
) -> dict:
    """
    Extract 8-digit ITC(HS) rows from an official DGFT/CBIC chapter PDF using PyMuPDF.
    Supports multi-line wrapped descriptions and page breaks, preserves punctuation
    and source_page references, and rejects malformed, empty, or duplicate codes.
    Returns {"records": [...], "rejected": [...]}.
    """
    import pymupdf

    doc = pymupdf.open(str(pdf_path))
    records = []
    rejected = []
    seen_codes: set[str] = set()
    current: Optional[dict] = None

    # Matches 8-digit code (plain 84713010 or spaced/dotted 8471 30 10 / 8471.30.10) with optional description
    code_line_re = re.compile(r"^\s*(\d{4}[\s.]?\d{2}[\s.]?\d{2})(?:\s+(.*))?$")

    def flush_current() -> None:
        nonlocal current
        if current is None:
            return
        raw_code = current["hs_code"]
        desc = " ".join(part for part in current["desc_parts"] if part).strip()
        desc = re.sub(r"\s+", " ", desc)
        page_ref = (
            str(current["start_page"])
            if current["start_page"] == current["end_page"]
            else f"{current['start_page']}-{current['end_page']}"
        )
        try:
            validate_hs_code(raw_code)
        except ValidationError as exc:
            rejected.append({
                "hs_code": raw_code,
                "page": page_ref,
                "reason": str(exc),
                "raw_line": current["raw_line"],
            })
            current = None
            return

        if len(desc) < 3:
            rejected.append({
                "hs_code": raw_code,
                "page": page_ref,
                "reason": "Empty or missing description",
                "raw_line": current["raw_line"],
            })
            current = None
            return

        if raw_code in seen_codes:
            rejected.append({
                "hs_code": raw_code,
                "page": page_ref,
                "reason": "duplicate_hs_code",
                "raw_line": current["raw_line"],
            })
            current = None
            return

        seen_codes.add(raw_code)
        records.append({
            "hs_code": raw_code,
            "official_description": desc,
            "source_page": page_ref,
            "effective_from": effective_from,
            "source_url": source_url,
            "source_notification": source_notification,
            "dataset_version": dataset_version,
        })
        current = None

    for page_idx, page in enumerate(doc, start=1):
        for raw_line in page.get_text("text").splitlines():
            line = raw_line.strip()
            if not line:
                continue

            m = code_line_re.match(line)
            if m:
                flush_current()
                norm_code = re.sub(r"[\s.]", "", m.group(1))
                rest = (m.group(2) or "").strip()
                current = {
                    "hs_code": norm_code,
                    "desc_parts": [rest] if rest else [],
                    "start_page": page_idx,
                    "end_page": page_idx,
                    "raw_line": line,
                }
                continue

            if _is_pdf_boilerplate_or_non_entry(line):
                flush_current()
                continue

            if current is not None:
                current["desc_parts"].append(line)
                current["end_page"] = page_idx

    flush_current()
    doc.close()
    return {"records": records, "rejected": rejected}


def ingest_from_files(
    conn: sqlite3.Connection,
    versions_file: Optional[Union[str, Path]] = None,
    itc_file: Optional[Union[str, Path]] = None,
    cbic_file: Optional[Union[str, Path]] = None,
    dgft_file: Optional[Union[str, Path]] = None,
    notes_file: Optional[Union[str, Path]] = None,
) -> dict:
    return ingest_from_records(
        conn,
        versions=_load_structured_file(versions_file) if versions_file else None,
        itc_entries=_load_structured_file(itc_file) if itc_file else None,
        cbic_rates=_load_structured_file(cbic_file) if cbic_file else None,
        dgft_policies=_load_structured_file(dgft_file) if dgft_file else None,
        notes=_load_structured_file(notes_file) if notes_file else None,
    )


def build_semantic_records(
    conn: sqlite3.Connection,
    export_jsonl_path: Optional[Union[str, Path]] = None,
) -> list[dict]:
    """
    Build semantic-search-ready records from official ITC(HS) descriptions,
    Section/Chapter hierarchy, and Notes. Does NOT include duty rates as
    classification evidence and does NOT overwrite existing FAISS indexes.
    """
    rows = conn.execute(
        """
        SELECT
            e.hs_code, e.hs_level, e.chapter_code, e.heading_code, e.subheading_code,
            e.official_description, e.effective_from, e.effective_to,
            e.source_url, e.dataset_version,
            c.title AS chapter_title, s.section_code, s.title AS section_title
        FROM itc_hs_entries e
        JOIN hs_chapters c ON c.chapter_code = e.chapter_code
        JOIN hs_sections s ON s.section_code = c.section_code
        ORDER BY e.hs_code, e.effective_from
        """
    ).fetchall()

    now_iso = datetime.now(timezone.utc).isoformat()
    built = []
    for r in rows:
        record_id = f"{r['hs_code']}_{r['effective_from']}_{r['dataset_version']}"
        doc_text = (
            f"ITC(HS) {r['hs_code']} (Level {r['hs_level']}) | "
            f"Section {r['section_code']}: {r['section_title']} | "
            f"Chapter {r['chapter_code']}: {r['chapter_title']} | "
            f"Description: {r['official_description']}"
        )
        metadata = {
            "hs_code": r["hs_code"],
            "hs_level": r["hs_level"],
            "chapter_code": r["chapter_code"],
            "heading_code": r["heading_code"],
            "subheading_code": r["subheading_code"],
            "section_code": r["section_code"],
            "effective_from": r["effective_from"],
            "effective_to": r["effective_to"],
            "source_url": r["source_url"],
            "dataset_version": r["dataset_version"],
        }
        conn.execute(
            """
            INSERT OR REPLACE INTO semantic_records (
                record_id, hs_code, chapter_code, heading_code,
                document_text, metadata_json, dataset_version, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record_id,
                r["hs_code"],
                r["chapter_code"],
                r["heading_code"],
                doc_text,
                json.dumps(metadata),
                r["dataset_version"],
                now_iso,
            ),
        )
        built.append({"record_id": record_id, "document_text": doc_text, "metadata": metadata})

    conn.commit()

    if export_jsonl_path:
        out = Path(export_jsonl_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open("w", encoding="utf-8") as f:
            for item in built:
                f.write(json.dumps(item) + "\n")

    return built


def generate_coverage_report(conn: sqlite3.Connection) -> dict:
    """Generate Chapters 01-98 coverage and missing-data report."""
    chapters = conn.execute(
        "SELECT chapter_code, section_code, title, is_reserved FROM hs_chapters ORDER BY chapter_code"
    ).fetchall()

    itc_counts = {
        r["chapter_code"]: r["cnt"]
        for r in conn.execute("SELECT chapter_code, COUNT(*) AS cnt FROM itc_hs_entries GROUP BY chapter_code")
    }
    cbic_counts = {
        r["ch"]: r["cnt"]
        for r in conn.execute("SELECT substr(hs_code, 1, 2) AS ch, COUNT(*) AS cnt FROM cbic_duty_rates GROUP BY ch")
    }
    dgft_counts = {
        r["ch"]: r["cnt"]
        for r in conn.execute("SELECT substr(hs_code, 1, 2) AS ch, COUNT(*) AS cnt FROM dgft_import_policies GROUP BY ch")
    }

    per_chapter = []
    covered_itc_chapters = []
    covered_cbic_chapters = []
    covered_dgft_chapters = []
    missing_itc_chapters = []
    missing_cbic_chapters = []
    missing_dgft_chapters = []

    for ch in chapters:
        code = ch["chapter_code"]
        reserved = bool(ch["is_reserved"])
        itc_n = itc_counts.get(code, 0)
        cbic_n = cbic_counts.get(code, 0)
        dgft_n = dgft_counts.get(code, 0)
        completeness = (
            "reserved" if reserved
            else "missing" if (itc_n == 0 and cbic_n == 0 and dgft_n == 0)
            else "sample_only"
        )
        per_chapter.append({
            "chapter_code": code,
            "section_code": ch["section_code"],
            "title": ch["title"],
            "is_reserved": reserved,
            "completeness_status": completeness,
            "itc_entries": itc_n,
            "cbic_rates": cbic_n,
            "dgft_policies": dgft_n,
        })
        if not reserved:
            if itc_n > 0:
                covered_itc_chapters.append(code)
            else:
                missing_itc_chapters.append(code)
            if cbic_n > 0:
                covered_cbic_chapters.append(code)
            else:
                missing_cbic_chapters.append(code)
            if dgft_n > 0:
                covered_dgft_chapters.append(code)
            else:
                missing_dgft_chapters.append(code)

    return {
        "total_chapters_registered": len(chapters),
        "active_chapters": len([c for c in chapters if not c["is_reserved"]]),
        "reserved_chapters": [c["chapter_code"] for c in chapters if c["is_reserved"]],
        "covered_itc_chapters_count": len(covered_itc_chapters),
        "covered_itc_chapters": covered_itc_chapters,
        "covered_cbic_chapters_count": len(covered_cbic_chapters),
        "covered_cbic_chapters": covered_cbic_chapters,
        "covered_dgft_chapters_count": len(covered_dgft_chapters),
        "covered_dgft_chapters": covered_dgft_chapters,
        "missing_itc_chapters_count": len(missing_itc_chapters),
        "missing_itc_chapters": missing_itc_chapters,
        "missing_cbic_rate_chapters_count": len(missing_cbic_chapters),
        "missing_dgft_policy_chapters_count": len(missing_dgft_chapters),
        "per_chapter": per_chapter,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest official Indian ITC(HS), CBIC, and DGFT tariff datasets.")
    parser.add_argument("--db", default=str(DEFAULT_DB_PATH), help="Path to SQLite tariff_foundation.db")
    parser.add_argument("--versions-file", help="Path to dataset_versions JSON/CSV")
    parser.add_argument("--itc-file", help="Path to ITC(HS) entries JSON/CSV")
    parser.add_argument("--cbic-file", help="Path to CBIC duty rates JSON/CSV")
    parser.add_argument("--dgft-file", help="Path to DGFT import policies JSON/CSV")
    parser.add_argument("--notes-file", help="Path to section/chapter notes JSON/CSV")
    parser.add_argument("--export-semantic", help="Optional JSONL path for semantic-search-ready records")
    parser.add_argument("--report", action="store_true", help="Print Chapters 01-98 coverage & missing-data report")
    args = parser.parse_args()

    conn = init_db(args.db)
    try:
        seed_sections_and_chapters(conn)
        if any([args.versions_file, args.itc_file, args.cbic_file, args.dgft_file, args.notes_file]):
            counts = ingest_from_files(
                conn,
                versions_file=args.versions_file,
                itc_file=args.itc_file,
                cbic_file=args.cbic_file,
                dgft_file=args.dgft_file,
                notes_file=args.notes_file,
            )
            print("Ingested:", json.dumps(counts))
        if args.export_semantic:
            built = build_semantic_records(conn, export_jsonl_path=args.export_semantic)
            print(f"Built {len(built)} semantic-search-ready records -> {args.export_semantic}")
        if args.report or not any([args.versions_file, args.itc_file, args.cbic_file, args.dgft_file, args.notes_file, args.export_semantic]):
            report = generate_coverage_report(conn)
            summary = {k: v for k, v in report.items() if k != "per_chapter"}
            print(json.dumps(summary, indent=2))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
