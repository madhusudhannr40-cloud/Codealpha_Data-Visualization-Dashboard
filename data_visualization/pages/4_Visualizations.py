"""Page 4: Matplotlib, Seaborn, and Interactive Plotly Visualizations with filtering and image export."""

from __future__ import annotations

import sys
from pathlib import Path

import matplotlib.pyplot as plt
import plotly.express as px
import streamlit as st

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app import apply_theme_styles, configure_app_state, render_sidebar
from database import log_visualization
from modules.analysis import get_column_types
from modules.matplotlib_charts import create_matplotlib_chart, fig_to_png_bytes
from modules.seaborn_charts import create_seaborn_chart


st.set_page_config(page_title="Visualizations | Data Visualization", page_icon="🎨", layout="wide")
configure_app_state()
apply_theme_styles()
render_sidebar()

st.title("Interactive Visualization Studio")

df = st.session_state.get("df")
if df is None or df.empty:
    st.warning("No dataset loaded. Please upload a file on the Upload Data page.")
    st.stop()

dark_mode = st.session_state.get("theme_mode", "Light") == "Dark"
col_types = get_column_types(df)
all_cols = list(df.columns)
num_cols = col_types["numeric"]
cat_cols = col_types["categorical"]
dataset_name = st.session_state.get("dataset_name", "dataset")

with st.expander("Interactive Data Filters", expanded=False):
    filtered_df = df.copy()
    if cat_cols:
        filter_col = st.selectbox("Filter by Category Column", ["None"] + cat_cols)
        if filter_col != "None":
            unique_vals = sorted(filtered_df[filter_col].dropna().astype(str).unique().tolist())
            selected_vals = st.multiselect(f"Values for {filter_col}", unique_vals, default=unique_vals)
            if selected_vals:
                filtered_df = filtered_df[filtered_df[filter_col].astype(str).isin(selected_vals)]

    if num_cols:
        range_col = st.selectbox("Filter by Numeric Range", ["None"] + num_cols)
        if range_col != "None":
            series = filtered_df[range_col].dropna()
            if not series.empty and float(series.min()) < float(series.max()):
                min_v, max_v = float(series.min()), float(series.max())
                lo, hi = st.slider(f"Range for {range_col}", min_v, max_v, (min_v, max_v))
                filtered_df = filtered_df[(filtered_df[range_col] >= lo) & (filtered_df[range_col] <= hi)]

    st.caption(f"Filtered records: {len(filtered_df):,} of {len(df):,}")

if filtered_df.empty:
    st.error("Current filter selection leaves 0 rows. Broaden your filter criteria.")
    st.stop()

engine = st.radio(
    "Visualization Engine",
    ["Matplotlib Charts", "Seaborn Statistical Plots", "Plotly Interactive Charts"],
    horizontal=True,
)

if engine == "Matplotlib Charts":
    c1, c2, c3 = st.columns(3)
    with c1:
        chart_type = st.selectbox(
            "Chart Type",
            ["Bar Chart", "Line Chart", "Pie Chart", "Histogram", "Scatter Plot", "Box Plot"],
        )
    with c2:
        x_col = st.selectbox("X-Axis / Category", all_cols, index=0)
    with c3:
        y_options = ["None"] + num_cols if chart_type in ("Bar Chart", "Pie Chart") else all_cols
        default_y_idx = 1 if len(y_options) > 1 else 0
        y_choice = st.selectbox("Y-Axis / Value", y_options, index=default_y_idx)
        y_col = None if y_choice == "None" else y_choice

    o1, o2, o3 = st.columns(3)
    with o1:
        custom_title = st.text_input("Custom Chart Title", value="")
    with o2:
        accent_color = st.color_picker("Primary Color", value="#2563eb")
    with o3:
        bins = st.slider("Histogram Bins", 5, 50, 15) if chart_type == "Histogram" else 15

    fig, err = create_matplotlib_chart(
        filtered_df,
        chart_type=chart_type,
        x_col=x_col,
        y_col=y_col,
        title=custom_title,
        color=accent_color,
        bins=bins,
        dark_mode=dark_mode,
    )
    if err:
        st.error(err)
    elif fig is not None:
        st.pyplot(fig, use_container_width=True)
        png_bytes = fig_to_png_bytes(fig)
        plt.close(fig)

        b1, b2 = st.columns(2)
        with b1:
            st.download_button(
                "Download Chart Image (PNG)",
                data=png_bytes,
                file_name=f"{chart_type.lower().replace(' ', '_')}.png",
                mime="image/png",
            )
        with b2:
            if st.button("Save Chart Snapshot to PDF Report"):
                st.session_state["saved_charts"].append(
                    {"title": custom_title or f"Matplotlib {chart_type}", "bytes": png_bytes}
                )
                try:
                    log_visualization(dataset_name, "Matplotlib", chart_type, custom_title or chart_type, x_col, y_col)
                except Exception:
                    pass
                st.success("Saved chart snapshot for PDF Report export.")

