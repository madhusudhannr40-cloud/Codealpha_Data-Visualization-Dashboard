import React, { useMemo, useState } from 'react';
import type { AnalysisHistoryEntry, DataRow } from '../types/analytics';
import {
  generateKeyInsights,
  getCategoricalSummary,
  getColumnProfile,
  getDatasetOverview,
  getNumericalSummary,
} from '../utils/dataEngine';

interface DashboardPanelProps {
  rows: DataRow[];
  columns: string[];
  datasetName: string;
  history: AnalysisHistoryEntry[];
  onClearHistory: () => void;
}

export const DashboardPanel: React.FC<DashboardPanelProps> = ({
  rows,
  columns,
  datasetName,
  history,
  onClearHistory,
}) => {
  const [summaryTab, setSummaryTab] = useState<'numerical' | 'categorical' | 'profile'>('numerical');
  const [searchQuery, setSearchQuery] = useState('');

  const overview = useMemo(() => getDatasetOverview(rows, columns), [rows, columns]);
  const profile = useMemo(() => getColumnProfile(rows, columns), [rows, columns]);
  const numStats = useMemo(
    () => getNumericalSummary(rows, overview.numericColumns),
    [rows, overview.numericColumns],
  );
  const catStats = useMemo(
    () => getCategoricalSummary(rows, overview.categoricalColumns),
    [rows, overview.categoricalColumns],
  );
  const insights = useMemo(() => generateKeyInsights(rows, columns), [rows, columns]);

  const filteredPreview = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows.slice(0, 15);
    return rows
      .filter((r) => columns.some((c) => String(r[c] ?? '').toLowerCase().includes(q)))
      .slice(0, 20);
  }, [rows, columns, searchQuery]);

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          No Active Dataset
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Upload a CSV or Excel (.xlsx) dataset from the Upload Data view to populate dashboard metrics.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Records</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {overview.totalRows.toLocaleString()}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Columns</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {overview.totalColumns}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Missing Values</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {overview.missingValues.toLocaleString()}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Duplicate Records</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {overview.duplicateRows.toLocaleString()}
          </p>
        </div>
        <div className="col-span-2 rounded-lg border border-slate-200 bg-white p-4 lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completeness</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {overview.completenessPct}%
          </p>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Dataset Overview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {datasetName} · Showing {filteredPreview.length} of {rows.length.toLocaleString()} rows
              </p>
            </div>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter rows..."
              className="w-52 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {columns.map((col) => (
                    <th key={col} className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredPreview.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {columns.map((col) => {
                      const val = row[col];
                      const isNum = typeof val === 'number';
                      return (
                        <td
                          key={col}
                          className={`whitespace-nowrap px-3 py-2 ${
                            isNum ? 'font-mono tabular-nums text-right' : ''
                          } ${
                            val === null
                              ? 'text-amber-600 dark:text-amber-400 italic'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {val === null ? 'missing' : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Automated Insights
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Computed across numeric and categorical dimensions
          </p>
          <ul className="mt-4 space-y-3">
            {insights.map((text, idx) => (
              <li
                key={idx}
                className="border-b border-slate-100 pb-3 text-sm leading-relaxed text-slate-700 last:border-b-0 last:pb-0 dark:border-slate-800 dark:text-slate-300"
              >
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Statistical & Schema Summary
          </h2>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(['numerical', 'categorical', 'profile'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSummaryTab(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  summaryTab === tab
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab === 'numerical'
                  ? 'Numerical Summary'
                  : tab === 'categorical'
                    ? 'Categorical Summary'
                    : 'Column Profile'}
              </button>
            ))}
          </div>
        </div>

        {summaryTab === 'numerical' && (
          <div className="overflow-x-auto">
            {numStats.length === 0 ? (
              <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
                No numeric columns detected in this dataset.
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="px-3 py-2 font-medium">Column</th>
                    <th className="px-3 py-2 text-right font-medium">Count</th>
                    <th className="px-3 py-2 text-right font-medium">Mean</th>
                    <th className="px-3 py-2 text-right font-medium">Median</th>
                    <th className="px-3 py-2 text-right font-medium">Std Dev</th>
                    <th className="px-3 py-2 text-right font-medium">Min</th>
                    <th className="px-3 py-2 text-right font-medium">25%</th>
                    <th className="px-3 py-2 text-right font-medium">75%</th>
                    <th className="px-3 py-2 text-right font-medium">Max</th>
                    <th className="px-3 py-2 text-right font-medium">Missing</th>
                    <th className="px-3 py-2 text-right font-medium">Skew</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {numStats.map((s) => (
                    <tr key={s.column} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{s.column}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.count}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.mean.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.median.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.std.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.min.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.q25.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.q75.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.max.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.missing}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{s.skewness.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {summaryTab === 'categorical' && (
          <div className="overflow-x-auto">
            {catStats.length === 0 ? (
              <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
                No categorical columns detected in this dataset.
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="px-3 py-2 font-medium">Column</th>
                    <th className="px-3 py-2 text-right font-medium">Unique Categories</th>
                    <th className="px-3 py-2 font-medium">Top Category</th>
                    <th className="px-3 py-2 text-right font-medium">Top Frequency</th>
                    <th className="px-3 py-2 text-right font-medium">Missing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {catStats.map((c) => (
                    <tr key={c.column} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{c.column}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{c.uniqueCategories}</td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{c.topCategory}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{c.topFrequency}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{c.missing}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {summaryTab === 'profile' && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="px-3 py-2 font-medium">Column</th>
                  <th className="px-3 py-2 font-medium">Detected Type</th>
                  <th className="px-3 py-2 text-right font-medium">Non-Null</th>
                  <th className="px-3 py-2 text-right font-medium">Missing</th>
                  <th className="px-3 py-2 text-right font-medium">Unique</th>
                  <th className="px-3 py-2 font-medium">Sample Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {profile.map((p) => (
                  <tr key={p.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{p.name}</td>
                    <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400">{p.kind}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{p.nonNullCount}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.missingCount} ({p.missingPct}%)
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{p.uniqueCount}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{p.sampleValue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Analysis Session History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Uploaded and analyzed datasets recorded in this browser (SQLite-backed in Python app)
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Clear History
            </button>
          )}
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No history logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="px-3 py-2 font-medium">Dataset</th>
                  <th className="px-3 py-2 text-right font-medium">Rows</th>
                  <th className="px-3 py-2 text-right font-medium">Columns</th>
                  <th className="px-3 py-2 text-right font-medium">Missing</th>
                  <th className="px-3 py-2 text-right font-medium">Duplicates</th>
                  <th className="px-3 py-2 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {history.slice(0, 8).map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{item.datasetName}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{item.rowCount}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{item.columnCount}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{item.missingValues}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{item.duplicateRows}</td>
                    <td className="px-3 py-2 font-mono text-slate-500 dark:text-slate-400">{item.timestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
