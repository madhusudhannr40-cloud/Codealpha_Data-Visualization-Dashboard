"""Report generation module producing CSV and PDF summary, statistical, and visualization reports."""

from __future__ import annotations

import io
import tempfile
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional

import pandas as pd
from fpdf import FPDF

from modules.analysis import (
    generate_key_insights,
    get_categorical_summary,
    get_column_profile,
    get_correlation_matrix,
    get_dataset_overview,
    get_numerical_summary,
)


def _safe_latin1(text: object) -> str:
    """Sanitize Unicode text for core PDF fonts."""
    return str(text).encode("latin-1", errors="replace").decode("latin-1")


def generate_summary_csv(df: pd.DataFrame) -> bytes:
    """Generate a CSV combining column profile and descriptive statistics."""
    profile = get_column_profile(df)
    num_summary = get_numerical_summary(df)
    if not num_summary.empty:
        num_reset = num_summary.reset_index().rename(columns={"index": "Column"})
        merged = pd.merge(profile, num_reset, on="Column", how="left")
    else:
        merged = profile
    return merged.to_csv(index=False).encode("utf-8-sig")


def generate_statistical_csv(df: pd.DataFrame) -> bytes:
    """Generate a CSV of numerical descriptive statistics and correlations."""
    num_summary = get_numerical_summary(df)
    if num_summary.empty:
        cat_summary = get_categorical_summary(df)
        return cat_summary.to_csv(index=False).encode("utf-8-sig")
    return num_summary.reset_index().rename(columns={"index": "Column"}).to_csv(index=False).encode("utf-8-sig")


def generate_pdf_report(
    df: pd.DataFrame,
    dataset_name: str,
    report_title: str = "Data Analytics & Visualization Report",
    chart_images: Optional[List[Dict[str, object]]] = None,
) -> bytes:
    """
    Build a downloadable multi-section PDF report containing:
    - Dataset Summary & Overview KPIs
    - Automated Key Insights
    - Column Profile Table
    - Numerical Statistical Summary
    - Top Correlation Pairs
    - Optional embedded chart PNGs (chart_images=[{'title': str, 'bytes': bytes}])
    """
    overview = get_dataset_overview(df)
    insights = generate_key_insights(df)
    profile = get_column_profile(df)
    num_summary = get_numerical_summary(df)
    corr = get_correlation_matrix(df)

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()

    # Header
    pdf.set_font("Helvetica", "B", 18)
    pdf.cell(0, 10, _safe_latin1(report_title), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(90, 100, 115)
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    pdf.cell(0, 6, _safe_latin1(f"Dataset: {dataset_name}  |  Generated: {timestamp}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    # Overview section
    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "1. Dataset Overview", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    kpi_lines = [
        f"Total Records: {overview['total_rows']:,}",
        f"Total Columns: {overview['total_columns']}",
        f"Missing Values: {overview['missing_values']:,} (Completeness: {overview['completeness_pct']}%)",
        f"Duplicate Records: {overview['duplicate_rows']:,}",
        f"Numeric Columns: {len(overview['numeric_columns'])} | Categorical Columns: {len(overview['categorical_columns'])}",
    ]
    for line in kpi_lines:
        pdf.cell(0, 6, _safe_latin1(f"  - {line}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # Key insights
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "2. Key Analytical Insights", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    for idx, insight in enumerate(insights, start=1):
        pdf.multi_cell(0, 5.5, _safe_latin1(f"{idx}. {insight}"))
    pdf.ln(3)

    # Column profile table
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "3. Column Profile", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "B", 8.5)
    col_widths = [44, 28, 28, 28, 26, 36]
    headers = ["Column", "Type", "Non-Null", "Missing", "Unique", "Sample"]
    for w, h in zip(col_widths, headers):
        pdf.cell(w, 7, h, border=1)
    pdf.ln()

    pdf.set_font("Helvetica", "", 8)
    for _, row in profile.head(25).iterrows():
        vals = [
            str(row["Column"])[:22],
            str(row["Data Type"])[:14],
            str(row["Non-Null Count"]),
            f"{row['Missing Count']} ({row['Missing (%)']}%)",
            str(row["Unique Values"]),
            str(row["Sample Value"])[:18],
        ]
        for w, val in zip(col_widths, vals):
            pdf.cell(w, 6, _safe_latin1(val), border=1)
        pdf.ln()
    pdf.ln(4)

    # Numerical summary
    if not num_summary.empty:
        pdf.set_font("Helvetica", "B", 13)
        pdf.cell(0, 8, "4. Numerical Statistical Summary", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "B", 8.5)
        stat_widths = [42, 22, 24, 24, 24, 24, 30]
        stat_headers = ["Column", "Count", "Mean", "Median", "Std Dev", "Min", "Max"]
        for w, h in zip(stat_widths, stat_headers):
            pdf.cell(w, 7, h, border=1)
        pdf.ln()
        pdf.set_font("Helvetica", "", 8)
        for col_name, row in num_summary.iterrows():
            vals = [
                str(col_name)[:20],
                f"{row.get('count', 0):.0f}",
                f"{row.get('mean', 0):.2f}",
                f"{row.get('median', 0):.2f}",
                f"{row.get('std', 0):.2f}",
                f"{row.get('min', 0):.2f}",
                f"{row.get('max', 0):.2f}",
            ]
            for w, val in zip(stat_widths, vals):
                pdf.cell(w, 6, _safe_latin1(val), border=1)
            pdf.ln()
        pdf.ln(4)

    # Correlation highlights
    if not corr.empty:
        pdf.set_font("Helvetica", "B", 13)
        pdf.cell(0, 8, "5. Correlation Matrix Snapshot", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 8)
        cols = list(corr.columns)[:6]
        width = max(22, int(180 / (len(cols) + 1)))
        pdf.cell(width + 10, 6, "Variable", border=1)
        for c in cols:
            pdf.cell(width, 6, _safe_latin1(str(c)[:10]), border=1)
        pdf.ln()
        for r in cols:
            pdf.cell(width + 10, 6, _safe_latin1(str(r)[:12]), border=1)
            for c in cols:
                pdf.cell(width, 6, f"{corr.loc[r, c]:.2f}", border=1)
            pdf.ln()
        pdf.ln(4)

    # Embedded visualizations
    if chart_images:
        pdf.add_page()
        pdf.set_font("Helvetica", "B", 13)
        pdf.cell(0, 8, "6. Visualization Snapshots", new_x="LMARGIN", new_y="NEXT")
        with tempfile.TemporaryDirectory() as tmpdir:
            for idx, item in enumerate(chart_images):
                img_bytes = item.get("bytes")
                img_title = str(item.get("title", f"Chart {idx + 1}"))
                if not isinstance(img_bytes, (bytes, bytearray)) or not img_bytes:
                    continue
                img_path = Path(tmpdir) / f"chart_{idx}.png"
                img_path.write_bytes(bytes(img_bytes))
                pdf.set_font("Helvetica", "B", 10)
                pdf.cell(0, 7, _safe_latin1(img_title), new_x="LMARGIN", new_y="NEXT")
                pdf.image(str(img_path), w=175)
                pdf.ln(4)

    raw_pdf = pdf.output()
    return bytes(raw_pdf)
