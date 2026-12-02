"""Page 1: Executive Dashboard with dataset KPIs, summary statistics, and overview."""

from __future__ import annotations

import sys
from pathlib import Path

import plotly.express as px
import streamlit as st

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app import apply_theme_styles, configure_app_state, render_sidebar
from modules.analysis import (
    generate_key_insights,
    get_categorical_summary,
    get_column_profile,
    get_dataset_overview,
    get_numerical_summary,
)


st.set_page_config(page_title="Dashboard | Data Visualization", page_icon="📈", layout="wide")
configure_app_state()
apply_theme_styles()
render_sidebar()

st.title("Interactive Analytics Dashboard")

df = st.session_state.get("df")
if df is None or df.empty:
    st.warning("No active dataset loaded. Visit the Upload Data page to load a CSV or Excel file.")
    st.stop()

overview = get_dataset_overview(df)

col1, col2, col3, col4, col5 = st.columns(5)
col1.metric("Total Records", f"{overview['total_rows']:,}")
col2.metric("Total Columns", f"{overview['total_columns']}")
col3.metric("Missing Values", f"{overview['missing_values']:,}")
col4.metric("Duplicate Records", f"{overview['duplicate_rows']:,}")
col5.metric("Completeness", f"{overview['completeness_pct']}%")

st.divider()

left_col, right_col = st.columns([1.4, 1])
with left_col:
    st.subheader("Dataset Overview & Preview")
    st.dataframe(df.head(20), use_container_width=True)

with right_col:
    st.subheader("Key Analytical Insights")
    for insight in generate_key_insights(df):
        st.success(insight)

st.subheader("Column Profile")
st.dataframe(get_column_profile(df), use_container_width=True)

tab_num, tab_cat, tab_quick = st.tabs(["Numerical Summary", "Categorical Summary", "Quick Interactive Exploration"])

with tab_num:
    num_summary = get_numerical_summary(df)
    if num_summary.empty:
        st.info("No numeric columns detected in this dataset.")
    else:
        st.dataframe(num_summary, use_container_width=True)

with tab_cat:
    cat_summary = get_categorical_summary(df)
    if cat_summary.empty:
        st.info("No categorical columns detected in this dataset.")
    else:
        st.dataframe(cat_summary, use_container_width=True)

with tab_quick:
    numeric_cols = overview["numeric_columns"]
    cat_cols = overview["categorical_columns"]
    plotly_template = "plotly_dark" if st.session_state.get("theme_mode") == "Dark" else "plotly_white"

    if numeric_cols and cat_cols:
        q_cat = st.selectbox("Group By Category", cat_cols, index=0)
        q_num = st.selectbox("Metric (Mean)", numeric_cols, index=0)
        agg = df.groupby(q_cat, dropna=True, observed=True)[q_num].mean().reset_index()
        fig = px.bar(
            agg,
            x=q_cat,
            y=q_num,
            color=q_cat,
            title=f"Average {q_num} by {q_cat}",
            template=plotly_template,
        )
        st.plotly_chart(fig, use_container_width=True)
    elif numeric_cols:
        q_num = st.selectbox("Select Numeric Column", numeric_cols, index=0)
        fig = px.histogram(df, x=q_num, title=f"Distribution of {q_num}", template=plotly_template)
        st.plotly_chart(fig, use_container_width=True)
    else:
        st.info("Upload a dataset with numeric columns to explore quick charts.")
