"""Strict validation rules for Indian ITC(HS), CBIC duty rates, and DGFT import policies."""

import re
from datetime import date
from typing import Any, Optional, Tuple


class ValidationError(ValueError):
    """Raised when a tariff record fails structural, date, or source validation."""


VALID_POLICY_STATUSES = {"Free", "Restricted", "Prohibited", "Canalised", "STE"}
VALID_AUTHORITIES = {"DGFT", "CBIC", "ICEGATE", "WCO_ITC"}
VALID_DATASET_TYPES = {"itc_hs", "cbic_rates", "dgft_policy", "notes"}


def validate_iso_date(value: Any, field_name: str = "effective_from") -> str:
    if not value or not isinstance(value, str):
        raise ValidationError(f"Missing or invalid {field_name}: must be YYYY-MM-DD")
    text = value.strip()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        raise ValidationError(f"Invalid {field_name} '{value}': expected YYYY-MM-DD")
    try:
        date.fromisoformat(text)
    except ValueError as exc:
        raise ValidationError(f"Invalid calendar date for {field_name}: '{value}'") from exc
    return text


def validate_http_url(url: Any, field_name: str = "source_url") -> str:
    if not url or not isinstance(url, str):
        raise ValidationError(f"Missing {field_name}")
    text = url.strip()
    if not (text.startswith("https://") or text.startswith("http://")):
        raise ValidationError(f"Invalid {field_name} '{url}': must be HTTP/HTTPS")
    return text


def validate_hs_code(hs_code: Any, allow_2_digit: bool = False) -> Tuple[str, int, str, str, Optional[str]]:
    """
    Validate an Indian ITC(HS) code.
    Returns (hs_code, hs_level, chapter_code, heading_code, subheading_code).
    """
    if not isinstance(hs_code, str):
        hs_code = str(hs_code) if hs_code is not None else ""
    code = hs_code.strip()
    allowed_lengths = (2, 4, 6, 8) if allow_2_digit else (4, 6, 8)
    if not code.isdigit() or len(code) not in allowed_lengths:
        raise ValidationError(
            f"Invalid HS code '{hs_code}': must be numeric with length in {allowed_lengths}"
        )

    chapter_num = int(code[:2])
    if chapter_num < 1 or chapter_num > 98:
        raise ValidationError(
            f"Invalid HS chapter '{code[:2]}' in '{hs_code}': only chapters 01-98 are valid"
        )
    if chapter_num == 77:
        raise ValidationError("Chapter 77 is reserved in the Harmonized System and cannot carry entries")

    chapter_code = code[:2]
    heading_code = code[:4] if len(code) >= 4 else code
    subheading_code = code[:6] if len(code) >= 6 else None
    return code, len(code), chapter_code, heading_code, subheading_code


def _validate_optional_rate(value: Any, field_name: str) -> Optional[float]:
    """Return None when rate is missing (never coerce None to 0), or float >= 0."""
    if value is None or (isinstance(value, str) and value.strip() == ""):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"Invalid {field_name} '{value}': must be numeric or null") from exc
    if num < 0:
        raise ValidationError(f"Invalid {field_name} '{value}': cannot be negative")
    return num


def _validate_date_window(eff_from: str, eff_to: Optional[str]) -> Optional[str]:
    if eff_to is None or (isinstance(eff_to, str) and eff_to.strip() == ""):
        return None
    to_clean = validate_iso_date(eff_to, "effective_to")
    if date.fromisoformat(to_clean) < date.fromisoformat(eff_from):
        raise ValidationError(f"effective_to ({to_clean}) cannot precede effective_from ({eff_from})")
    return to_clean


def check_date_overlap(
    existing_windows: list[Tuple[str, Optional[str], str]],
    new_from: str,
    new_to: Optional[str],
    new_version: str,
    hs_code: str,
) -> None:
    """Reject conflicting/overlapping effective date windows for the same HS code."""
    n_start = date.fromisoformat(new_from)
    n_end = date.fromisoformat(new_to) if new_to else date.max

    for ex_from, ex_to, ex_ver in existing_windows:
        if ex_ver == new_version and ex_from == new_from:
            raise ValidationError(
                f"Duplicate entry for HS {hs_code} with effective_from={new_from} in version {new_version}"
            )
        e_start = date.fromisoformat(ex_from)
        e_end = date.fromisoformat(ex_to) if ex_to else date.max
        if n_start <= e_end and e_start <= n_end:
            raise ValidationError(
                f"Conflicting effective dates for HS {hs_code}: "
                f"[{new_from}..{new_to or 'open'}] overlaps [{ex_from}..{ex_to or 'open'}] ({ex_ver})"
            )


