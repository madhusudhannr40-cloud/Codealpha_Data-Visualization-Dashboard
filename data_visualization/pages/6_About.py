"""Page 6: Project Documentation & Tableau Public/Desktop Integration Guide."""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app import apply_theme_styles, configure_app_state, render_sidebar


st.set_page_config(page_title="About & Tableau Guide | Data Visualization", page_icon="📘", layout="wide")
configure_app_state()
apply_theme_styles()
render_sidebar()

st.title("About & Tableau Integration Guide")

st.markdown(
    """
    ### Application Architecture
    This application combines **Python**, **Streamlit**, **Pandas**, **NumPy**, **Matplotlib**,
    **Seaborn**, **Plotly**, and **SQLite** to provide an end-to-end interactive data analytics workflow:
    1. **Upload & Validate** CSV or Excel (`.xlsx`) datasets with schema and missing-value diagnostics.
    2. **Clean & Normalize** data (deduplication, imputation, column renaming, column subsetting, type conversion).
    3. **Visualize** distributions, relationships, and comparisons across Matplotlib, Seaborn, and Plotly.
    4. **Report & Export** summary CSVs, publication-ready PDF reports, and Tableau-compatible datasets.
    """
)

st.divider()

st.markdown(
    """
    ### How to Import Cleaned Datasets into Tableau Public / Tableau Desktop
    *(Note: Tableau files are exported for manual import into Tableau Desktop or Tableau Public; this app does not auto-connect to a Tableau Server instance.)*

    1. **Export from Data Cleaning**:
       - Navigate to **Data Cleaning** and click **Download Tableau-Compatible CSV** (`tableau_ready_dataset.csv`) or **Download Tableau-Compatible Excel (.xlsx)** (`tableau_ready_dataset.xlsx`).
       - Column headers are automatically normalized with clean title spacing and UTF-8 BOM encoding so Tableau recognizes dimensions and measures cleanly.
    2. **Connect in Tableau**:
       - Open **Tableau Public** or **Tableau Desktop**.
       - Under **Connect → To a File**, select **Text file** (for `.csv`) or **Microsoft Excel** (for `.xlsx`).
       - Locate and open your downloaded file, then verify Dimensions (text/categories) and Measures (numbers) on the **Data Source** tab.
    3. **Build Interactive Dashboards & Filters in Tableau**:
       - Create individual worksheets (e.g., *GPA by Department* bar chart, *Study Hours vs GPA* scatter plot, *Scholarship Breakdown* stacked bar).
       - Drag categorical fields (such as `Department`, `Gender`, or `City`) onto the **Filters** shelf and choose **Show Filter**.
       - Open a **New Dashboard**, drag your worksheets onto the canvas, and enable **Use as Filter** on your primary chart so clicking a category dynamically filters every sheet on the dashboard.
    """
)
