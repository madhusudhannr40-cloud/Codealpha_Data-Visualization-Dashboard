"""Statistical analysis, overview KPIs, correlation computation, and automated insights."""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np
import pandas as pd


def get_column_types(df: pd.DataFrame) -> Dict[str, List[str]]:
    """Classify DataFrame columns into numeric, categorical, and datetime lists."""
    numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    datetime_cols = df.select_dtypes(include=["datetime", "datetimetz"]).columns.tolist()
    categorical_cols = [c for c in df.columns if c not in numeric_cols and c not in datetime_cols]
    return {
        "numeric": numeric_cols,
        "categorical": categorical_cols,
        "datetime": datetime_cols,
    }


def get_dataset_overview(df: pd.DataFrame) -> Dict[str, Any]:
    """Compute core dashboard KPIs and column-level metadata."""
    total_rows = int(len(df))
    total_cols = int(len(df.columns))
    missing_total = int(df.isna().sum().sum())
    duplicate_rows = int(df.duplicated().sum())
    total_cells = max(total_rows * total_cols, 1)
    completeness_pct = round(((total_cells - missing_total) / total_cells) * 100.0, 2)
    memory_kb = round(float(df.memory_usage(deep=True).sum()) / 1024.0, 2)

    col_types = get_column_types(df)

    return {
        "total_rows": total_rows,
        "total_columns": total_cols,
        "missing_values": missing_total,
        "duplicate_rows": duplicate_rows,
        "completeness_pct": completeness_pct,
        "memory_kb": memory_kb,
        "numeric_columns": col_types["numeric"],
        "categorical_columns": col_types["categorical"],
        "datetime_columns": col_types["datetime"],
    }


def get_column_profile(df: pd.DataFrame) -> pd.DataFrame:
    """Return a clean per-column profile table (dtype, missing, unique, sample)."""
    rows: list[dict[str, Any]] = []
    total = max(len(df), 1)
    for col in df.columns:
        series = df[col]
        missing = int(series.isna().sum())
        non_null = series.dropna()
        sample_val = str(non_null.iloc[0]) if not non_null.empty else "N/A"
        rows.append(
            {
                "Column": col,
                "Data Type": str(series.dtype),
                "Non-Null Count": int(series.notna().sum()),
                "Missing Count": missing,
                "Missing (%)": round((missing / total) * 100.0, 2),
                "Unique Values": int(series.nunique(dropna=True)),
                "Sample Value": sample_val[:40],
            }
        )
    return pd.DataFrame(rows)


def get_numerical_summary(df: pd.DataFrame) -> pd.DataFrame:
    """Return extended descriptive statistics for numerical columns."""
    numeric_df = df.select_dtypes(include=[np.number])
    if numeric_df.empty:
        return pd.DataFrame()

    summary = numeric_df.describe().T
    summary["median"] = numeric_df.median()
    summary["missing"] = numeric_df.isna().sum()
    summary["skewness"] = numeric_df.skew(numeric_only=True)
    cols = ["count", "mean", "median", "std", "min", "25%", "50%", "75%", "max", "missing", "skewness"]
    available = [c for c in cols if c in summary.columns]
    return summary[available].round(4)


def get_categorical_summary(df: pd.DataFrame) -> pd.DataFrame:
    """Return summary table for categorical/text columns."""
    col_types = get_column_types(df)
    cat_cols = col_types["categorical"]
    if not cat_cols:
        return pd.DataFrame()

    rows: list[dict[str, Any]] = []
    for col in cat_cols:
        series = df[col].dropna().astype(str)
        if series.empty:
            top_val, top_freq = "N/A", 0
        else:
            vc = series.value_counts()
            top_val = str(vc.index[0])
            top_freq = int(vc.iloc[0])
        rows.append(
            {
                "Column": col,
                "Unique Categories": int(series.nunique()),
                "Top Category": top_val,
                "Top Frequency": top_freq,
                "Missing": int(df[col].isna().sum()),
            }
        )
    return pd.DataFrame(rows)


def get_correlation_matrix(df: pd.DataFrame, method: str = "pearson") -> pd.DataFrame:
    """Compute correlation matrix for numeric columns."""
    numeric_df = df.select_dtypes(include=[np.number])
    if numeric_df.shape[1] < 2:
        return pd.DataFrame()
    valid_method = method if method in ("pearson", "spearman", "kendall") else "pearson"
    return numeric_df.corr(method=valid_method).round(4)


def generate_key_insights(df: pd.DataFrame) -> List[str]:
    """Generate human-readable analytical insights from the dataset."""
    if df.empty:
        return ["Dataset is empty; upload records to inspect insights."]

    insights: list[str] = []
    overview = get_dataset_overview(df)
    insights.append(
        f"Dataset contains {overview['total_rows']:,} rows and {overview['total_columns']} columns "
        f"({len(overview['numeric_columns'])} numeric, {len(overview['categorical_columns'])} categorical)."
    )

    if overview["missing_values"] > 0:
        missing_by_col = df.isna().sum()
        worst_col = str(missing_by_col.idxmax())
        worst_cnt = int(missing_by_col.max())
        insights.append(
            f"Detected {overview['missing_values']:,} missing values overall; "
            f"'{worst_col}' has the highest missing count ({worst_cnt})."
        )
    else:
        insights.append("Dataset has zero missing values (100% completeness).")

    if overview["duplicate_rows"] > 0:
        insights.append(
            f"Found {overview['duplicate_rows']} exact duplicate row(s) that can be removed in Data Cleaning."
        )

    corr = get_correlation_matrix(df)
    if not corr.empty:
        corr_vals = corr.where(~np.eye(corr.shape[0], dtype=bool))
        stacked = corr_vals.abs().stack()
        if not stacked.empty:
            max_pair = stacked.idxmax()
            signed_val = float(corr.loc[max_pair[0], max_pair[1]])
            direction = "positive" if signed_val >= 0 else "negative"
            insights.append(
                f"Strongest linear relationship is between '{max_pair[0]}' and '{max_pair[1]}' "
                f"(r = {signed_val:.3f}, {direction})."
            )

    return insights
