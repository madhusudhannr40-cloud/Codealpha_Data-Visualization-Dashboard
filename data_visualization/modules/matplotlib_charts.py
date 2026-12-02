"""Matplotlib visualization generators with safe error handling and PNG export."""

from __future__ import annotations

import io
from typing import Optional, Tuple

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd


def _apply_theme(ax: plt.Axes, fig: plt.Figure, dark_mode: bool) -> None:
    """Apply consistent light or dark styling to a Matplotlib figure."""
    if dark_mode:
        bg = "#0f172a"
        panel = "#1e293b"
        fg = "#f8fafc"
        grid = "#334155"
    else:
        bg = "#ffffff"
        panel = "#f8fafc"
        fg = "#0f172a"
        grid = "#e2e8f0"

    fig.patch.set_facecolor(bg)
    ax.set_facecolor(panel)
    ax.tick_params(colors=fg, labelsize=9)
    ax.xaxis.label.set_color(fg)
    ax.yaxis.label.set_color(fg)
    ax.title.set_color(fg)
    for spine in ax.spines.values():
        spine.set_color(grid)
    ax.grid(True, linestyle="--", linewidth=0.6, alpha=0.5, color=grid)


def fig_to_png_bytes(fig: plt.Figure) -> bytes:
    """Serialize a Matplotlib Figure to high-DPI PNG bytes."""
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=200, bbox_inches="tight", facecolor=fig.get_facecolor())
    buf.seek(0)
    return buf.getvalue()


