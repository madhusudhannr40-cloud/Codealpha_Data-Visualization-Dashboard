import React, { useMemo, useState } from 'react';
import { Download, FileText, Trash2 } from 'lucide-react';
import type { DataRow, SavedChartSnapshot } from '../types/analytics';
import {
  buildCsvDownload,
  computePearsonCorrelation,
  downloadTableauExcel,
  getDatasetOverview,
  getNumericalSummary,
  triggerFileDownload,
} from '../utils/dataEngine';
import {
  downloadAnalyticsPdfReport,
  downloadStatisticalReportCsv,
  downloadSummaryReportCsv,
} from '../utils/reportExport';

interface ReportsAndTableauPanelProps {
  rows: DataRow[];
  columns: string[];
  datasetName: string;
  savedCharts: SavedChartSnapshot[];
  onClearSavedCharts: () => void;
}

export const ReportsAndTableauPanel: React.FC<ReportsAndTableauPanelProps> = ({
  rows,
  columns,
  datasetName,
  savedCharts,
  onClearSavedCharts,
}) => {
  const [reportTitle, setReportTitle] = useState('Executive Data Analytics & Visualization Report');
  const overview = useMemo(() => getDatasetOverview(rows, columns), [rows, columns]);
  const numStats = useMemo(
    () => getNumericalSummary(rows, overview.numericColumns),
    [rows, overview.numericColumns],
  );
  const corrCols = overview.numericColumns.slice(0, 7);
  const corrMatrix = useMemo(() => computePearsonCorrelation(rows, corrCols), [rows, corrCols]);

  return (
    <div className="space-y-6">
      {/* Report Builder & Downloads */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Summary, Statistical & Visualization Reports
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Export structured CSV summaries or generate a multi-section PDF report containing saved chart snapshots.
        </p>

        <div className="mt-4 max-w-xl">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Report Title</label>
          <input
            type="text"
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => downloadSummaryReportCsv(rows, columns)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Dataset Summary Report (CSV)
          </button>
          <button
            type="button"
            onClick={() => downloadStatisticalReportCsv(rows, columns)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Statistical Analysis Report (CSV)
          </button>
          <button
            type="button"
            onClick={() => downloadAnalyticsPdfReport(rows, columns, datasetName, reportTitle, savedCharts)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <FileText className="h-3.5 w-3.5" />
            Download Full Report (PDF)
          </button>
        </div>
      </div>

      {/* Saved Chart Snapshots */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Visualization Report Snapshots ({savedCharts.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Charts saved from the Visualizations tab are automatically embedded into your PDF report.
            </p>
          </div>
          {savedCharts.length > 0 && (
            <button
              type="button"
              onClick={onClearSavedCharts}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Snapshots
            </button>
          )}
        </div>

        {savedCharts.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            No chart snapshots saved yet. Open Visualizations and click &ldquo;Save to PDF Report&rdquo;.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {savedCharts.map((snap) => (
              <div key={snap.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <p className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {snap.title} · {snap.library} · {snap.createdAt}
                </p>
                <img
                  src={snap.dataUrl}
                  alt={snap.title}
                  className="w-full rounded border border-slate-100 dark:border-slate-800"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Statistical & Correlation Preview */}
      {corrCols.length >= 2 && (
        <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Pearson Correlation Matrix Preview ({numStats.length} numeric columns)
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="px-3 py-2 font-medium">Variable</th>
                  {corrCols.map((c) => (
                    <th key={c} className="px-3 py-2 text-right font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {corrCols.map((rName, rIdx) => (
                  <tr key={rName}>
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{rName}</td>
                    {corrCols.map((cName, cIdx) => (
                      <td key={cName} className="px-3 py-2 text-right font-mono tabular-nums">
                        {corrMatrix[rIdx][cIdx].toFixed(2)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tableau Integration Guide */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Tableau Public / Desktop Integration Guide
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Export normalized datasets for manual import into Tableau Public or Tableau Desktop (no automatic external Tableau server connection is claimed).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  buildCsvDownload(rows, columns, true),
                  'tableau_ready_dataset.csv',
                  'text/csv;charset=utf-8;',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Tableau CSV
            </button>
            <button
              type="button"
              onClick={() => downloadTableauExcel(rows, columns)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Tableau Excel (.xlsx)
            </button>
          </div>
        </div>

        <ol className="mt-4 list-decimal space-y-2.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
          <li>
            <strong>Export Cleaned Data:</strong> Click <em>Tableau CSV</em> or <em>Tableau Excel (.xlsx)</em> above. Headers are normalized into clean Title Case and encoded with UTF-8 BOM.
          </li>
          <li>
            <strong>Connect in Tableau:</strong> Open Tableau Public or Desktop, go to <strong>Connect → To a File → Text file</strong> (CSV) or <strong>Microsoft Excel</strong> (.xlsx), and select the exported file.
          </li>
          <li>
            <strong>Verify Dimensions & Measures:</strong> On the Data Source tab, confirm categorical columns (Department, Gender, City) appear as Dimensions and numeric columns (GPA, Scores, Study Hours) appear as Measures.
          </li>
          <li>
            <strong>Build Interactive Dashboard & Filters:</strong> Create worksheets (e.g., GPA by Department, Study Hours vs GPA scatter), drag fields onto the <strong>Filters</strong> shelf → <strong>Show Filter</strong>, assemble sheets onto a Dashboard, and enable <strong>Use as Filter</strong> on key charts for interactive cross-filtering.
          </li>
        </ol>
      </div>
    </div>
  );
};
