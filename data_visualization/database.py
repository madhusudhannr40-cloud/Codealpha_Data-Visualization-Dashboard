"""SQLite persistence layer for dataset uploads, cleaning logs, and analysis history."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Generator, Optional

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "analytics_history.db"


@contextmanager
def get_connection(db_path: Path | str = DEFAULT_DB_PATH) -> Generator[sqlite3.Connection, None, None]:
    """Yield a SQLite connection with row_factory enabled and safe close."""
    conn: Optional[sqlite3.Connection] = None
    try:
        resolved = Path(db_path)
        resolved.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(resolved), timeout=10.0)
        conn.row_factory = sqlite3.Row
        yield conn
    except sqlite3.Error as exc:
        raise RuntimeError(f"Database connection error: {exc}") from exc
    finally:
        if conn is not None:
            conn.close()


def init_db(db_path: Path | str = DEFAULT_DB_PATH) -> None:
    """Initialize required SQLite tables if they do not exist."""
    with get_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS analysis_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_name TEXT NOT NULL,
                row_count INTEGER NOT NULL,
                column_count INTEGER NOT NULL,
                missing_values INTEGER NOT NULL,
                duplicate_rows INTEGER NOT NULL,
                summary_json TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS cleaning_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_name TEXT NOT NULL,
                action_type TEXT NOT NULL,
                details TEXT NOT NULL,
                rows_before INTEGER NOT NULL,
                rows_after INTEGER NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS visualization_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_name TEXT NOT NULL,
                library_name TEXT NOT NULL,
                chart_type TEXT NOT NULL,
                chart_title TEXT NOT NULL,
                x_axis TEXT,
                y_axis TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def log_analysis(
    dataset_name: str,
    row_count: int,
    column_count: int,
    missing_values: int,
    duplicate_rows: int,
    summary: Optional[dict[str, Any]] = None,
    db_path: Path | str = DEFAULT_DB_PATH,
) -> int:
    """Record a dataset analysis snapshot and return the inserted row ID."""
    init_db(db_path)
    created_at = datetime.now(timezone.utc).isoformat()
    summary_json = json.dumps(summary or {}, default=str)
    with get_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO analysis_history
            (dataset_name, row_count, column_count, missing_values, duplicate_rows, summary_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                dataset_name,
                int(row_count),
                int(column_count),
                int(missing_values),
                int(duplicate_rows),
                summary_json,
                created_at,
            ),
        )
        conn.commit()
        return int(cursor.lastrowid or 0)


def log_cleaning_action(
    dataset_name: str,
    action_type: str,
    details: str,
    rows_before: int,
    rows_after: int,
    db_path: Path | str = DEFAULT_DB_PATH,
) -> int:
    """Record a data cleaning action."""
    init_db(db_path)
    created_at = datetime.now(timezone.utc).isoformat()
    with get_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO cleaning_logs
            (dataset_name, action_type, details, rows_before, rows_after, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                dataset_name,
                action_type,
                details,
                int(rows_before),
                int(rows_after),
                created_at,
            ),
        )
        conn.commit()
        return int(cursor.lastrowid or 0)


def log_visualization(
    dataset_name: str,
    library_name: str,
    chart_type: str,
    chart_title: str,
    x_axis: Optional[str] = None,
    y_axis: Optional[str] = None,
    db_path: Path | str = DEFAULT_DB_PATH,
) -> int:
    """Record a generated visualization."""
    init_db(db_path)
    created_at = datetime.now(timezone.utc).isoformat()
    with get_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO visualization_logs
            (dataset_name, library_name, chart_type, chart_title, x_axis, y_axis, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (dataset_name, library_name, chart_type, chart_title, x_axis, y_axis, created_at),
        )
        conn.commit()
        return int(cursor.lastrowid or 0)


def fetch_analysis_history(limit: int = 25, db_path: Path | str = DEFAULT_DB_PATH) -> list[dict[str, Any]]:
    """Retrieve recent dataset analysis records."""
    init_db(db_path)
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM analysis_history ORDER BY id DESC LIMIT ?",
            (int(limit),),
        ).fetchall()
        return [dict(row) for row in rows]


def fetch_cleaning_logs(limit: int = 25, db_path: Path | str = DEFAULT_DB_PATH) -> list[dict[str, Any]]:
    """Retrieve recent cleaning action records."""
    init_db(db_path)
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM cleaning_logs ORDER BY id DESC LIMIT ?",
            (int(limit),),
        ).fetchall()
        return [dict(row) for row in rows]


def fetch_visualization_logs(limit: int = 25, db_path: Path | str = DEFAULT_DB_PATH) -> list[dict[str, Any]]:
    """Retrieve recent visualization records."""
    init_db(db_path)
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM visualization_logs ORDER BY id DESC LIMIT ?",
            (int(limit),),
        ).fetchall()
        return [dict(row) for row in rows]


def clear_history(db_path: Path | str = DEFAULT_DB_PATH) -> None:
    """Clear all stored history tables."""
    init_db(db_path)
    with get_connection(db_path) as conn:
        conn.execute("DELETE FROM analysis_history")
        conn.execute("DELETE FROM cleaning_logs")
        conn.execute("DELETE FROM visualization_logs")
        conn.commit()