elif engine == "Seaborn Statistical Plots":
    c1, c2, c3 = st.columns(3)
    with c1:
        sb_type = st.selectbox(
            "Seaborn Plot Type",
            ["Heatmap", "Pair Plot", "Count Plot", "Violin Plot", "Distribution Plot", "Correlation Analysis"],
        )
    with c2:
        x_col = st.selectbox("X-Axis / Column", all_cols, index=0)
    with c3:
        y_col = st.selectbox("Y-Axis (Numeric)", num_cols if num_cols else all_cols, index=0)

    o1, o2, o3 = st.columns(3)
    with o1:
        hue_col = st.selectbox("Hue / Grouping", ["None"] + cat_cols, index=0)
    with o2:
        palette = st.selectbox("Color Palette", ["viridis", "coolwarm", "mako", "rocket", "Set2", "pastel"])
    with o3:
        custom_title = st.text_input("Custom Plot Title", value="")

    fig, err = create_seaborn_chart(
        filtered_df,
        chart_type=sb_type,
        x_col=x_col,
        y_col=y_col,
        hue_col=hue_col,
        title=custom_title,
        palette=palette,
        dark_mode=dark_mode,
    )
    if err:
        st.error(err)
    elif fig is not None:
        st.pyplot(fig, use_container_width=True)
        png_bytes = fig_to_png_bytes(fig)
        plt.close(fig)

        b1, b2 = st.columns(2)
        with b1:
            st.download_button(
                "Download Seaborn Plot (PNG)",
                data=png_bytes,
                file_name=f"seaborn_{sb_type.lower().replace(' ', '_')}.png",
                mime="image/png",
            )
        with b2:
            if st.button("Save Seaborn Plot to PDF Report"):
                st.session_state["saved_charts"].append(
                    {"title": custom_title or f"Seaborn {sb_type}", "bytes": png_bytes}
                )
                try:
                    log_visualization(dataset_name, "Seaborn", sb_type, custom_title or sb_type, x_col, y_col)
                except Exception:
                    pass
                st.success("Saved Seaborn plot for PDF Report export.")

else:
    template = "plotly_dark" if dark_mode else "plotly_white"
    c1, c2, c3 = st.columns(3)
    with c1:
        p_type = st.selectbox("Interactive Chart Type", ["Scatter", "Bar", "Line", "Box", "Violin", "Histogram"])
    with c2:
        x_col = st.selectbox("X-Axis", all_cols, index=0, key="px_x")
    with c3:
        y_col = st.selectbox("Y-Axis", num_cols if num_cols else all_cols, index=0, key="px_y")

    o1, o2 = st.columns(2)
    with o1:
        color_col = st.selectbox("Color Grouping", ["None"] + cat_cols, index=0)
    with o2:
        p_title = st.text_input("Chart Title", value=f"{p_type}: {y_col} vs {x_col}")

    color_arg = None if color_col == "None" else color_col
    try:
        if p_type == "Scatter":
            fig = px.scatter(filtered_df, x=x_col, y=y_col, color=color_arg, title=p_title, template=template)
        elif p_type == "Bar":
            fig = px.bar(filtered_df, x=x_col, y=y_col, color=color_arg, title=p_title, template=template)
        elif p_type == "Line":
            fig = px.line(filtered_df, x=x_col, y=y_col, color=color_arg, title=p_title, template=template)
        elif p_type == "Box":
            fig = px.box(filtered_df, x=x_col, y=y_col, color=color_arg, title=p_title, template=template)
        elif p_type == "Violin":
            fig = px.violin(filtered_df, x=x_col, y=y_col, color=color_arg, box=True, title=p_title, template=template)
        else:
            fig = px.histogram(filtered_df, x=x_col, color=color_arg, title=p_title, template=template)

        st.plotly_chart(fig, use_container_width=True)
    except Exception as exc:
        st.error(f"Could not render Plotly chart: {exc}")
