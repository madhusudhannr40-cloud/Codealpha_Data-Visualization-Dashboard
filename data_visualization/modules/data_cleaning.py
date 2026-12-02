"""Data cleaning utilities: duplicates, missing values, renaming, selection, and dtype conversion."""

from __future__ import annotations

from typing import Dict, List, Optional, Tuple

import pandas as pd


def remove_duplicates(df: pd.DataFrame, subset: Optional[List[str]] = None) -> Tuple[pd.DataFrame, int]:
    """Remove duplicate rows and return (cleaned_df, removed_count)."""
    if df.empty:
        return df.copy(), 0
    before = len(df)
    valid_subset = [c for c in (subset or []) if c in df.columns] or None
    cleaned = df.drop_duplicates(subset=valid_subset, keep="first").reset_index(drop=True)
    removed = before - len(cleaned)
    return cleaned, removed


def handle_missing_values(
    df: pd.DataFrame,
    strategy: str,
    columns: Optional[List[str]] = None,
    custom_value: Optional[str] = None,
) -> Tuple[pd.DataFrame, str]:
    """
    Handle missing values using one of:
    - 'drop_rows': Drop rows with missing values in target columns
    - 'drop_columns': Drop target columns that contain any missing values
    - 'fill_mean': Fill numeric missing values with column mean
    - 'fill_median': Fill numeric missing values with column median
    - 'fill_mode': Fill missing values with column mode (most frequent)
    - 'fill_custom': Fill missing values with custom_value
    """
    cleaned = df.copy()
    target_cols = [c for c in (columns or list(cleaned.columns)) if c in cleaned.columns]
    if not target_cols:
        return cleaned, "No valid columns selected for missing-value handling."

    missing_before = int(cleaned[target_cols].isna().sum().sum())
    if missing_before == 0:
        return cleaned, "No missing values found in selected columns."

    if strategy == "drop_rows":
        before_rows = len(cleaned)
        cleaned = cleaned.dropna(subset=target_cols).reset_index(drop=True)
        return cleaned, f"Dropped {before_rows - len(cleaned)} rows containing missing values."

    if strategy == "drop_columns":
        cols_to_drop = [c for c in target_cols if cleaned[c].isna().any()]
        cleaned = cleaned.drop(columns=cols_to_drop)
        return cleaned, f"Dropped {len(cols_to_drop)} column(s) with missing values: {', '.join(cols_to_drop)}."

    if strategy in ("fill_mean", "fill_median"):
        filled_cols: list[str] = []
        skipped_cols: list[str] = []
        for col in target_cols:
            if not cleaned[col].isna().any():
                continue
            if pd.api.types.is_numeric_dtype(cleaned[col]):
                stat_val = cleaned[col].mean() if strategy == "fill_mean" else cleaned[col].median()
                if pd.notna(stat_val):
                    cleaned[col] = cleaned[col].fillna(stat_val)
                    filled_cols.append(col)
            else:
                skipped_cols.append(col)
        msg = f"Imputed {len(filled_cols)} numeric column(s) with {'mean' if strategy == 'fill_mean' else 'median'}."
        if skipped_cols:
            msg += f" Skipped non-numeric column(s): {', '.join(skipped_cols)}."
        return cleaned, msg

    if strategy == "fill_mode":
        filled_cols = []
        for col in target_cols:
            if not cleaned[col].isna().any():
                continue
            modes = cleaned[col].dropna().mode()
            if not modes.empty:
                cleaned[col] = cleaned[col].fillna(modes.iloc[0])
                filled_cols.append(col)
        return cleaned, f"Filled missing values using mode in {len(filled_cols)} column(s)."

    if strategy == "fill_custom":
        fill_val = "" if custom_value is None else custom_value
        for col in target_cols:
            if pd.api.types.is_numeric_dtype(cleaned[col]):
                try:
                    numeric_val = float(fill_val)
                    cleaned[col] = cleaned[col].fillna(numeric_val)
                except ValueError:
                    cleaned[col] = cleaned[col].astype(str).replace("nan", fill_val)
            else:
                cleaned[col] = cleaned[col].fillna(fill_val)
        return cleaned, f"Filled missing values with '{fill_val}' across {len(target_cols)} column(s)."

    return cleaned, f"Unknown missing value strategy '{strategy}'."


def rename_columns(df: pd.DataFrame, rename_map: Dict[str, str]) -> Tuple[pd.DataFrame, str]:
    """Rename columns safely, preventing empty or duplicate column names."""
    cleaned = df.copy()
    sanitized_map: Dict[str, str] = {}
    for old_name, new_name in rename_map.items():
        if old_name not in cleaned.columns:
            continue
        trimmed = str(new_name).strip()
        if not trimmed or trimmed == old_name:
            continue
        sanitized_map[old_name] = trimmed

    if not sanitized_map:
        return cleaned, "No column names were changed."

    projected_names = [sanitized_map.get(col, col) for col in cleaned.columns]
    if len(projected_names) != len(set(projected_names)):
        return cleaned, "Rename aborted: resulting column names must be unique."

    cleaned = cleaned.rename(columns=sanitized_map)
    return cleaned, f"Renamed {len(sanitized_map)} column(s)."


def select_columns(df: pd.DataFrame, columns: List[str]) -> Tuple[pd.DataFrame, str]:
    """Subset the DataFrame to the selected columns while preserving order."""
    valid = [c for c in columns if c in df.columns]
    if not valid:
        return df.copy(), "Selection aborted: at least one valid column must remain."
    return df[valid].copy(), f"Retained {len(valid)} of {len(df.columns)} columns."


def convert_column_type(df: pd.DataFrame, column: str, target_type: str) -> Tuple[pd.DataFrame, str]:
    """
    Convert a single column to 'int', 'float', 'string', 'datetime', or 'category'.
    Returns (updated_df, status_message).
    """
    if column not in df.columns:
        return df.copy(), f"Column '{column}' does not exist."

    cleaned = df.copy()
    try:
        if target_type == "int":
            numeric = pd.to_numeric(cleaned[column], errors="coerce")
            if numeric.isna().all():
                return df.copy(), f"Cannot convert '{column}' to integer: no numeric values found."
            if numeric.isna().any():
                cleaned[column] = numeric.round().astype("Int64")
                return cleaned, f"Converted '{column}' to nullable Int64 (non-numeric entries became NA)."
            cleaned[column] = numeric.round().astype(int)
            return cleaned, f"Converted '{column}' to integer."

        if target_type == "float":
            numeric = pd.to_numeric(cleaned[column], errors="coerce")
            if numeric.isna().all():
                return df.copy(), f"Cannot convert '{column}' to float: no numeric values found."
            cleaned[column] = numeric.astype(float)
            return cleaned, f"Converted '{column}' to float."

        if target_type == "string":
            cleaned[column] = cleaned[column].astype("string")
            return cleaned, f"Converted '{column}' to string."

        if target_type == "datetime":
            parsed = pd.to_datetime(cleaned[column], errors="coerce")
            if parsed.isna().all():
                return df.copy(), f"Cannot convert '{column}' to datetime: no valid dates detected."
            cleaned[column] = parsed
            return cleaned, f"Converted '{column}' to datetime."

        if target_type == "category":
            cleaned[column] = cleaned[column].astype("category")
            return cleaned, f"Converted '{column}' to category."

        return df.copy(), f"Unsupported target type '{target_type}'."
    except Exception as exc:
        return df.copy(), f"Failed to convert '{column}' to {target_type}: {exc}"
