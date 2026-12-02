/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Code2,
  Download,
  FileText,
  LayoutDashboard,
  Menu,
  Moon,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { CleaningPanel } from './components/CleaningPanel';
import { DashboardPanel } from './components/DashboardPanel';
import { PythonProjectPanel } from './components/PythonProjectPanel';
import { ReportsAndTableauPanel } from './components/ReportsAndTableauPanel';
import { UploadPanel } from './components/UploadPanel';
import { VisualizationStudio } from './components/VisualizationStudio';
import { SAMPLE_STUDENTS_CSV } from './data/sampleStudents';
import type {
  ActiveSection,
  AnalysisHistoryEntry,
  CleaningLogEntry,
  DataRow,
  SavedChartSnapshot,
} from './types/analytics';
import {
  buildCsvDownload,
  getDatasetOverview,
  parseCsvString,
  triggerFileDownload,
} from './utils/dataEngine';

const HISTORY_STORAGE_KEY = 'analytics_studio_history_v1';

const NAV_ITEMS: { id: ActiveSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'upload', label: 'Upload Data', icon: Upload },
  { id: 'cleaning', label: 'Data Cleaning', icon: Sparkles },
  { id: 'visualizations', label: 'Visualizations', icon: BarChart3 },
  { id: 'reports', label: 'Reports & Tableau', icon: FileText },
  { id: 'python', label: 'Python Project', icon: Code2 },
];

export default function App() {
  const initialSample = useMemo(() => parseCsvString(SAMPLE_STUDENTS_CSV), []);

  const [activeSection, setActiveSection] = useState<ActiveSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(false);

  const [rows, setRows] = useState<DataRow[]>(initialSample.rows);
  const [columns, setColumns] = useState<string[]>(initialSample.columns);
  const [rawRows, setRawRows] = useState<DataRow[]>(initialSample.rows);
  const [rawColumns, setRawColumns] = useState<string[]>(initialSample.columns);
  const [datasetName, setDatasetName] = useState<string>('students.csv (Sample)');

  const [cleaningLogs, setCleaningLogs] = useState<CleaningLogEntry[]>([]);
  const [savedCharts, setSavedCharts] = useState<SavedChartSnapshot[]>([]);
  const [history, setHistory] = useState<AnalysisHistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as AnalysisHistoryEntry[];
    } catch {
      // Ignore storage errors
    }
    const ov = getDatasetOverview(initialSample.rows, initialSample.columns);
    return [
      {
        id: 'init-sample',
        datasetName: 'students.csv (Sample)',
        rowCount: ov.totalRows,
        columnCount: ov.totalColumns,
        missingValues: ov.missingValues,
        duplicateRows: ov.duplicateRows,
        timestamp: new Date().toLocaleString(),
      },
    ];
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const recordAnalysisHistory = (nextRows: DataRow[], nextCols: string[], name: string) => {
    const ov = getDatasetOverview(nextRows, nextCols);
    setHistory((prev) => [
      {
        id: `${Date.now()}`,
        datasetName: name,
        rowCount: ov.totalRows,
        columnCount: ov.totalColumns,
        missingValues: ov.missingValues,
        duplicateRows: ov.duplicateRows,
        timestamp: new Date().toLocaleString(),
      },
      ...prev.slice(0, 24),
    ]);
  };

  const handleDatasetLoaded = (nextRows: DataRow[], nextCols: string[], name: string) => {
    setRows(nextRows);
    setColumns(nextCols);
    setRawRows(nextRows);
    setRawColumns(nextCols);
    setDatasetName(name);
    setSavedCharts([]);
    setCleaningLogs([]);
    recordAnalysisHistory(nextRows, nextCols, name);
  };

  const handleResetSample = () => {
    const sample = parseCsvString(SAMPLE_STUDENTS_CSV);
    handleDatasetLoaded(sample.rows, sample.columns, 'students.csv (Sample)');
  };

  const handleApplyCleaning = (
    nextRows: DataRow[],
    nextCols: string[],
    action: string,
    details: string,
  ) => {
    setCleaningLogs((prev) => [
      {
        id: `${Date.now()}`,
        action,
        details,
        rowsBefore: rows.length,
        rowsAfter: nextRows.length,
        timestamp: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
    setRows(nextRows);
    setColumns(nextCols);
  };

  const handleRestoreOriginal = () => {
    setRows(rawRows);
    setColumns(rawColumns);
    setCleaningLogs((prev) => [
      {
        id: `${Date.now()}`,
        action: 'Restore Original',
        details: 'Reverted dataset to initial upload state',
        rowsBefore: rows.length,
        rowsAfter: rawRows.length,
        timestamp: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
  };

  const activeTitle = NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'Dashboard';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="flex h-14 items-center border-b border-slate-200 px-5 dark:border-slate-800">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-slate-100">
            Analytics Studio
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs dark:border-slate-800">
          <p className="font-medium text-slate-700 truncate dark:text-slate-300" title={datasetName}>
            {datasetName}
          </p>
          <p className="mt-1 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {rows.length.toLocaleString()} rows · {columns.length} cols
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-64 flex-col bg-white p-4 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-display text-base font-bold">Analytics Studio</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                      active
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-8 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 dark:text-slate-500">Workspace</span>
              <span className="text-slate-300 dark:text-slate-600">/</span>
              <span className="font-display font-semibold text-slate-900 dark:text-slate-100">{activeTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label="Toggle light or dark theme"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  buildCsvDownload(rows, columns, false),
                  'cleaned_dataset.csv',
                  'text/csv;charset=utf-8;',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 lg:p-8">
          {activeSection === 'dashboard' && (
            <DashboardPanel
              rows={rows}
              columns={columns}
              datasetName={datasetName}
              history={history}
              onClearHistory={() => setHistory([])}
            />
          )}
          {activeSection === 'upload' && (
            <UploadPanel
              rows={rows}
              columns={columns}
              datasetName={datasetName}
              onDatasetLoaded={handleDatasetLoaded}
              onResetSample={handleResetSample}
            />
          )}
          {activeSection === 'cleaning' && (
            <CleaningPanel
              rows={rows}
              columns={columns}
              cleaningLogs={cleaningLogs}
              onApplyChange={handleApplyCleaning}
              onRestoreOriginal={handleRestoreOriginal}
            />
          )}
          {activeSection === 'visualizations' && (
            <VisualizationStudio
              rows={rows}
              columns={columns}
              darkMode={darkMode}
              onSaveSnapshot={(snap) => setSavedCharts((prev) => [...prev, snap])}
            />
          )}
          {activeSection === 'reports' && (
            <ReportsAndTableauPanel
              rows={rows}
              columns={columns}
              datasetName={datasetName}
              savedCharts={savedCharts}
              onClearSavedCharts={() => setSavedCharts([])}
            />
          )}
          {activeSection === 'python' && <PythonProjectPanel />}
        </main>
      </div>
    </div>
  );
}
