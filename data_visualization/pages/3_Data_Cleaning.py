"""Page 3: Interactive Data Cleaning & Tableau Export preparation."""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app import apply_theme_styles, configure_app_state, render_sidebar
from database import fetch_cleaning_logs, log_cleaning_action
from modules.data_cleaning import (
    convert_column_type,
    handle_missing_values,
    remove_duplicates,
    rename_columns,
    select_columns,
)
from modules.data_loader import export_for_tableau_csv, export_for_tableau_excel


st.set_page_config(page_title="Data Cleaning | Data Visualization", page_icon="🧹", layout="wide")
configure_app_state()
apply_theme_styles()
render_sidebar()

st.title("Data Cleaning & Preparation")

df = st.session_state.get("df")
if df is None or df.empty:
    st.warning("Please upload a dataset first on the Upload Data page.")
    st.stop()

dataset_name = st.session_state.get("dataset_name", "dataset")

col_a, col_b, col_c = st.columns(3)
col_a.metric("Current Rows", f"{len(df):,}")
col_b.metric("Missing Cells", f"{int(df.isna().sum().sum()):,}")
col_c.metric("Duplicate Rows", f"{int(df.duplicated().sum()):,}")

if st.button("Restore Original Uploaded Dataset") and st.session_state.get("raw_df") is not None:
    st.session_state["df"] = st.session_state["raw_df"].copy()
    st.success("Restored original dataset state.")
    st.rerun()

st.divider()

tab_dup, tab_miss, tab_rename, tab_select, tab_dtype = st.tabs(
    ["Remove Duplicates", "Handle Missing Values", "Rename Columns", "Select Columns", "Convert Data Types"]
)

with tab_dup:
    st.subheader("Duplicate Row Removal")
    subset_cols = st.multiselect("Check duplicates on specific columns (leave empty for all columns)", list(df.columns))
    if st.button("Remove Duplicate Rows", type="primary"):
        before = len(df)
        cleaned, removed = remove_duplicates(df, subset=subset_cols or None)
        st.session_state["df"] = cleaned
        try:
            log_cleaning_action(dataset_name, "remove_duplicates", f"Removed {removed} duplicate rows", before, len(cleaned))
        except Exception:
            pass
        st.success(f"Removed {removed} duplicate row(s). Remaining rows: {len(cleaned):,}.")
        st.rerun()

with tab_miss:
    st.subheader("Missing Value Treatment")
    strategy = st.selectbox(
        "Strategy",
        options=["drop_rows", "drop_columns", "fill_mean", "fill_median", "fill_mode", "fill_custom"],
        format_func=lambda s: {
            "drop_rows": "Drop rows with missing values",
            "drop_columns": "Drop columns containing missing values",
            "fill_mean": "Fill numeric columns with Mean",
            "fill_median": "Fill numeric columns with Median",
            "fill_mode": "Fill columns with Mode (most frequent)",
            "fill_custom": "Fill with custom value",
        }[s],
    )
    target_cols = st.multiselect("Target Columns (leave empty for all columns)", list(df.columns))
    custom_val = ""
    if strategy == "fill_custom":
        custom_val = st.text_input("Custom Replacement Value", value="0")

    if st.button("Apply Missing Value Strategy", type="primary"):
        before = len(df)
        cleaned, msg = handle_missing_values(df, strategy, columns=target_cols or None, custom_value=custom_val)
        st.session_state["df"] = cleaned
        try:
            log_cleaning_action(dataset_name, f"missing_{strategy}", msg, before, len(cleaned))
        except Exception:
            pass
        st.success(msg)
        st.rerun()

with tab_rename:
    st.subheader("Rename Columns")
    col_to_rename = st.selectbox("Column to Rename", list(df.columns))
    new_col_name = st.text_input("New Column Name", value=col_to_rename)
    if st.button("Rename Column", type="primary"):
        cleaned, msg = rename_columns(df, {col_to_rename: new_col_name})
        st.session_state["df"] = cleaned
        try:
            log_cleaning_action(dataset_name, "rename_column", msg, len(df), len(cleaned))
        except Exception:
            pass
        st.info(msg)
        st.rerun()

with tab_select:
    st.subheader("Select Active Columns")
    chosen_cols = st.multiselect("Columns to Keep", list(df.columns), default=list(df.columns))
    if st.button("Keep Selected Columns", type="primary"):
        cleaned, msg = select_columns(df, chosen_cols)
        st.session_state["df"] = cleaned
        try:
            log_cleaning_action(dataset_name, "select_columns", msg, len(df), len(cleaned))
        except Exception:
            pass
        st.success(msg)
        st.rerun()

with tab_dtype:
    st.subheader("Convert Column Data Types")
    dtype_col = st.selectbox("Select Column", list(df.columns), key="dtype_col")
    target_dtype = st.selectbox("Target Data Type", ["int", "float", "string", "datetime", "category"])
    if st.button("Convert Data Type", type="primary"):
        cleaned, msg = convert_column_type(df, dtype_col, target_dtype)
        st.session_state["df"] = cleaned
        try:
            log_cleaning_action(dataset_name, "convert_dtype", msg, len(df), len(cleaned))
        except Exception:
            pass
        st.info(msg)
        st.rerun()

st.divider()
st.subheader("Download Cleaned & Tableau-Compatible Datasets")

dl1, dl2, dl3 = st.columns(3)
with dl1:
    cleaned_csv = df.to_csv(index=False).encode("utf-8-sig")
    st.download_button(
        "Download Cleaned CSV",
        data=cleaned_csv,
        file_name="cleaned_dataset.csv",
        mime="text/csv",
    )
with dl2:
    tableau_csv = export_for_tableau_csv(df)
    st.download_button(
        "Download Tableau-Compatible CSV",
        data=tableau_csv,
        file_name="tableau_ready_dataset.csv",
        mime="text/csv",
    )
with dl3:
    tableau_xlsx = export_for_tableau_excel(df)
    st.download_button(
        "Download Tableau-Compatible Excel (.xlsx)",
        data=tableau_xlsx,
        file_name="tableau_ready_dataset.xlsx",
        mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )

st.subheader("Recent Cleaning Log")
try:
    logs = fetch_cleaning_logs(limit=10)
    if logs:
        st.dataframe(logs, use_container_width=True)
    else:
        st.caption("No cleaning operations performed yet.")
except Exception as exc:
    st.warning(f"Could not load cleaning logs: {exc}")
