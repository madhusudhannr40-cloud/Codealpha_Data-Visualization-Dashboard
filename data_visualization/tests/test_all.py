"""Comprehensive unit and integration test suite for the data_visualization project."""

from __future__ import annotations

import io
import sys
import tempfile
import unittest
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import database  # noqa: E402


class TestSQLiteDatabase(unittest.TestCase):
    """Verify SQLite persistence works using Python standard library sqlite3."""

    def test_database_roundtrip(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_file = Path(tmpdir) / "test_history.db"
            database.init_db(db_file)
            row_id = database.log_analysis(
                dataset_name="students.csv",
                row_count=40,
                column_count=14,
                missing_values=4,
                duplicate_rows=0,
                summary={"avg_gpa": 3.38},
                db_path=db_file,
            )
            self.assertGreater(row_id, 0)
            history = database.fetch_analysis_history(db_path=db_file)
            self.assertEqual(len(history), 1)
            self.assertEqual(history[0]["dataset_name"], "students.csv")

            clean_id = database.log_cleaning_action(
                dataset_name="students.csv",
                action_type="remove_duplicates",
                details="Removed 1 row",
                rows_before=40,
                rows_after=39,
                db_path=db_file,
            )
            self.assertGreater(clean_id, 0)
            self.assertEqual(len(database.fetch_cleaning_logs(db_path=db_file)), 1)

            viz_id = database.log_visualization(
                dataset_name="students.csv",
                library_name="Matplotlib",
                chart_type="Bar Chart",
                chart_title="GPA by Dept",
                x_axis="department",
                y_axis="gpa",
                db_path=db_file,
            )
            self.assertGreater(viz_id, 0)
            self.assertEqual(len(database.fetch_visualization_logs(db_path=db_file)), 1)

            database.clear_history(db_path=db_file)
            self.assertEqual(database.fetch_analysis_history(db_path=db_file), [])


class TestAnalyticsPipeline(unittest.TestCase):
    """Verify data loading, cleaning, analysis, charts, and reports when pandas/matplotlib/seaborn are installed."""

    @classmethod
    def setUpClass(cls) -> None:
        try:
            import pandas as pd  # noqa: F401
            import matplotlib  # noqa: F401
            import seaborn  # noqa: F401
            import openpyxl  # noqa: F401
            import fpdf  # noqa: F401
            cls.deps_available = True
        except ImportError:
            cls.deps_available = False

    def test_full_pipeline(self) -> None:
        if not self.deps_available:
            self.skipTest("Third-party analytics dependencies not installed in current Python runtime.")

        import matplotlib.pyplot as plt
        import pandas as pd
        from modules.analysis import (
            generate_key_insights,
            get_correlation_matrix,
            get_dataset_overview,
            get_numerical_summary,
        )
        from modules.data_cleaning import (
            convert_column_type,
            handle_missing_values,
            remove_duplicates,
            rename_columns,
            select_columns,
        )
        from modules.data_loader import (
            export_for_tableau_csv,
            export_for_tableau_excel,
            load_dataset,
            load_sample_dataset,
        )
        from modules.matplotlib_charts import create_matplotlib_chart, fig_to_png_bytes
        from modules.report_generator import generate_pdf_report, generate_statistical_csv, generate_summary_csv
        from modules.seaborn_charts import create_seaborn_chart

        # 1. Sample CSV loading + invalid file handling
        df, err = load_sample_dataset()
        self.assertIsNone(err)
        self.assertIsNotNone(df)
        assert df is not None

        bad_df, bad_err = load_dataset(io.BytesIO(b""), filename="empty.csv")
        self.assertIsNone(bad_df)
        self.assertIsNotNone(bad_err)

        bad_ext_df, bad_ext_err = load_dataset(io.BytesIO(b"a,b\n1,2"), filename="bad.txt")
        self.assertIsNone(bad_ext_df)
        self.assertIn("Unsupported", bad_ext_err or "")

        # 2. Excel roundtrip upload
        xlsx_bytes = export_for_tableau_excel(df)
        xlsx_df, xlsx_err = load_dataset(io.BytesIO(xlsx_bytes), filename="test.xlsx")
        self.assertIsNone(xlsx_err)
        self.assertEqual(len(xlsx_df), len(df))

        # 3. Cleaning operations
        df_clean, _ = handle_missing_values(df, "fill_median")
        self.assertEqual(int(df_clean.isna().sum().sum()), 0)
        df_dedup, _ = remove_duplicates(df_clean, subset=["name", "department"])
        self.assertLessEqual(len(df_dedup), len(df_clean))
        df_renamed, _ = rename_columns(df_dedup, {"gpa": "GPA"})
        self.assertIn("GPA", df_renamed.columns)
        df_selected, _ = select_columns(df_renamed, ["name", "department", "math_score", "science_score", "GPA"])
        self.assertEqual(len(df_selected.columns), 5)
        df_typed, _ = convert_column_type(df_selected, "department", "category")
        self.assertEqual(str(df_typed["department"].dtype), "category")

        # 4. Overview & analysis
        overview = get_dataset_overview(df_clean)
        self.assertGreater(overview["total_rows"], 0)
        self.assertFalse(get_numerical_summary(df_clean).empty)
        self.assertFalse(get_correlation_matrix(df_clean).empty)
        self.assertGreater(len(generate_key_insights(df_clean)), 0)

        # 5. Matplotlib & Seaborn chart coverage
        saved_images = []
        for chart_type in ["Bar Chart", "Line Chart", "Pie Chart", "Histogram", "Scatter Plot", "Box Plot"]:
            fig, cerr = create_matplotlib_chart(
                df_clean,
                chart_type=chart_type,
                x_col="department" if chart_type in ("Bar Chart", "Pie Chart", "Box Plot") else "study_hours_per_week",
                y_col="gpa" if chart_type != "Histogram" else None,
            )
            self.assertIsNone(cerr, msg=f"Matplotlib {chart_type} failed: {cerr}")
            self.assertIsNotNone(fig)
            if chart_type == "Bar Chart" and fig is not None:
                saved_images.append({"title": "Sample Bar", "bytes": fig_to_png_bytes(fig)})
            if fig is not None:
                plt.close(fig)

        for sb_type in ["Heatmap", "Pair Plot", "Count Plot", "Violin Plot", "Distribution Plot", "Correlation Analysis"]:
            fig, serr = create_seaborn_chart(
                df_clean,
                chart_type=sb_type,
                x_col="department" if sb_type in ("Count Plot", "Violin Plot") else "gpa",
                y_col="gpa",
            )
            self.assertIsNone(serr, msg=f"Seaborn {sb_type} failed: {serr}")
            self.assertIsNotNone(fig)
            if fig is not None:
                plt.close(fig)

        # 6. Reports & Tableau CSV
        self.assertTrue(export_for_tableau_csv(df_clean).startswith(b"\xef\xbb\xbf"))
        self.assertGreater(len(generate_summary_csv(df_clean)), 10)
        self.assertGreater(len(generate_statistical_csv(df_clean)), 10)
        pdf_bytes = generate_pdf_report(df_clean, "students.csv", chart_images=saved_images)
        self.assertTrue(pdf_bytes.startswith(b"%PDF"))


if __name__ == "__main__":
    unittest.main()
