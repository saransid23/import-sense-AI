import tempfile
import unittest
from pathlib import Path

from tariff_foundation.schema import init_db
from tariff_foundation.validator import (
    ValidationError,
    validate_hs_code,
    validate_cbic_rate,
)
from tariff_foundation.ingest import (
    ingest_from_records,
    ingest_from_files,
    build_semantic_records,
    generate_coverage_report,
)


class TestTariffFoundation(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmpdir.name) / "test_tariff.db"
        self.conn = init_db(self.db_path)

    def tearDown(self):
        self.conn.close()
        self.tmpdir.cleanup()

    def _base_versions(self):
        return [
            {
                "version_id": "ITC_2026_V1",
                "source_authority": "DGFT",
                "dataset_type": "itc_hs",
                "source_url": "https://dgft.gov.in/",
                "source_notification": "DGFT ITC(HS) 2026 Schedule-I",
                "effective_from": "2026-02-01",
                "retrieved_at": "2026-12-22T12:00:00Z",
                "is_current": True,
            },
            {
                "version_id": "CBIC_2025_V1",
                "source_authority": "CBIC",
                "dataset_type": "cbic_rates",
                "source_url": "https://taxinformation.cbic.gov.in/",
                "source_notification": "Finance Act 2025 / Notif. 07/2025-Cus",
                "effective_from": "2025-02-01",
                "effective_to": "2026-03-31",
                "retrieved_at": "2026-12-22T12:00:00Z",
                "is_current": False,
            },
            {
                "version_id": "CBIC_2026_V1",
                "source_authority": "CBIC",
                "dataset_type": "cbic_rates",
                "source_url": "https://taxinformation.cbic.gov.in/",
                "source_notification": "Finance Act 2026 / Notif. 03/2026-Cus",
                "effective_from": "2026-04-01",
                "retrieved_at": "2026-12-22T12:00:00Z",
                "is_current": True,
            },
            {
                "version_id": "DGFT_2023_V1",
                "source_authority": "DGFT",
                "dataset_type": "dgft_policy",
                "source_url": "https://dgft.gov.in/",
                "source_notification": "DGFT Notification No. 23/2023",
                "effective_from": "2023-08-03",
                "retrieved_at": "2026-12-22T12:00:00Z",
                "is_current": True,
            },
        ]

    def test_rejects_invalid_hs_codes_and_reserved_chapter_77(self):
        with self.assertRaises(ValidationError):
            validate_hs_code("9999")
        with self.assertRaises(ValidationError):
            validate_hs_code("77010000")
        with self.assertRaises(ValidationError):
            validate_hs_code("8471A")
        code, level, ch, hd, sub = validate_hs_code("84713010")
        self.assertEqual((code, level, ch, hd, sub), ("84713010", 8, "84", "8471", "847130"))

    def test_missing_rate_is_preserved_as_none_never_zero(self):
        rate = validate_cbic_rate({
            "hs_code": "84713010",
            "bcd_rate": None,
            "sws_rate": "",
            "igst_rate": 18,
            "effective_from": "2026-02-01",
            "source_url": "https://taxinformation.cbic.gov.in/",
            "source_notification": "Customs Tariff Act 1975",
            "dataset_version": "CBIC_2026_V1",
        })
        self.assertIsNone(rate["bcd_rate"])
        self.assertIsNone(rate["sws_rate"])
        self.assertEqual(rate["igst_rate"], 18.0)

    def test_preserves_historical_rates_and_rejects_overlapping_dates_and_duplicates(self):
        ingest_from_records(
            self.conn,
            versions=self._base_versions(),
            itc_entries=[
                {
                    "hs_code": "84713010",
                    "official_description": "Personal computer (laptop/notebook) weighing not more than 10 kg",
                    "effective_from": "2026-02-01",
                    "source_url": "https://dgft.gov.in/",
                    "source_notification": "DGFT ITC(HS) 2026",
                    "dataset_version": "ITC_2026_V1",
                },
                {
                    "hs_code": "98049000",
                    "official_description": "All dutiable articles imported for personal use, other",
                    "effective_from": "2026-02-01",
                    "source_url": "https://dgft.gov.in/",
                    "source_notification": "DGFT ITC(HS) 2026",
                    "dataset_version": "ITC_2026_V1",
                },
            ],
            cbic_rates=[
                {
                    "hs_code": "98049000",
                    "bcd_rate": 20,
                    "sws_rate": 0,
                    "igst_rate": 18,
                    "effective_from": "2025-02-01",
                    "effective_to": "2026-03-31",
                    "source_url": "https://taxinformation.cbic.gov.in/",
                    "source_notification": "Notif. 07/2025-Customs",
                    "dataset_version": "CBIC_2025_V1",
                },
                {
                    "hs_code": "98049000",
                    "bcd_rate": 10,
                    "sws_rate": 10,
                    "igst_rate": 18,
                    "effective_from": "2026-04-01",
                    "source_url": "https://taxinformation.cbic.gov.in/",
                    "source_notification": "Notif. 03/2026-Customs",
                    "dataset_version": "CBIC_2026_V1",
                },
            ],
            dgft_policies=[
                {
                    "hs_code": "84713010",
                    "import_policy_status": "Restricted",
                    "policy_conditions": "Import Authorisation via IMS required; 1-unit personal courier exempt.",
                    "effective_from": "2023-08-03",
                    "source_url": "https://dgft.gov.in/",
                    "source_notification": "DGFT Notification No. 23/2023",
                    "dataset_version": "DGFT_2023_V1",
                }
            ],
        )

        # Historical + current rates preserved
        rows = self.conn.execute(
            "SELECT bcd_rate, sws_rate, effective_from FROM cbic_duty_rates WHERE hs_code = '98049000' ORDER BY effective_from"
        ).fetchall()
        self.assertEqual(len(rows), 2)
        self.assertEqual((rows[0]["bcd_rate"], rows[0]["sws_rate"]), (20.0, 0.0))
        self.assertEqual((rows[1]["bcd_rate"], rows[1]["sws_rate"]), (10.0, 10.0))

        # Overlapping date window rejected
        with self.assertRaises(ValidationError):
            ingest_from_records(
                self.conn,
                cbic_rates=[
                    {
                        "hs_code": "98049000",
                        "bcd_rate": 15,
                        "sws_rate": 10,
                        "igst_rate": 18,
                        "effective_from": "2026-03-15",
                        "source_url": "https://taxinformation.cbic.gov.in/",
                        "source_notification": "Conflicting Notice",
                        "dataset_version": "CBIC_2026_V1",
                    }
                ],
            )

    def test_semantic_records_exclude_duty_rates_and_coverage_reports_all_98_chapters(self):
        ingest_from_records(
            self.conn,
            versions=self._base_versions(),
            itc_entries=[
                {
                    "hs_code": "84713010",
                    "official_description": "Personal computer (laptop/notebook)",
                    "effective_from": "2026-02-01",
                    "source_url": "https://dgft.gov.in/",
                    "dataset_version": "ITC_2026_V1",
                }
            ],
        )
        out_jsonl = Path(self.tmpdir.name) / "semantic.jsonl"
        records = build_semantic_records(self.conn, export_jsonl_path=out_jsonl)
        self.assertEqual(len(records), 1)
        self.assertNotIn("bcd_rate", records[0]["document_text"].lower())
        self.assertTrue(out_jsonl.exists())

        report = generate_coverage_report(self.conn)
        self.assertEqual(report["total_chapters_registered"], 98)
        self.assertEqual(report["active_chapters"], 97)
        self.assertEqual(report["reserved_chapters"], ["77"])
        self.assertEqual(report["covered_itc_chapters"], ["84"])
        self.assertEqual(report["missing_itc_chapters_count"], 96)

    def test_chapter84_sample_file_ingestion_and_csv_boolean_fix(self):
        sample_dir = Path(__file__).resolve().parents[1] / "data" / "chapter84_sample"
        counts = ingest_from_files(
            self.conn,
            versions_file=sample_dir / "versions.json",
            itc_file=sample_dir / "itc_hs_ch84.json",
            cbic_file=sample_dir / "cbic_rates_ch84.json",
            dgft_file=sample_dir / "dgft_policies_ch84.json",
            notes_file=sample_dir / "notes_ch84.json",
        )
        self.assertEqual(counts["itc_entries"], 8)
        self.assertEqual(counts["cbic_rates"], 4)
        self.assertEqual(counts["dgft_policies"], 5)
        self.assertEqual(counts["notes"], 1)

        # Verify NULL rate preserved for 84733099
        row = self.conn.execute(
            "SELECT bcd_rate, sws_rate, igst_rate FROM cbic_duty_rates WHERE hs_code = '84733099'"
        ).fetchone()
        self.assertIsNone(row["bcd_rate"])
        self.assertIsNone(row["sws_rate"])
        self.assertEqual(row["igst_rate"], 18.0)

        # Verify historical + current DGFT policies preserved for 84713010
        pols = self.conn.execute(
            "SELECT import_policy_status, effective_from FROM dgft_import_policies WHERE hs_code = '84713010' ORDER BY effective_from"
        ).fetchall()
        self.assertEqual([(p["import_policy_status"], p["effective_from"]) for p in pols], [
            ("Free", "2022-04-01"),
            ("Restricted", "2023-08-03"),
        ])

        # Verify CSV string '0' for is_current is stored as 0, not 1
        from tariff_foundation.validator import validate_dataset_version
        v = validate_dataset_version({
            "version_id": "CSV_TEST",
            "source_authority": "CBIC",
            "dataset_type": "cbic_rates",
            "source_url": "https://taxinformation.cbic.gov.in/",
            "effective_from": "2025-02-01",
            "retrieved_at": "2026-12-22T12:00:00Z",
            "is_current": "0",
        })
        self.assertEqual(v["is_current"], 0)

    def test_parse_official_chapter_pdf_multiline_pagebreak_and_rejections(self):
        import pymupdf
        from tariff_foundation.ingest import parse_official_chapter_pdf

        pdf_path = Path(self.tmpdir.name) / "ch84_sample.pdf"
        doc = pymupdf.open()
        p1 = doc.new_page()
        p1.insert_text((50, 60), "\n".join([
            "CHAPTER 84",
            "NOTES:",
            "6. For the purposes of heading 8471, automatic data processing machines.",
            "(a) Digital machines capable of storing programs.",
            "8471 Automatic data processing machines and units thereof",
            "- Portable automatic data processing machines:",
            "84713010 Personal computer (laptop/notebook)",
            "84715000 Processing units other than those of",
            "sub-heading 8471.41 or 8471.49; storage, input or output units.",
            "8443 32 90 Other printers, copying machines",
        ]))
        p2 = doc.new_page()
        p2.insert_text((50, 60), "\n".join([
            "capable of connecting to an ADP machine or network.",
            "84713010 Duplicate laptop line should be rejected",
            "84719000",
            "84733099 Other parts and accessories of heading 8471",
            "99010000 Invalid chapter 99 code",
        ]))
        doc.save(str(pdf_path))
        doc.close()

        parsed = parse_official_chapter_pdf(
            pdf_path,
            source_url="https://dgft.gov.in/",
            effective_from="2026-02-01",
            dataset_version="DGFT_ITCHS_CH84_2026",
            source_notification="DGFT ITC(HS) 2026 Ch. 84",
        )
        records = {r["hs_code"]: r for r in parsed["records"]}
        rejected = parsed["rejected"]

        # Valid entries extracted with exact codes, multi-line text, punctuation, and page refs
        self.assertEqual(set(records.keys()), {"84713010", "84715000", "84433290", "84733099"})
        self.assertEqual(records["84713010"]["source_page"], "1")
        self.assertIn("sub-heading 8471.41 or 8471.49; storage, input or output units.", records["84715000"]["official_description"])
        self.assertEqual(records["84433290"]["source_page"], "1-2")
        self.assertIn("capable of connecting to an ADP machine or network.", records["84433290"]["official_description"])

        # Rejected duplicate, empty description, and invalid chapter
        rejected_reasons = {(r["hs_code"], r["reason"]) for r in rejected}
        self.assertTrue(any(c == "84713010" and reason == "duplicate_hs_code" for c, reason in rejected_reasons))
        self.assertTrue(any(c == "84719000" and "Empty" in reason for c, reason in rejected_reasons))
        self.assertTrue(any(c == "99010000" and "01-98" in reason for c, reason in rejected_reasons))

    def test_reingestion_does_not_duplicate_or_overwrite_historical_versions(self):
        sample_dir = Path(__file__).resolve().parents[1] / "data" / "chapter84_sample"
        ingest_from_files(
            self.conn,
            versions_file=sample_dir / "versions.json",
            itc_file=sample_dir / "itc_hs_ch84.json",
            cbic_file=sample_dir / "cbic_rates_ch84.json",
            dgft_file=sample_dir / "dgft_policies_ch84.json",
        )
        with self.assertRaises(ValidationError):
            ingest_from_files(
                self.conn,
                versions_file=sample_dir / "versions.json",
                itc_file=sample_dir / "itc_hs_ch84.json",
            )
        count_itc = self.conn.execute("SELECT COUNT(*) FROM itc_hs_entries").fetchone()[0]
        count_pol = self.conn.execute("SELECT COUNT(*) FROM dgft_import_policies").fetchone()[0]
        self.assertEqual(count_itc, 8)
        self.assertEqual(count_pol, 5)

    def test_batch1_chapters_84_85_61_to_64_separate_coverage_and_sample_only_status(self):
        ch84_dir = Path(__file__).resolve().parents[1] / "data" / "chapter84_sample"
        batch1_dir = Path(__file__).resolve().parents[1] / "data" / "batch1_chapters"
        ingest_from_files(
            self.conn,
            versions_file=ch84_dir / "versions.json",
            itc_file=ch84_dir / "itc_hs_ch84.json",
            cbic_file=ch84_dir / "cbic_rates_ch84.json",
            dgft_file=ch84_dir / "dgft_policies_ch84.json",
            notes_file=ch84_dir / "notes_ch84.json",
        )
        ingest_from_files(
            self.conn,
            versions_file=batch1_dir / "versions.json",
            itc_file=batch1_dir / "itc_hs_batch1.json",
            cbic_file=batch1_dir / "cbic_rates_batch1.json",
            dgft_file=batch1_dir / "dgft_policies_batch1.json",
        )

        report = generate_coverage_report(self.conn)
        expected_batch = ["61", "62", "63", "64", "84", "85"]
        self.assertEqual(report["covered_itc_chapters"], expected_batch)
        self.assertEqual(report["covered_cbic_chapters"], expected_batch)
        self.assertEqual(report["covered_dgft_chapters"], expected_batch)
        self.assertEqual(report["missing_itc_chapters_count"], 91)

        ch_map = {c["chapter_code"]: c for c in report["per_chapter"]}
        for ch in expected_batch:
            self.assertEqual(ch_map[ch]["completeness_status"], "sample_only")

        # Verify NULL preserved for conditional IGST / BCD
        row_61 = self.conn.execute("SELECT bcd_rate, igst_rate FROM cbic_duty_rates WHERE hs_code = '61091000'").fetchone()
        self.assertEqual(row_61["bcd_rate"], 20.0)
        self.assertIsNone(row_61["igst_rate"])
        row_8518 = self.conn.execute("SELECT bcd_rate, igst_rate FROM cbic_duty_rates WHERE hs_code = '85183000'").fetchone()
        self.assertIsNone(row_8518["bcd_rate"])
        self.assertEqual(row_8518["igst_rate"], 18.0)
