"""Seaborn statistical visualization generators with safe error handling."""

from __future__ import annotations

from typing import Optional, Tuple

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns


def _configure_seaborn(dark_mode: bool) -> dict[str, str]:
    """Configure Seaborn style and return colors for figure/text styling."""
    if dark_mode:
        sns.set_theme(style="darkgrid")
        return {"bg": "#0f172a", "panel": "#1e293b", "fg": "#f8fafc"}
    sns.set_theme(style="whitegrid")
    return {"bg": "#ffffff", "panel": "#f8fafc", "fg": "#0f172a"}


def create_seaborn_chart(
    df: pd.DataFrame,
    chart_type: str,
    x_col: Optional[str] = None,
    y_col: Optional[str] = None,
    hue_col: Optional[str] = None,
    title: str = "",
    palette: str = "viridis",
    dark_mode: bool = False,
) -> Tuple[Optional[plt.Figure], Optional[str]]:
    """
    Generate a Seaborn statistical chart:
    Supported chart_type values:
    - 'Heatmap'
    - 'Pair Plot'
    - 'Count Plot'
    - 'Violin Plot'
    - 'Distribution Plot'
    - 'Correlation Analysis'
    """
    if df is None or df.empty:
        return None, "Cannot render Seaborn visualization: dataset is empty."

    theme = _configure_seaborn(dark_mode)
    valid_hue = hue_col if (hue_col and hue_col != "None" and hue_col in df.columns) else None

    try:
        if chart_type in ("Heatmap", "Correlation Analysis"):
            numeric_df = df.select_dtypes(include=[np.number])
            if numeric_df.shape[1] < 2:
                return None, "At least 2 numeric columns are required for a Correlation Heatmap."
            corr = numeric_df.corr()
            fig, ax = plt.subplots(figsize=(9, 6))
            fig.patch.set_facecolor(theme["bg"])
            ax.set_facecolor(theme["panel"])
            cmap = "coolwarm" if chart_type == "Correlation Analysis" else palette
            sns.heatmap(
                corr,
                annot=True,
                fmt=".2f",
                cmap=cmap,
                linewidths=0.5,
                vmin=-1,
                vmax=1,
                ax=ax,
            )
            ax.set_title(title or f"{chart_type} Matrix", color=theme["fg"], fontweight="bold", pad=12)
            ax.tick_params(colors=theme["fg"], labelsize=9)
            fig.tight_layout()
            return fig, None

        if chart_type == "Pair Plot":
            numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
            if len(numeric_cols) < 2:
                return None, "At least 2 numeric columns are required for a Pair Plot."
            selected_cols = numeric_cols[:4]
            plot_df = df[selected_cols + ([valid_hue] if valid_hue and valid_hue not in selected_cols else [])].dropna()
            if len(plot_df) < 3:
                return None, "At least 3 complete rows are required for a Pair Plot."
            grid = sns.pairplot(
                plot_df,
                vars=selected_cols,
                hue=valid_hue,
                palette=palette,
                diag_kind="kde",
                corner=False,
            )
            grid.fig.patch.set_facecolor(theme["bg"])
            grid.fig.suptitle(title or "Pair Plot of Numeric Features", y=1.02, color=theme["fg"], fontweight="bold")
            return grid.fig, None

        if chart_type == "Count Plot":
            if not x_col or x_col not in df.columns:
                return None, "Please select a valid column for Count Plot."
            top_cats = df[x_col].dropna().astype(str).value_counts().head(15).index.tolist()
            if not top_cats:
                return None, "No non-null values found for Count Plot."
            subset = df[df[x_col].astype(str).isin(top_cats)].copy()
            fig, ax = plt.subplots(figsize=(9, 5))
            fig.patch.set_facecolor(theme["bg"])
            ax.set_facecolor(theme["panel"])
            sns.countplot(data=subset, x=x_col, hue=valid_hue, palette=palette, ax=ax)
            plt.setp(ax.get_xticklabels(), rotation=25, ha="right")
            ax.set_title(title or f"Count Plot of {x_col}", color=theme["fg"], fontweight="bold", pad=12)
            ax.tick_params(colors=theme["fg"])
            ax.xaxis.label.set_color(theme["fg"])
            ax.yaxis.label.set_color(theme["fg"])
            fig.tight_layout()
            return fig, None

        if chart_type == "Violin Plot":
            if not y_col or y_col not in df.columns:
                return None, "Please select a numeric Y-axis column for Violin Plot."
            if not pd.api.types.is_numeric_dtype(df[y_col]):
                return None, f"Y-axis '{y_col}' must be numeric for a Violin Plot."
            fig, ax = plt.subplots(figsize=(9, 5))
            fig.patch.set_facecolor(theme["bg"])
            ax.set_facecolor(theme["panel"])
            if x_col and x_col in df.columns and x_col != y_col:
                top_cats = df[x_col].dropna().astype(str).value_counts().head(10).index.tolist()
                subset = df[df[x_col].astype(str).isin(top_cats)].dropna(subset=[y_col])
                if len(subset) < 2:
                    plt.close(fig)
                    return None, "Insufficient non-null records for Violin Plot."
                sns.violinplot(data=subset, x=x_col, y=y_col, hue=valid_hue, palette=palette, ax=ax)
                plt.setp(ax.get_xticklabels(), rotation=25, ha="right")
                default_title = f"Violin Plot of {y_col} by {x_col}"
            else:
                subset = df[[y_col]].dropna()
                if len(subset) < 2:
                    plt.close(fig)
                    return None, "At least 2 numeric values are required for Violin Plot."
                sns.violinplot(data=subset, y=y_col, palette=palette, ax=ax)
                default_title = f"Violin Distribution of {y_col}"
            ax.set_title(title or default_title, color=theme["fg"], fontweight="bold", pad=12)
            ax.tick_params(colors=theme["fg"])
            ax.xaxis.label.set_color(theme["fg"])
            ax.yaxis.label.set_color(theme["fg"])
            fig.tight_layout()
            return fig, None

        if chart_type == "Distribution Plot":
            target = x_col if (x_col and x_col in df.columns and pd.api.types.is_numeric_dtype(df[x_col])) else y_col
            if not target or target not in df.columns or not pd.api.types.is_numeric_dtype(df[target]):
                return None, "Please select a numeric column for the Distribution Plot."
            subset = df[[target] + ([valid_hue] if valid_hue and valid_hue != target else [])].dropna()
            if len(subset) < 2:
                return None, "At least 2 non-null numeric observations are required."
            fig, ax = plt.subplots(figsize=(9, 5))
            fig.patch.set_facecolor(theme["bg"])
            ax.set_facecolor(theme["panel"])
            sns.histplot(
                data=subset,
                x=target,
                hue=valid_hue if valid_hue and valid_hue != target else None,
                kde=True,
                palette=palette,
                ax=ax,
            )
            ax.set_title(title or f"Distribution & KDE of {target}", color=theme["fg"], fontweight="bold", pad=12)
            ax.tick_params(colors=theme["fg"])
            ax.xaxis.label.set_color(theme["fg"])
            ax.yaxis.label.set_color(theme["fg"])
            fig.tight_layout()
            return fig, None

        return None, f"Unsupported Seaborn chart type: '{chart_type}'."

    except Exception as exc:
        return None, f"Error rendering Seaborn {chart_type}: {exc}"
