"""SQLite schema for the Official Indian ITC(HS), CBIC Duty, and DGFT Policy Foundation."""

import sqlite3
from pathlib import Path
from typing import Union

DEFAULT_DB_PATH = Path(__file__).resolve().parents[1] / "data" / "tariff_foundation.db"

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

-- Tracks ingested dataset versions & source provenance; is_current requires verified effective_from.
CREATE TABLE IF NOT EXISTS dataset_versions (
    version_id TEXT PRIMARY KEY,
    source_authority TEXT NOT NULL,          -- 'DGFT' | 'CBIC' | 'ICEGATE' | 'WCO_ITC'
    dataset_type TEXT NOT NULL,              -- 'itc_hs' | 'cbic_rates' | 'dgft_policy' | 'notes'
    source_url TEXT NOT NULL,
    source_notification TEXT,
    effective_from TEXT NOT NULL,            -- YYYY-MM-DD (mandatory before marking current)
    effective_to TEXT,                       -- NULL if open-ended
    retrieved_at TEXT NOT NULL,
    is_current INTEGER NOT NULL DEFAULT 0 CHECK (is_current IN (0, 1)),
    notes TEXT
);

CREATE TABLE IF NOT EXISTS hs_sections (
    section_code TEXT PRIMARY KEY,           -- 'I' .. 'XXI'
    title TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hs_chapters (
    chapter_code TEXT PRIMARY KEY,           -- '01' .. '98'
    section_code TEXT NOT NULL REFERENCES hs_sections(section_code),
    title TEXT NOT NULL,
    is_reserved INTEGER NOT NULL DEFAULT 0 CHECK (is_reserved IN (0, 1))
);

CREATE TABLE IF NOT EXISTS hs_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scope_type TEXT NOT NULL CHECK (scope_type IN ('section', 'chapter')),
    scope_code TEXT NOT NULL,                -- e.g. 'XVI' or '84'
    note_number TEXT,
    note_text TEXT NOT NULL,
    effective_from TEXT NOT NULL,
    effective_to TEXT,
    source_url TEXT NOT NULL,
    source_notification TEXT,
    dataset_version TEXT NOT NULL REFERENCES dataset_versions(version_id),
    UNIQUE (scope_type, scope_code, note_number, effective_from, dataset_version)
);

-- Official ITC(HS) hierarchy (4-digit heading, 6-digit subheading, 8-digit tariff item).
-- Strictly separates product classification descriptions from duty rates and DGFT policy.
CREATE TABLE IF NOT EXISTS itc_hs_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hs_code TEXT NOT NULL,                   -- 4, 6, or 8 numeric digits
    hs_level INTEGER NOT NULL CHECK (hs_level IN (4, 6, 8)),
    chapter_code TEXT NOT NULL REFERENCES hs_chapters(chapter_code),
    heading_code TEXT NOT NULL,              -- 4-digit heading
    subheading_code TEXT,                    -- 6-digit subheading (NULL for 4-digit headings)
    official_description TEXT NOT NULL,
    unit TEXT,
    source_page TEXT,
    effective_from TEXT NOT NULL,
    effective_to TEXT,
    source_url TEXT NOT NULL,
    source_notification TEXT,
    dataset_version TEXT NOT NULL REFERENCES dataset_versions(version_id),
    UNIQUE (hs_code, effective_from, dataset_version)
);

-- CBIC customs duty rates (historical & current rows preserved by effective date window).
CREATE TABLE IF NOT EXISTS cbic_duty_rates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hs_code TEXT NOT NULL,                   -- 4, 6, or 8 digits (incl. CTH 9803/9804)
    bcd_rate REAL,                           -- NULL when unknown/unspecified; NEVER assumed 0
    sws_rate REAL,                           -- % of BCD; NULL when unknown
    igst_rate REAL,                          -- % IGST; NULL when unknown
    aidc_rate REAL,                          -- Agriculture Infrastructure & Development Cess
    other_duty_notes TEXT,
    effective_from TEXT NOT NULL,
    effective_to TEXT,
    source_url TEXT NOT NULL,
    source_notification TEXT NOT NULL,
    dataset_version TEXT NOT NULL REFERENCES dataset_versions(version_id),
    UNIQUE (hs_code, effective_from, dataset_version)
);

-- DGFT import policy status & conditions (strictly separate from CBIC duty rates).
CREATE TABLE IF NOT EXISTS dgft_import_policies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hs_code TEXT NOT NULL,                   -- 8-digit ITC(HS) or 4-digit heading
    import_policy_status TEXT NOT NULL,      -- 'Free' | 'Restricted' | 'Prohibited' | 'Canalised' | 'STE'
    policy_conditions TEXT,
    effective_from TEXT NOT NULL,
    effective_to TEXT,
    source_url TEXT NOT NULL,
    source_notification TEXT NOT NULL,
    dataset_version TEXT NOT NULL REFERENCES dataset_versions(version_id),
    UNIQUE (hs_code, effective_from, dataset_version)
);

-- Semantic-search-ready records (built without overwriting existing FAISS indexes).
CREATE TABLE IF NOT EXISTS semantic_records (
    record_id TEXT PRIMARY KEY,
    hs_code TEXT NOT NULL,
    chapter_code TEXT NOT NULL,
    heading_code TEXT NOT NULL,
    document_text TEXT NOT NULL,
    metadata_json TEXT NOT NULL,
    dataset_version TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_itc_hs_code ON itc_hs_entries(hs_code);
CREATE INDEX IF NOT EXISTS idx_itc_chapter ON itc_hs_entries(chapter_code);
CREATE INDEX IF NOT EXISTS idx_cbic_hs_code ON cbic_duty_rates(hs_code);
CREATE INDEX IF NOT EXISTS idx_dgft_hs_code ON dgft_import_policies(hs_code);
"""


def get_connection(db_path: Union[str, Path] = DEFAULT_DB_PATH) -> sqlite3.Connection:
    path = Path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db(db_path: Union[str, Path] = DEFAULT_DB_PATH) -> sqlite3.Connection:
    conn = get_connection(db_path)
    conn.executescript(SCHEMA_SQL)
    conn.commit()
    return conn
