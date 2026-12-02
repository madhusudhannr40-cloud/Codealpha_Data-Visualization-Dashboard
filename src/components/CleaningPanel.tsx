import React, { useEffect, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import type { CleaningLogEntry, DataRow, MissingStrategy, TargetDataType } from '../types/analytics';
import {
  applyMissingStrategy,
  buildCsvDownload,
  convertColumnDataType,
  downloadTableauExcel,
  getDatasetOverview,
  removeDuplicateRows,
  renameDatasetColumn,
  selectDatasetColumns,
  triggerFileDownload,
} from '../utils/dataEngine';

interface CleaningPanelProps {
  rows: DataRow[];
  columns: string[];
  cleaningLogs: CleaningLogEntry[];
  onApplyChange: (nextRows: DataRow[], nextCols: string[], action: string, details: string) => void;
  onRestoreOriginal: () => void;
}

export const CleaningPanel: React.FC<CleaningPanelProps> = ({
  rows,
  columns,
  cleaningLogs,
  onApplyChange,
  onRestoreOriginal,
}) => {
  const [dupSubset, setDupSubset] = useState<string[]>([]);
  const [missingStrategy, setMissingStrategy] = useState<MissingStrategy>('fill_median');
  const [missingCols, setMissingCols] = useState<string[]>([]);
  const [customVal, setCustomVal] = useState('0');
  const [renameTarget, setRenameTarget] = useState(columns[0] || '');
  const [newColName, setNewColName] = useState(columns[0] || '');
  const [selectedCols, setSelectedCols] = useState<string[]>(columns);
  const [dtypeCol, setDtypeCol] = useState(columns[0] || '');
  const [targetType, setTargetType] = useState<TargetDataType>('float');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setSelectedCols(columns);
    if (!columns.includes(renameTarget)) {
      setRenameTarget(columns[0] || '');
      setNewColName(columns[0] || '');
    }
    if (!columns.includes(dtypeCol)) {
      setDtypeCol(columns[0] || '');
    }
  }, [columns, renameTarget, dtypeCol]);

  const overview = getDatasetOverview(rows, columns);

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-slate-500 dark:text-slate-400">Rows: </span>
            <span className="font-mono font-semibold tabular-nums">{overview.totalRows.toLocaleString()}</span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Columns: </span>
            <span className="font-mono font-semibold tabular-nums">{overview.totalColumns}</span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Missing Cells: </span>
            <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {overview.missingValues}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Duplicate Rows: </span>
            <span className="font-mono font-semibold tabular-nums">{overview.duplicateRows}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onRestoreOriginal();
            setFeedback('Restored dataset to original uploaded state.');
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restore Original
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Remove Duplicates */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            1. Remove Duplicate Rows
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Leave columns unchecked to check exact full-row duplicates, or pick key columns (e.g. name + department).
          </p>
          <div className="mt-3 flex max-h-28 flex-wrap gap-2 overflow-y-auto py-1">
            {columns.map((c) => (
              <label key={c} className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={dupSubset.includes(c)}
                  onChange={() => toggleItem(dupSubset, c, setDupSubset)}
                  className="rounded border-slate-300 text-blue-600"
                />
                {c}
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              const res = removeDuplicateRows(rows, columns, dupSubset);
              const msg = `Removed ${res.removed} duplicate row(s).`;
              onApplyChange(res.rows, columns, 'Remove Duplicates', msg);
              setFeedback(msg);
            }}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            Remove Duplicates
          </button>
        </div>

        {/* Handle Missing Values */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            2. Handle Missing Values
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Strategy</label>
              <select
                value={missingStrategy}
                onChange={(e) => setMissingStrategy(e.target.value as MissingStrategy)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="fill_median">Fill numeric with Median</option>
                <option value="fill_mean">Fill numeric with Mean</option>
                <option value="fill_mode">Fill with Mode (most frequent)</option>
                <option value="fill_custom">Fill with custom value</option>
                <option value="drop_rows">Drop rows with missing values</option>
                <option value="drop_columns">Drop columns with missing values</option>
              </select>
            </div>
            {missingStrategy === 'fill_custom' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Custom Value</label>
                <input
                  type="text"
                  value={customVal}
                  onChange={(e) => setCustomVal(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}
          </div>
          <div className="mt-3 flex max-h-24 flex-wrap gap-2 overflow-y-auto">
            {columns.map((c) => (
              <label key={c} className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={missingCols.includes(c)}
                  onChange={() => toggleItem(missingCols, c, setMissingCols)}
                  className="rounded border-slate-300 text-blue-600"
                />
                {c}
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              const res = applyMissingStrategy(rows, columns, missingStrategy, missingCols, customVal);
              onApplyChange(res.rows, res.columns, `Missing (${missingStrategy})`, res.message);
              setFeedback(res.message);
            }}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            Apply Strategy
          </button>
        </div>

        {/* Rename Columns */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            3. Rename Columns
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Column</label>
              <select
                value={renameTarget}
                onChange={(e) => {
                  setRenameTarget(e.target.value);
                  setNewColName(e.target.value);
                }}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">New Name</label>
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const res = renameDatasetColumn(rows, columns, renameTarget, newColName);
              if (res.ok) {
                onApplyChange(res.rows, res.columns, 'Rename Column', res.message);
              }
              setFeedback(res.message);
            }}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            Rename Column
          </button>
        </div>

        {/* Convert Data Types */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            4. Convert Data Types
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Column</label>
              <select
                value={dtypeCol}
                onChange={(e) => setDtypeCol(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Target Type</label>
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as TargetDataType)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="int">Integer</option>
                <option value="float">Float (Decimal)</option>
                <option value="string">String (Text)</option>
                <option value="datetime">Datetime (YYYY-MM-DD)</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const res = convertColumnDataType(rows, dtypeCol, targetType);
              onApplyChange(res.rows, columns, 'Convert Data Type', res.message);
              setFeedback(res.message);
            }}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            Convert Type
          </button>
        </div>
      </div>

      {/* Select Columns */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          5. Select Specific Columns
        </h3>
        <div className="mt-3 flex flex-wrap gap-3">
          {columns.map((c) => (
            <label key={c} className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={selectedCols.includes(c)}
                onChange={() => toggleItem(selectedCols, c, setSelectedCols)}
                className="rounded border-slate-300 text-blue-600"
              />
              {c}
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            const res = selectDatasetColumns(rows, columns, selectedCols);
            onApplyChange(res.rows, res.columns, 'Select Columns', res.message);
            setFeedback(res.message);
          }}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          Keep Selected Columns
        </button>
      </div>

      {/* Export Cleaned & Tableau Ready */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Download Cleaned & Tableau-Compatible Datasets
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Tableau exports normalize column headers with clean title spacing and UTF-8 BOM encoding.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              triggerFileDownload(buildCsvDownload(rows, columns, false), 'cleaned_dataset.csv', 'text/csv;charset=utf-8;')
            }
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download Cleaned CSV
          </button>
          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                buildCsvDownload(rows, columns, true),
                'tableau_ready_dataset.csv',
                'text/csv;charset=utf-8;',
              )
            }
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Download Tableau-Compatible CSV
          </button>
          <button
            type="button"
            onClick={() => downloadTableauExcel(rows, columns)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Download Tableau-Compatible Excel (.xlsx)
          </button>
        </div>
      </div>

      {cleaningLogs.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Cleaning Audit Log
          </h3>
          <ul className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
            {cleaningLogs.slice(0, 8).map((log) => (
              <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {log.action}: <span className="font-normal text-slate-600 dark:text-slate-400">{log.details}</span>
                </span>
                <span className="font-mono text-slate-500 tabular-nums">
                  {log.rowsBefore} → {log.rowsAfter} rows · {log.timestamp}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