def validate_dataset_version(meta: dict) -> dict:
    version_id = str(meta.get("version_id") or "").strip()
    if not version_id:
        raise ValidationError("dataset_version.version_id is required")

    authority = str(meta.get("source_authority") or "").strip()
    if authority not in VALID_AUTHORITIES:
        raise ValidationError(f"Invalid source_authority '{authority}': must be one of {sorted(VALID_AUTHORITIES)}")

    dtype = str(meta.get("dataset_type") or "").strip()
    if dtype not in VALID_DATASET_TYPES:
        raise ValidationError(f"Invalid dataset_type '{dtype}': must be one of {sorted(VALID_DATASET_TYPES)}")

    source_url = validate_http_url(meta.get("source_url"), "source_url")
    eff_from = validate_iso_date(meta.get("effective_from"), "effective_from")
    eff_to = _validate_date_window(eff_from, meta.get("effective_to"))
    retrieved_at = str(meta.get("retrieved_at") or "").strip()
    if not retrieved_at:
        raise ValidationError("retrieved_at timestamp is required")

    raw_current = meta.get("is_current")
    if isinstance(raw_current, str):
        is_current = 1 if raw_current.strip().lower() in {"1", "true", "yes"} else 0
    else:
        is_current = 1 if raw_current else 0
    return {
        "version_id": version_id,
        "source_authority": authority,
        "dataset_type": dtype,
        "source_url": source_url,
        "source_notification": (str(meta.get("source_notification")).strip() if meta.get("source_notification") else None),
        "effective_from": eff_from,
        "effective_to": eff_to,
        "retrieved_at": retrieved_at,
        "is_current": is_current,
        "notes": meta.get("notes"),
    }


def validate_itc_entry(entry: dict) -> dict:
    code, level, chapter, heading, subheading = validate_hs_code(entry.get("hs_code"))
    desc = str(entry.get("official_description") or "").strip()
    if len(desc) < 3:
        raise ValidationError(f"Missing or empty official_description for HS {code}")
    eff_from = validate_iso_date(entry.get("effective_from"), "effective_from")
    eff_to = _validate_date_window(eff_from, entry.get("effective_to"))
    source_url = validate_http_url(entry.get("source_url"))
    version_id = str(entry.get("dataset_version") or "").strip()
    if not version_id:
        raise ValidationError(f"Missing dataset_version for HS {code}")

    return {
        "hs_code": code,
        "hs_level": level,
        "chapter_code": chapter,
        "heading_code": heading,
        "subheading_code": subheading,
        "official_description": desc,
        "unit": (str(entry.get("unit")).strip() if entry.get("unit") else None),
        "source_page": (str(entry.get("source_page")).strip() if entry.get("source_page") else None),
        "effective_from": eff_from,
        "effective_to": eff_to,
        "source_url": source_url,
        "source_notification": (str(entry.get("source_notification")).strip() if entry.get("source_notification") else None),
        "dataset_version": version_id,
    }


def validate_cbic_rate(rate: dict) -> dict:
    code, _, _, _, _ = validate_hs_code(rate.get("hs_code"))
    eff_from = validate_iso_date(rate.get("effective_from"), "effective_from")
    eff_to = _validate_date_window(eff_from, rate.get("effective_to"))
    source_url = validate_http_url(rate.get("source_url"))
    notif = str(rate.get("source_notification") or "").strip()
    if not notif:
        raise ValidationError(f"Missing source_notification for CBIC rate on HS {code}")
    version_id = str(rate.get("dataset_version") or "").strip()
    if not version_id:
        raise ValidationError(f"Missing dataset_version for CBIC rate on HS {code}")

    # Never coerce None to 0
    bcd = _validate_optional_rate(rate.get("bcd_rate"), "bcd_rate")
    sws = _validate_optional_rate(rate.get("sws_rate"), "sws_rate")
    igst = _validate_optional_rate(rate.get("igst_rate"), "igst_rate")
    aidc = _validate_optional_rate(rate.get("aidc_rate"), "aidc_rate")

    return {
        "hs_code": code,
        "bcd_rate": bcd,
        "sws_rate": sws,
        "igst_rate": igst,
        "aidc_rate": aidc,
        "other_duty_notes": rate.get("other_duty_notes"),
        "effective_from": eff_from,
        "effective_to": eff_to,
        "source_url": source_url,
        "source_notification": notif,
        "dataset_version": version_id,
    }


def validate_dgft_policy(policy: dict) -> dict:
    code, _, _, _, _ = validate_hs_code(policy.get("hs_code"))
    status = str(policy.get("import_policy_status") or "").strip()
    if status not in VALID_POLICY_STATUSES:
        raise ValidationError(
            f"Invalid import_policy_status '{status}' for HS {code}: must be one of {sorted(VALID_POLICY_STATUSES)}"
        )
    eff_from = validate_iso_date(policy.get("effective_from"), "effective_from")
    eff_to = _validate_date_window(eff_from, policy.get("effective_to"))
    source_url = validate_http_url(policy.get("source_url"))
    notif = str(policy.get("source_notification") or "").strip()
    if not notif:
        raise ValidationError(f"Missing source_notification for DGFT policy on HS {code}")
    version_id = str(policy.get("dataset_version") or "").strip()
    if not version_id:
        raise ValidationError(f"Missing dataset_version for DGFT policy on HS {code}")

    return {
        "hs_code": code,
        "import_policy_status": status,
        "policy_conditions": policy.get("policy_conditions"),
        "effective_from": eff_from,
        "effective_to": eff_to,
        "source_url": source_url,
        "source_notification": notif,
        "dataset_version": version_id,
    }
