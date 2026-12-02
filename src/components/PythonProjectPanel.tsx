import React from 'react';

const PROJECT_TREE = `data_visualization/
├── app.py
├── requirements.txt
├── README.md
├── database.py
├── modules/
│   ├── __init__.py
│   ├── data_loader.py
│   ├── data_cleaning.py
│   ├── analysis.py
│   ├── matplotlib_charts.py
│   ├── seaborn_charts.py
│   └── report_generator.py
├── pages/
│   ├── 1_Dashboard.py
│   ├── 2_Upload_Data.py
│   ├── 3_Data_Cleaning.py
│   ├── 4_Visualizations.py
│   ├── 5_Reports.py
│   └── 6_About.py
├── sample_data/
│   └── students.csv
├── exports/
└── tests/
    └── test_all.py`;

export const PythonProjectPanel: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Python & Streamlit Source Project (data_visualization/)
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Complete modular Python 3.11+ codebase generated alongside this live web dashboard using Streamlit, Pandas, NumPy, Matplotlib, Seaborn, Plotly, FPDF2, OpenPyXL, and SQLite.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Project Directory Tree
            </h3>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
              {PROJECT_TREE}
            </pre>
          </div>

          <div className="space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                VS Code Terminal Execution Commands
              </h3>
              <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">{`cd data_visualization
python -m venv venv

# Windows:
venv\\Scripts\\activate

# macOS / Linux:
source venv/bin/activate

pip install -r requirements.txt
streamlit run app.py`}</pre>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Automated Test Suite
              </h3>
              <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">{`python -m unittest discover -s tests -v`}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
