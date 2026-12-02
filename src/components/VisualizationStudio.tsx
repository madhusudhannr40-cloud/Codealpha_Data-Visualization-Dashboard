import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Download } from 'lucide-react';
import type { DataRow, MatplotlibChartType, SavedChartSnapshot, SeabornChartType } from '../types/analytics';
import { getDatasetOverview, isNullish, triggerFileDownload } from '../utils/dataEngine';
import { ChartCanvas, svgElementToPngDataUrl } from './ChartCanvas';

interface VisualizationStudioProps {
  rows: DataRow[];
  columns: string[];
  darkMode: boolean;
  onSaveSnapshot: (snapshot: SavedChartSnapshot) => void;
}

const MATPLOTLIB_TYPES: MatplotlibChartType[] = [
  'Bar Chart',
  'Line Chart',
  'Pie Chart',
  'Histogram',
  'Scatter Plot',
  'Box Plot',
];

const SEABORN_TYPES: SeabornChartType[] = [
  'Heatmap',
  'Pair Plot',
  'Count Plot',
  'Violin Plot',
  'Distribution Plot',
  'Correlation Analysis',
];

export const VisualizationStudio: React.FC<VisualizationStudioProps> = ({
  rows,
  columns,
  darkMode,
  onSaveSnapshot,
}) => {
  const overview = useMemo(() => getDatasetOverview(rows, columns), [rows, columns]);
  const numCols = overview.numericColumns;
  const catCols = overview.categoricalColumns;

  const [library, setLibrary] = useState<'Matplotlib' | 'Seaborn'>('Matplotlib');
  const [chartType, setChartType] = useState<string>('Bar Chart');
  const [xCol, setXCol] = useState<string>(catCols[0] || columns[0] || '');
  const [yCol, setYCol] = useState<string>(numCols[0] || columns[0] || '');
  const [hueCol, setHueCol] = useState<string>('None');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [color, setColor] = useState<string>('#2563eb');
  const [palette, setPalette] = useState<string>('default');
  const [bins, setBins] = useState<number>(14);

  // Interactive Filters
  const [filterCatCol, setFilterCatCol] = useState<string>('None');
  const [filterCatVal, setFilterCatVal] = useState<string>('All');
  const [filterNumCol, setFilterNumCol] = useState<string>('None');
  const [minThreshold, setMinThreshold] = useState<string>('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!columns.includes(xCol)) setXCol(catCols[0] || columns[0] || '');
    if (yCol !== 'None' && !columns.includes(yCol)) setYCol(numCols[0] || columns[0] || '');
  }, [columns, catCols, numCols, xCol, yCol]);

  const filterCatValues = useMemo(() => {
    if (filterCatCol === 'None') return [];
    const set = new Set<string>();
    for (const r of rows) {
      if (!isNullish(r[filterCatCol])) set.add(String(r[filterCatCol]));
    }
    return Array.from(set).sort();
  }, [rows, filterCatCol]);

  const filteredRows = useMemo(() => {
    let result = rows;
    if (filterCatCol !== 'None' && filterCatVal !== 'All') {
      result = result.filter((r) => String(r[filterCatCol] ?? '') === filterCatVal);
    }
    if (filterNumCol !== 'None' && minThreshold.trim() !== '') {
      const num = Number(minThreshold);
      if (Number.isFinite(num)) {
        result = result.filter((r) => {
          const val = Number(r[filterNumCol]);
          return Number.isFinite(val) && val >= num;
        });
      }
    }
    return result;
  }, [rows, filterCatCol, filterCatVal, filterNumCol, minThreshold]);

  const handleLibraryChange = (nextLib: 'Matplotlib' | 'Seaborn') => {
    setLibrary(nextLib);
    setChartType(nextLib === 'Matplotlib' ? MATPLOTLIB_TYPES[0] : SEABORN_TYPES[0]);
  };

  const handleDownloadPng = async () => {
    if (!svgRef.current) return;
    try {
      const dataUrl = await svgElementToPngDataUrl(svgRef.current);
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      triggerFileDownload(blob, `${chartType.toLowerCase().replace(/\s+/g, '_')}.png`, 'image/png');
    } catch {
      setSaveNotice('Unable to export PNG for this view.');
    }
  };

  const handleSaveToReport = async () => {
    if (!svgRef.current) return;
    try {
      const dataUrl = await svgElementToPngDataUrl(svgRef.current);
      onSaveSnapshot({
        id: `${Date.now()}`,
        title: customTitle.trim() || `${library} ${chartType}`,
        library,
        chartType,
        dataUrl,
        createdAt: new Date().toLocaleTimeString(),
      });
      setSaveNotice(`Saved "${customTitle.trim() || chartType}" snapshot for PDF Report export.`);
    } catch {
      setSaveNotice('Could not capture chart snapshot.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(['Matplotlib', 'Seaborn'] as const).map((lib) => (
              <button
                key={lib}
                type="button"
                onClick={() => handleLibraryChange(lib)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  library === lib
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {lib} Suite
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Download PNG
            </button>
            <button
              type="button"
              onClick={handleSaveToReport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Camera className="h-3.5 w-3.5" />
              Save to PDF Report
            </button>
          </div>
        </div>

        {/* Chart Configuration Grid */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Chart Type</label>
            <select
              value={chartType}
              onChange={(e) => setChartType(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {(library === 'Matplotlib' ? MATPLOTLIB_TYPES : SEABORN_TYPES).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">X-Axis / Category</label>
            <select
              value={xCol}
              onChange={(e) => setXCol(e.target.value)}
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
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Y-Axis / Metric</label>
            <select
              value={yCol}
              onChange={(e) => setYCol(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {(chartType === 'Bar Chart' || chartType === 'Pie Chart') && <option value="None">Count (Frequency)</option>}
              {(numCols.length > 0 ? numCols : columns).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Custom Title</label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Auto-generated if blank"
              className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {library === 'Seaborn' ? 'Palette' : 'Color'}
              </label>
              {library === 'Seaborn' ? (
                <select
                  value={palette}
                  onChange={(e) => setPalette(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="default">Default</option>
                  <option value="viridis">Viridis</option>
                  <option value="coolwarm">Coolwarm</option>
                  <option value="ocean">Ocean</option>
                  <option value="categorical">Categorical</option>
                </select>
              ) : (
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-transparent dark:border-slate-700"
                  />
                  <span className="font-mono text-xs text-slate-500">{color}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Interactive Filters & Secondary Controls */}
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Hue / Group Color</label>
            <select
              value={hueCol}
              onChange={(e) => setHueCol(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="None">None</option>
              {catCols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Filter Category</label>
            <select
              value={filterCatCol}
              onChange={(e) => {
                setFilterCatCol(e.target.value);
                setFilterCatVal('All');
              }}
              className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="None">No category filter</option>
              {catCols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Category Value</label>
            <select
              value={filterCatVal}
              disabled={filterCatCol === 'None'}
              onChange={(e) => setFilterCatVal(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="All">All values</option>
              {filterCatValues.map((val) => (
                <option key={val} value={val}>
                  {val}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">Min Numeric Filter</label>
            <div className="mt-1 flex gap-1.5">
              <select
                value={filterNumCol}
                onChange={(e) => setFilterNumCol(e.target.value)}
                className="w-1/2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="None">None</option>
                {numCols.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                disabled={filterNumCol === 'None'}
                value={minThreshold}
                onChange={(e) => setMinThreshold(e.target.value)}
                placeholder="Min"
                className="w-1/2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex flex-col justify-end">
            {(chartType === 'Histogram' || chartType === 'Distribution Plot') ? (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Bins ({bins})
                </label>
                <input
                  type="range"
                  min={5}
                  max={35}
                  value={bins}
                  onChange={(e) => setBins(Number(e.target.value))}
                  className="mt-2 w-full accent-blue-600"
                />
              </div>
            ) : (
              <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Active rows: {filteredRows.length.toLocaleString()} / {rows.length.toLocaleString()}
              </p>
            )}
          </div>
        </div>

        {saveNotice && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
            {saveNotice}
          </div>
        )}
      </div>

      {/* Main Chart Viewport */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <ChartCanvas
          rows={filteredRows}
          columns={columns}
          numericColumns={numCols}
          library={library}
          chartType={chartType}
          xCol={xCol}
          yCol={yCol}
          hueCol={hueCol}
          title={customTitle}
          color={color}
          palette={palette}
          bins={bins}
          darkMode={darkMode}
          svgRef={svgRef}
        />
      </div>
    </div>
  );
};
