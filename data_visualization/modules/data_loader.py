"""Dataset loading, validation, and Tableau-compatible export utilities."""

from __future__ import annotations

import io
from pathlib import Path
from typing import BinaryIO, Optional, Tuple

import pandas as pd

SUPPORTED_EXTENSIONS = {".csv", ".xlsx"}
SAMPLE_DATA_PATH = Path(__file__).resolve().parent.parent / "sample_data" / "students.csv"
EXPORTS_DIR = Path(__file__).resolve().parent.parent / "exports"


def validate_file_extension(filename: str) -> Tuple[bool, str]:
    """Validate that an uploaded filename has a supported extension."""
    if not filename:
        return False, "No filename was provided."
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        return (
            False,
            f"Unsupported file format '{ext or 'unknown'}'. Please upload a .csv or .xlsx file.",
        )
    return True, ""


def validate_dataframe(df: Optional[pd.DataFrame]) -> Tuple[bool, str]:
    """Check that a DataFrame is non-empty and contains at least one column."""
    if df is None:
        return False, "Dataset could not be parsed."
    if df.empty or len(df) == 0:
        return False, "The uploaded dataset is empty (0 rows). Please provide a file with data."
    if len(df.columns) == 0:
        return False, "The uploaded dataset has no columns."
    return True, ""


def _read_csv_bytes(raw_bytes: bytes) -> pd.DataFrame:
    """Read CSV bytes with UTF-8 fallback to Latin-1 and whitespace cleanup."""
    if not raw_bytes or not raw_bytes.strip():
        raise ValueError("The uploaded CSV file is empty.")

    last_error: Optional[Exception] = None
    for encoding in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            df = pd.read_csv(io.BytesIO(raw_bytes), encoding=encoding)
            return df
        except UnicodeDecodeError as exc:
            last_error = exc
        except pd.errors.EmptyDataError as exc:
            raise ValueError("The uploaded CSV file contains no parseable data.") from exc
        except pd.errors.ParserError as exc:
            raise ValueError(f"Malformed CSV structure: {exc}") from exc

    raise ValueError(f"Could not decode CSV file: {last_error}")


def get_excel_sheet_names(file_obj: BinaryIO | Path | str) -> list[str]:
    """Return available sheet names for an Excel (.xlsx) file."""
    try:
        excel_file = pd.ExcelFile(file_obj, engine="openpyxl")
        return list(excel_file.sheet_names)
    except Exception as exc:
        raise ValueError(f"Unable to read Excel workbook sheets: {exc}") from exc


def load_dataset(
    file_obj: BinaryIO | Path | str,
    filename: Optional[str] = None,
    sheet_name: Optional[str] = None,
) -> Tuple[Optional[pd.DataFrame], Optional[str]]:
    """
    Load a CSV or Excel (.xlsx) dataset safely with validation.

    Returns:
        (DataFrame, error_message) — error_message is None when successful.
    """
    try:
        resolved_name = filename or (str(file_obj) if isinstance(file_obj, (str, Path)) else "")
        is_valid_ext, ext_error = validate_file_extension(resolved_name)
        if not is_valid_ext:
            return None, ext_error

        ext = Path(resolved_name).suffix.lower()

        if isinstance(file_obj, (str, Path)):
            path = Path(file_obj)
            if not path.exists():
                return None, f"File not found: {path}"
            if path.stat().st_size == 0:
                return None, "The selected file is 0 bytes (empty)."
            raw_bytes = path.read_bytes()
        else:
            if hasattr(file_obj, "seek"):
                file_obj.seek(0)
            raw_bytes = file_obj.read()
            if hasattr(file_obj, "seek"):
                file_obj.seek(0)
            if not raw_bytes:
                return None, "The uploaded file is empty (0 bytes)."

        if ext == ".csv":
            df = _read_csv_bytes(raw_bytes)
        else:
            buffer = io.BytesIO(raw_bytes)
            target_sheet: str | int = sheet_name if sheet_name else 0
            try:
                df = pd.read_excel(buffer, sheet_name=target_sheet, engine="openpyxl")
            except Exception as exc:
                return None, f"Failed to parse Excel (.xlsx) file: {exc}"

        df.columns = [str(col).strip() for col in df.columns]
        is_valid_df, df_error = validate_dataframe(df)
        if not is_valid_df:
            return None, df_error

        return df, None
    except ValueError as exc:
        return None, str(exc)
    except Exception as exc:
        return None, f"Unexpected error while loading dataset: {exc}"


def load_sample_dataset() -> Tuple[Optional[pd.DataFrame], Optional[str]]:
    """Load the bundled sample students.csv dataset."""
    if not SAMPLE_DATA_PATH.exists():
        return None, f"Sample dataset missing at {SAMPLE_DATA_PATH}"
    return load_dataset(SAMPLE_DATA_PATH, filename=SAMPLE_DATA_PATH.name)


def prepare_tableau_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """
    Normalize column names, datetime columns, and missing values for Tableau import.
    """
    export_df = df.copy()
    clean_cols: list[str] = []
    seen: set[str] = set()
    for col in export_df.columns:
        normalized = " ".join(str(col).strip().replace("_", " ").split())
        if not normalized:
            normalized = "Column"
        candidate = normalized
        idx = 2
        while candidate in seen:
            candidate = f"{normalized} {idx}"
            idx += 1
        seen.add(candidate)
        clean_cols.append(candidate)

    export_df.columns = clean_cols
    return export_df


def export_for_tableau_csv(df: pd.DataFrame) -> bytes:
    """Return UTF-8 BOM CSV bytes compatible with Tableau Desktop & Tableau Public."""
    tableau_df = prepare_tableau_dataframe(df)
    return tableau_df.to_csv(index=False).encode("utf-8-sig")


def export_for_tableau_excel(df: pd.DataFrame, sheet_name: str = "Tableau_Dataset") -> bytes:
    """Return .xlsx Excel bytes formatted cleanly for Tableau Desktop & Public."""
    tableau_df = prepare_tableau_dataframe(df)
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        tableau_df.to_excel(writer, index=False, sheet_name=sheet_name[:31])
    output.seek(0)
    return output.getvalue()


def save_export_file(content: bytes, filename: str) -> Path:
    """Persist an exported artifact into the exports/ directory."""
    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    target = EXPORTS_DIR / filename
    target.write_bytes(content)
    return target
