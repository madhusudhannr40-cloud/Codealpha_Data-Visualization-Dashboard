import React, { useRef, useState } from 'react';
import { FileSpreadsheet, RotateCcw, Upload } from 'lucide-react';
import type * as XLSX from 'xlsx';
import type { DataRow } from '../types/analytics';
import {
  getColumnProfile,
  inspectExcelSheets,
  parseCsvString,
  parseExcelSheet,
} from '../utils/dataEngine';

interface UploadPanelProps {
  rows: DataRow[];
  columns: string[];
  datasetName: string;
  onDatasetLoaded: (rows: DataRow[], columns: string[], name: string) => void;
  onResetSample: () => void;
}

export const UploadPanel: React.FC<UploadPanelProps> = ({
  rows,
  columns,
  datasetName,
  onDatasetLoaded,
  onResetSample,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [pendingExcel, setPendingExcel] = useState<{
    fileName: string;
    sheets: string[];
    workbook: XLSX.WorkBook;
  } | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setPendingExcel(null);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
      setErrorMsg(`Unsupported file format for "${file.name}". Please upload a .csv or .xlsx file.`);
      return;
    }

    if (file.size === 0) {
      setErrorMsg(`The file "${file.name}" is empty (0 bytes).`);
      return;
    }

    if (lower.endsWith('.csv')) {
      try {
        const text = await file.text();
        const parsed = parseCsvString(text);
        if (parsed.error) {
          setErrorMsg(parsed.error);
          return;
        }
        onDatasetLoaded(parsed.rows, parsed.columns, file.name);
        setStatusMsg(
          `Loaded "${file.name}" (${parsed.rows.length.toLocaleString()} rows × ${parsed.columns.length} columns).`,
        );
      } catch (err) {
        setErrorMsg(`Failed to read CSV file: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
      return;
    }

    const inspected = await inspectExcelSheets(file);
    if (inspected.error) {
      setErrorMsg(inspected.error);
      return;
    }
    if (inspected.sheets.length === 1) {
      const sheetRes = parseExcelSheet(inspected.workbook, inspected.sheets[0]);
      if (sheetRes.error) {
        setErrorMsg(sheetRes.error);
        return;
      }
      onDatasetLoaded(sheetRes.rows, sheetRes.columns, file.name);
      setStatusMsg(
        `Loaded "${file.name}" (${sheetRes.rows.length.toLocaleString()} rows × ${sheetRes.columns.length} columns).`,
      );
    } else {
      setPendingExcel({ fileName: file.name, sheets: inspected.sheets, workbook: inspected.workbook });
      setSelectedSheet(inspected.sheets[0]);
    }
  };

  const handleLoadExcelSheet = () => {
    if (!pendingExcel || !selectedSheet) return;
    const sheetRes = parseExcelSheet(pendingExcel.workbook, selectedSheet);
    if (sheetRes.error) {
      setErrorMsg(sheetRes.error);
      return;
    }
    onDatasetLoaded(sheetRes.rows, sheetRes.columns, `${pendingExcel.fileName} (${selectedSheet})`);
    setStatusMsg(
      `Loaded sheet "${selectedSheet}" from "${pendingExcel.fileName}" (${sheetRes.rows.length.toLocaleString()} rows).`,
    );
    setPendingExcel(null);
  };

  const profile = getColumnProfile(rows, columns);

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Upload Dataset (CSV or Excel)
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Files are validated automatically for empty sheets, malformed rows, and column types.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              onResetSample();
              setStatusMsg('Restored built-in sample dataset (students.csv).');
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Load Sample Dataset (students.csv)
          </button>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileSelected(e.dataTransfer.files?.[0]);
          }}
          className="mt-5 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-800/30"
        >
          <Upload className="h-7 w-7 text-blue-600 dark:text-blue-400" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            Drop a .csv or .xlsx file here, or browse from disk
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Supports UTF-8/Latin-1 CSV and multi-sheet Excel workbooks
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            Choose File
          </button>
        </div>

        {pendingExcel && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Select worksheet in {pendingExcel.fileName}:
            </span>
            <select
              value={selectedSheet}
              onChange={(e) => setSelectedSheet(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900"
            >
              {pendingExcel.sheets.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleLoadExcelSheet}
              className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              Import Sheet
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {statusMsg && !errorMsg && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
            {statusMsg}
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Schema & Missing Value Diagnostics
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active dataset: {datasetName} · {rows.length.toLocaleString()} rows × {columns.length} columns
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-3 py-2 font-medium">Column</th>
                <th className="px-3 py-2 font-medium">Inferred Type</th>
                <th className="px-3 py-2 text-right font-medium">Non-Null</th>
                <th className="px-3 py-2 text-right font-medium">Missing</th>
                <th className="px-3 py-2 text-right font-medium">Unique</th>
                <th className="px-3 py-2 font-medium">Sample</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {profile.map((col) => (
                <tr key={col.name}>
                  <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{col.name}</td>
                  <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400">{col.kind}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{col.nonNullCount}</td>
                  <td
                    className={`px-3 py-2 text-right font-mono tabular-nums ${
                      col.missingCount > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : ''
                    }`}
                  >
                    {col.missingCount} ({col.missingPct}%)
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{col.uniqueCount}</td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{col.sampleValue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
