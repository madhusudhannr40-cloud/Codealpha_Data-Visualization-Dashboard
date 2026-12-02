"""Page 5: Summary, Statistical, and Visualization Reports with CSV & PDF Downloads."""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app import apply_theme_styles, configure_app_state, render_sidebar
from modules.analysis import (
    generate_key_insights,
    get_column_profile,
    get_correlation_matrix,
    get_numerical_summary,
)
from modules.report_generator import (
    generate_pdf_report,
    generate_statistical_csv,
    generate_summary_csv,
)


st.set_page_config(page_title="Reports | Data Visualization", page_icon="📑", layout="wide")
configure_app_state()
apply_theme_styles()
render_sidebar()

st.title("Analytical & Visualization Reports")

df = st.session_state.get("df")
if df is None or df.empty:
    st.warning("No dataset loaded. Please upload a dataset first.")
    st.stop()

dataset_name = st.session_state.get("dataset_name", "dataset")
saved_charts = st.session_state.get("saved_charts", [])

report_title = st.text_input("Report Title", value="Executive Data Analytics & Visualization Report")

st.subheader("1. Dataset Summary Report")
st.dataframe(get_column_profile(df), use_container_width=True)

st.subheader("2. Statistical Analysis Report")
num_summary = get_numerical_summary(df)
if num_summary.empty:
    st.info("No numeric columns available for statistical summary.")
else:
    st.dataframe(num_summary, use_container_width=True)

corr = get_correlation_matrix(df)
if not corr.empty:
    st.subheader("3. Correlation Matrix")
    st.dataframe(corr, use_container_width=True)

st.subheader("4. Automated Insights")
for item in generate_key_insights(df):
    st.markdown(f"- {item}")

st.subheader(f"5. Saved Visualization Snapshots ({len(saved_charts)})")
if saved_charts:
    cols = st.columns(min(len(saved_charts), 2))
    for idx, chart in enumerate(saved_charts):
        with cols[idx % 2]:
            st.image(chart["bytes"], caption=chart["title"], use_container_width=True)
    if st.button("Clear Saved Chart Snapshots"):
        st.session_state["saved_charts"] = []
        st.rerun()
else:
    st.caption("Save charts from the Visualizations page to embed them directly in the PDF report.")

st.divider()
st.subheader("Download Reports")

d1, d2, d3 = st.columns(3)
with d1:
    st.download_button(
        "Download Summary Report (CSV)",
        data=generate_summary_csv(df),
        file_name="dataset_summary_report.csv",
        mime="text/csv",
    )
with d2:
    st.download_button(
        "Download Statistical Report (CSV)",
        data=generate_statistical_csv(df),
        file_name="statistical_analysis_report.csv",
        mime="text/csv",
    )
with d3:
    try:
        pdf_bytes = generate_pdf_report(
            df,
            dataset_name=dataset_name,
            report_title=report_title,
            chart_images=saved_charts,
        )
        st.download_button(
            "Download Full Analytics Report (PDF)",
            data=pdf_bytes,
            file_name="analytics_visualization_report.pdf",
            mime="application/pdf",
        )
    except Exception as exc:
        st.error(f"Could not build PDF report: {exc}")
