"""Official Indian ITC(HS) Tariff Data Foundation (Phase 1)."""

from tariff_foundation.schema import DEFAULT_DB_PATH, init_db, get_connection
from tariff_foundation.validator import (
    ValidationError,
    validate_hs_code,
    validate_dataset_version,
    validate_itc_entry,
    validate_cbic_rate,
    validate_dgft_policy,
)
from tariff_foundation.ingest import (
    ingest_from_records,
    ingest_from_files,
    build_semantic_records,
    generate_coverage_report,
)

__all__ = [
    "DEFAULT_DB_PATH",
    "init_db",
    "get_connection",
    "ValidationError",
    "validate_hs_code",
    "validate_dataset_version",
    "validate_itc_entry",
    "validate_cbic_rate",
    "validate_dgft_policy",
    "ingest_from_records",
    "ingest_from_files",
    "build_semantic_records",
    "generate_coverage_report",
]
