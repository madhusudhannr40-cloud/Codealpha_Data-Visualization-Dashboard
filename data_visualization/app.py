"""Main entry point for the Data Visualization & Interactive Analytics Streamlit Application."""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from database import fetch_analysis_history, init_db, log_analysis
from modules.analysis import generate_key_insights, get_dataset_overview
from modules.data_loader import load_sample_dataset


def configure_app_state() -> None:
    """Initialize Streamlit session state and SQLite database safely."""
    try:
        init_db()
    except Exception as exc:
        st.warning(f"SQLite history unavailable: {exc}")

    if "theme_mode" not in st.session_state:
        st.session_state["theme_mode"] = "Light"

    if "saved_charts" not in st.session_state:
        st.session_state["saved_charts"] = []

    if "df" not in st.session_state:
        sample_df, err = load_sample_dataset()
        if sample_df is not None:
            st.session_state["df"] = sample_df
            st.session_state["raw_df"] = sample_df.copy()
            st.session_state["dataset_name"] = "students.csv (Sample)"
            overview = get_dataset_overview(sample_df)
            try:
                log_analysis(
                    dataset_name="students.csv (Sample)",
                    row_count=overview["total_rows"],
                    column_count=overview["total_columns"],
                    missing_values=overview["missing_values"],
                    duplicate_rows=overview["duplicate_rows"],
                )
            except Exception:
                pass
        else:
            st.session_state["df"] = None
            st.session_state["raw_df"] = None
            st.session_state["dataset_name"] = "None"
            if err:
                st.error(err)


def apply_theme_styles() -> None:
    """Apply responsive Light or Dark theme styling across pages."""
    dark = st.session_state.get("theme_mode", "Light") == "Dark"
    bg = "#0f172a" if dark else "#f8fafc"
    card_bg = "#1e293b" if dark else "#ffffff"
    text_color = "#f8fafc" if dark else "#0f172a"
    muted = "#94a3b8" if dark else "#475569"
    border = "#334155" if dark else "#e2e8f0"

    st.markdown(
        f"""
        <style>
        .stApp {{
            background-color: {bg};
            color: {text_color};
        }}
        .metric-card {{
            background-color: {card_bg};
            border: 1px solid {border};
            border-radius: 10px;
            padding: 16px 18px;
        }}
        .metric-label {{
            color: {muted};
            font-size: 0.85rem;
            margin-bottom: 4px;
        }}
        .metric-value {{
            color: {text_color};
            font-size: 1.65rem;
            font-weight: 700;
        }}
        </style>
        """,
        unsafe_allow_html=True,
    )


def render_sidebar() -> None:
    """Render shared sidebar navigation info and theme toggle."""
    with st.sidebar:
        st.title("Analytics Studio")
        st.caption("Pandas · Matplotlib · Seaborn · Plotly · Tableau")
        theme = st.radio(
            "Appearance Theme",
            options=["Light", "Dark"],
            index=0 if st.session_state.get("theme_mode", "Light") == "Light" else 1,
            horizontal=True,
        )
        st.session_state["theme_mode"] = theme
        st.divider()
        active_name = st.session_state.get("dataset_name", "None")
        active_df = st.session_state.get("df")
        st.markdown(f"**Active Dataset:** `{active_name}`")
        if active_df is not None:
            st.caption(f"{len(active_df):,} rows × {len(active_df.columns)} columns")
        else:
            st.caption("No dataset loaded yet.")


def main() -> None:
    st.set_page_config(
        page_title="Data Visualization & Interactive Analytics",
        page_icon="📊",
        layout="wide",
        initial_sidebar_state="expanded",
    )
    configure_app_state()
    apply_theme_styles()
    render_sidebar()

    st.title("Data Visualization & Interactive Analytics Dashboard")
    st.markdown(
        "Upload CSV or Excel datasets, clean records, generate Matplotlib, Seaborn, and Plotly charts, "
        "export Tableau-ready datasets, and download comprehensive CSV & PDF reports."
    )

    df = st.session_state.get("df")
    if df is not None and not df.empty:
        overview = get_dataset_overview(df)
        c1, c2, c3, c4 = st.columns(4)
        with c1:
            st.metric("Total Records", f"{overview['total_rows']:,}")
        with c2:
            st.metric("Total Columns", f"{overview['total_columns']}")
        with c3:
            st.metric("Missing Values", f"{overview['missing_values']:,}")
        with c4:
            st.metric("Duplicate Rows", f"{overview['duplicate_rows']:,}")

        st.subheader("Automated Dataset Insights")
        for insight in generate_key_insights(df):
            st.info(insight)

        st.subheader("Quick Preview")
        st.dataframe(df.head(10), use_container_width=True)

    st.subheader("Recent Analysis History (SQLite)")
    try:
        history = fetch_analysis_history(limit=8)
        if history:
            st.dataframe(history, use_container_width=True)
        else:
            st.caption("No history entries logged yet.")
    except Exception as exc:
        st.warning(f"Could not read analysis history: {exc}")


if __name__ == "__main__":
    main()
