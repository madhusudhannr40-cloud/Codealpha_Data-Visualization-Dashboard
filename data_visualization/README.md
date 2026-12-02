# Data Visualization and Interactive Analytics Dashboard

A complete Python & Streamlit web application for uploading CSV/Excel datasets, cleaning data, performing statistical analysis, building Matplotlib, Seaborn, and Plotly visualizations, exporting Tableau-ready datasets, and generating CSV & PDF reports.

## Project Structure

```text
data_visualization/
│
├── app.py
├── requirements.txt
├── README.md
├── database.py
│
├── modules/
│   ├── __init__.py
│   ├── data_loader.py
│   ├── data_cleaning.py
│   ├── analysis.py
│   ├── matplotlib_charts.py
│   ├── seaborn_charts.py
│   └── report_generator.py
│
├── pages/
│   ├── 1_Dashboard.py
│   ├── 2_Upload_Data.py
│   ├── 3_Data_Cleaning.py
│   ├── 4_Visualizations.py
│   ├── 5_Reports.py
│   └── 6_About.py
│
├── sample_data/
│   └── students.csv
│
├── exports/
└── tests/
    └── test_all.py
```

## Installation & Execution (VS Code Terminal)

1. Navigate into the project directory:
```bash
cd data_visualization
```

2. Create a virtual environment:
```bash
python -m venv venv
```

3. Activate the virtual environment:
- **Windows (Command Prompt / PowerShell):**
```bash
venv\Scripts\activate
```
- **macOS / Linux:**
```bash
source venv/bin/activate
```

4. Install dependencies:
```bash
pip install -r requirements.txt
```

5. Run the Streamlit application:
```bash
streamlit run app.py
```

## Running Automated Tests

```bash
python -m unittest discover -s tests -v
```

## Tableau Public / Desktop Integration Guide

*(Note: Datasets are exported as Tableau-compatible CSV and Excel files for manual import into Tableau Public or Tableau Desktop; no automatic external Tableau connection is claimed.)*

1. Clean your dataset in **3_Data_Cleaning.py** and download `tableau_ready_dataset.csv` or `tableau_ready_dataset.xlsx`.
2. Open **Tableau Public** or **Tableau Desktop**.
3. Go to **Connect -> To a File -> Text file** (for CSV) or **Microsoft Excel** (for `.xlsx`).
4. Review field classifications (Dimensions vs. Measures) on the **Data Source** tab.
5. Build worksheets (bar charts, scatter plots, box plots), drag categorical columns to **Filters -> Show Filter**, combine sheets on a **Dashboard**, and enable **Use as Filter** for interactive cross-filtering.
