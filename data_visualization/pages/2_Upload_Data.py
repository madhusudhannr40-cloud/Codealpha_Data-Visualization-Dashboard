"""Page 2: Dataset Upload with CSV/Excel validation, preview, and sample dataset reset."""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app import apply_theme_styles, configure_app_state, render_sidebar
from database import log_analysis
from modules.analysis import get_column_profile, get_dataset_overview
from modules.data_loader import get_excel_sheet_names, load_dataset, load_sample_dataset


st.set_page_config(page_title="Upload Data | Data Visualization", page_icon="📤", layout="wide")
configure_app_state()
apply_theme_styles()
render_sidebar()

st.title("Upload Dataset (CSV / Excel)")
st.markdown("Upload a `.csv` or `.xlsx` file to inspect structure, validate missing data, and start analyzing.")

uploaded_file = st.file_uploader(
    "Choose a CSV or Excel (.xlsx) file",
    type=["csv", "xlsx"],
    help="Maximum recommended size: 200 MB. Empty or malformed files are validated automatically.",
)

selected_sheet = None
if uploaded_file is not None and uploaded_file.name.lower().endswith(".xlsx"):
    try:
        sheets = get_excel_sheet_names(uploaded_file)
        if sheets:
            selected_sheet = st.selectbox("Select Excel Worksheet", sheets)
    except Exception as exc:
        st.error(f"Could not read Excel workbook: {exc}")

col_load, col_sample = st.columns([1, 1])
with col_load:
    if uploaded_file is not None and st.button("Load Uploaded Dataset", type="primary"):
        df, error = load_dataset(uploaded_file, filename=uploaded_file.name, sheet_name=selected_sheet)
        if error:
            st.error(error)
        elif df is not None:
            st.session_state["df"] = df
            st.session_state["raw_df"] = df.copy()
            st.session_state["dataset_name"] = uploaded_file.name
            st.session_state["saved_charts"] = []
            overview = get_dataset_overview(df)
            try:
                log_analysis(
                    dataset_name=uploaded_file.name,
                    row_count=overview["total_rows"],
                    column_count=overview["total_columns"],
                    missing_values=overview["missing_values"],
                    duplicate_rows=overview["duplicate_rows"],
                )
            except Exception as db_exc:
                st.warning(f"Dataset loaded, but history log failed: {db_exc}")
            st.success(f"Successfully loaded '{uploaded_file.name}' ({len(df):,} rows × {len(df.columns)} columns).")

with col_sample:
    if st.button("Reset to Sample Dataset (students.csv)"):
        sample_df, err = load_sample_dataset()
        if err:
            st.error(err)
        elif sample_df is not None:
            st.session_state["df"] = sample_df
            st.session_state["raw_df"] = sample_df.copy()
            st.session_state["dataset_name"] = "students.csv (Sample)"
            st.session_state["saved_charts"] = []
            st.success("Loaded built-in sample dataset 'students.csv'.")

st.divider()

df = st.session_state.get("df")
if df is not None and not df.empty:
    st.subheader(f"Active Dataset Preview: {st.session_state.get('dataset_name')}")
    overview = get_dataset_overview(df)
    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Rows", f"{overview['total_rows']:,}")
    m2.metric("Columns", f"{overview['total_columns']}")
    m3.metric("Missing Cells", f"{overview['missing_values']:,}")
    m4.metric("Memory Size", f"{overview['memory_kb']} KB")

    preview_rows = st.slider("Preview Rows", min_value=5, max_value=min(100, max(len(df), 5)), value=min(15, len(df)))
    st.dataframe(df.head(preview_rows), use_container_width=True)

    st.subheader("Detected Schema & Missing Value Diagnostics")
    st.dataframe(get_column_profile(df), use_container_width=True)
else:
    st.info("No dataset currently loaded.")