def create_matplotlib_chart(
    df: pd.DataFrame,
    chart_type: str,
    x_col: Optional[str] = None,
    y_col: Optional[str] = None,
    title: str = "",
    color: str = "#2563eb",
    bins: int = 15,
    agg_func: str = "mean",
    dark_mode: bool = False,
) -> Tuple[Optional[plt.Figure], Optional[str]]:
    """
    Generate a Matplotlib chart:
    Supported chart_type values: 'Bar Chart', 'Line Chart', 'Pie Chart', 'Histogram', 'Scatter Plot', 'Box Plot'.
    Returns (fig, error_message).
    """
    if df is None or df.empty:
        return None, "Cannot render chart: dataset is empty."

    fig, ax = plt.subplots(figsize=(9, 5))
    _apply_theme(ax, fig, dark_mode)

    try:
        if chart_type == "Bar Chart":
            if not x_col or x_col not in df.columns:
                plt.close(fig)
                return None, "Please select a valid X-axis column for the Bar Chart."

            if y_col and y_col in df.columns and pd.api.types.is_numeric_dtype(df[y_col]):
                grouped = (
                    df[[x_col, y_col]]
                    .dropna()
                    .groupby(x_col, observed=True)[y_col]
                    .agg(agg_func if agg_func in ("mean", "sum", "median", "count") else "mean")
                    .sort_values(ascending=False)
                    .head(15)
                )
                if grouped.empty:
                    plt.close(fig)
                    return None, "Insufficient non-null data to render Bar Chart."
                ax.bar(grouped.index.astype(str), grouped.values, color=color, edgecolor="none", alpha=0.9)
                ax.set_ylabel(f"{y_col} ({agg_func})")
                default_title = f"{y_col} ({agg_func}) by {x_col}"
            else:
                counts = df[x_col].dropna().astype(str).value_counts().head(15)
                if counts.empty:
                    plt.close(fig)
                    return None, "No non-null values available for Bar Chart."
                ax.bar(counts.index, counts.values, color=color, edgecolor="none", alpha=0.9)
                ax.set_ylabel("Count")
                default_title = f"Record Count by {x_col}"

            ax.set_xlabel(x_col)
            plt.setp(ax.get_xticklabels(), rotation=30, ha="right")
            ax.set_title(title or default_title, fontweight="bold", pad=12)

        elif chart_type == "Line Chart":
            if not x_col or x_col not in df.columns or not y_col or y_col not in df.columns:
                plt.close(fig)
                return None, "Please select valid X and Y columns for the Line Chart."
            if not pd.api.types.is_numeric_dtype(df[y_col]):
                plt.close(fig)
                return None, f"Y-axis '{y_col}' must be numeric for a Line Chart."

            subset = df[[x_col, y_col]].dropna()
            if len(subset) < 2:
                plt.close(fig)
                return None, "At least 2 non-null rows are required for a Line Chart."

            if pd.api.types.is_numeric_dtype(subset[x_col]) or pd.api.types.is_datetime64_any_dtype(subset[x_col]):
                subset = subset.sort_values(by=x_col)
                ax.plot(subset[x_col], subset[y_col], color=color, marker="o", linewidth=2, markersize=4)
            else:
                grouped = subset.groupby(x_col, observed=True)[y_col].mean()
                ax.plot(grouped.index.astype(str), grouped.values, color=color, marker="o", linewidth=2, markersize=5)
                plt.setp(ax.get_xticklabels(), rotation=30, ha="right")

            ax.set_xlabel(x_col)
            ax.set_ylabel(y_col)
            ax.set_title(title or f"{y_col} across {x_col}", fontweight="bold", pad=12)

        elif chart_type == "Pie Chart":
            if not x_col or x_col not in df.columns:
                plt.close(fig)
                return None, "Please select a category column for the Pie Chart."

            if y_col and y_col in df.columns and pd.api.types.is_numeric_dtype(df[y_col]):
                series = df[[x_col, y_col]].dropna().groupby(x_col, observed=True)[y_col].sum()
                series = series[series > 0].sort_values(ascending=False).head(8)
                default_title = f"{y_col} Share by {x_col}"
            else:
                series = df[x_col].dropna().astype(str).value_counts().head(8)
                default_title = f"Distribution of {x_col}"

            if series.empty:
                plt.close(fig)
                return None, "No positive non-null values available for Pie Chart."

            ax.grid(False)
            text_color = "#f8fafc" if dark_mode else "#0f172a"
            wedges, texts, autotexts = ax.pie(
                series.values,
                labels=series.index.astype(str),
                autopct="%1.1f%%",
                startangle=140,
                textprops={"color": text_color, "fontsize": 9},
            )
            for autotext in autotexts:
                autotext.set_color("#ffffff")
                autotext.set_fontweight("bold")
            ax.axis("equal")
            ax.set_title(title or default_title, fontweight="bold", pad=12)

        elif chart_type == "Histogram":
            target = x_col if (x_col and x_col in df.columns) else y_col
            if not target or target not in df.columns:
                plt.close(fig)
                return None, "Please select a numeric column for the Histogram."
            if not pd.api.types.is_numeric_dtype(df[target]):
                plt.close(fig)
                return None, f"Column '{target}' must be numeric for a Histogram."

            values = df[target].dropna()
            if len(values) < 2:
                plt.close(fig)
                return None, "At least 2 non-null numeric values are required for a Histogram."

            ax.hist(values, bins=max(5, min(int(bins), 60)), color=color, edgecolor="#ffffff", alpha=0.88)
            ax.set_xlabel(target)
            ax.set_ylabel("Frequency")
            ax.set_title(title or f"Histogram of {target}", fontweight="bold", pad=12)

        elif chart_type == "Scatter Plot":
            if not x_col or x_col not in df.columns or not y_col or y_col not in df.columns:
                plt.close(fig)
                return None, "Please select both X and Y columns for a Scatter Plot."
            if not pd.api.types.is_numeric_dtype(df[x_col]) or not pd.api.types.is_numeric_dtype(df[y_col]):
                plt.close(fig)
                return None, "Both X and Y columns must be numeric for a Scatter Plot."

            subset = df[[x_col, y_col]].dropna()
            if len(subset) < 2:
                plt.close(fig)
                return None, "Insufficient paired numeric records for Scatter Plot."

            ax.scatter(subset[x_col], subset[y_col], color=color, alpha=0.78, edgecolors="#ffffff", linewidth=0.6, s=55)
            ax.set_xlabel(x_col)
            ax.set_ylabel(y_col)
            ax.set_title(title or f"{y_col} vs {x_col}", fontweight="bold", pad=12)

        elif chart_type == "Box Plot":
            if not y_col or y_col not in df.columns:
                plt.close(fig)
                return None, "Please select a numeric Y-axis column for the Box Plot."
            if not pd.api.types.is_numeric_dtype(df[y_col]):
                plt.close(fig)
                return None, f"Y-axis '{y_col}' must be numeric for a Box Plot."

            if x_col and x_col in df.columns and x_col != y_col:
                subset = df[[x_col, y_col]].dropna()
                if subset.empty:
                    plt.close(fig)
                    return None, "Insufficient non-null values for grouped Box Plot."
                categories = subset[x_col].astype(str).value_counts().head(10).index.tolist()
                data_groups = [subset.loc[subset[x_col].astype(str) == cat, y_col].values for cat in categories]
                bp = ax.boxplot(data_groups, tick_labels=categories, patch_artist=True)
                for box in bp["boxes"]:
                    box.set_facecolor(color)
                    box.set_alpha(0.75)
                plt.setp(ax.get_xticklabels(), rotation=25, ha="right")
                ax.set_xlabel(x_col)
                default_title = f"Box Plot of {y_col} by {x_col}"
            else:
                values = df[y_col].dropna().values
                if len(values) < 2:
                    plt.close(fig)
                    return None, "At least 2 values are required for a Box Plot."
                bp = ax.boxplot([values], tick_labels=[y_col], patch_artist=True)
                for box in bp["boxes"]:
                    box.set_facecolor(color)
                    box.set_alpha(0.75)
                default_title = f"Box Plot of {y_col}"

            ax.set_ylabel(y_col)
            ax.set_title(title or default_title, fontweight="bold", pad=12)

        else:
            plt.close(fig)
            return None, f"Unsupported Matplotlib chart type: '{chart_type}'."

        fig.tight_layout()
        return fig, None

    except Exception as exc:
        plt.close(fig)
        return None, f"Error rendering Matplotlib {chart_type}: {exc}"
