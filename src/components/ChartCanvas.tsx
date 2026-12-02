import React, { useMemo, useState } from 'react';
import type { DataRow } from '../types/analytics';
import { computePearsonCorrelation, getNumericValues, isNullish } from '../utils/dataEngine';

export interface ChartCanvasProps {
  rows: DataRow[];
  columns: string[];
  numericColumns: string[];
  library: 'Matplotlib' | 'Seaborn';
  chartType: string;
  xCol: string;
  yCol: string;
  hueCol: string;
  title: string;
  color: string;
  palette: string;
  bins: number;
  darkMode: boolean;
  svgRef: React.RefObject<SVGSVGElement | null>;
}

const PALETTES: Record<string, string[]> = {
  default: ['#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'],
  viridis: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725', '#2c728e', '#7ad151', '#472d7b'],
  coolwarm: ['#3b4cc0', '#6788ee', '#9abbff', '#c9d7f0', '#edd1c2', '#f7a889', '#e26952', '#b40426'],
  ocean: ['#0f172a', '#1e3a8a', '#1d4ed8', '#0284c7', '#0ea5e9', '#38bdf8', '#2dd4bf', '#14b8a6'],
  categorical: ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#4f46e5'],
};

function interpolateHeatColor(val: number, palette: string): string {
  const clamped = Math.max(-1, Math.min(1, val));
  if (palette === 'viridis') {
    const t = (clamped + 1) / 2;
    const r = Math.round(68 + t * (253 - 68));
    const g = Math.round(1 + t * (231 - 1));
    const b = Math.round(84 + (1 - Math.abs(t - 0.5) * 2) * 90);
    return `rgb(${r},${g},${b})`;
  }
  if (clamped >= 0) {
    const r = Math.round(241 - clamped * (241 - 185));
    const g = Math.round(245 - clamped * (245 - 28));
    const b = Math.round(249 - clamped * (249 - 28));
    return `rgb(${r},${g},${b})`;
  }
  const t = Math.abs(clamped);
  const r = Math.round(241 - t * (241 - 37));
  const g = Math.round(245 - t * (245 - 99));
  const b = Math.round(249 - t * (249 - 235));
  return `rgb(${r},${g},${b})`;
}

function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function kdeEstimate(values: number[], points: number[]): number[] {
  const n = values.length;
  if (n < 2) return points.map(() => 0);
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const std = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1)) || 1;
  const bandwidth = 1.06 * std * Math.pow(n, -0.2);
  return points.map((x) => {
    let sum = 0;
    for (const v of values) {
      const z = (x - v) / bandwidth;
      sum += Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
    }
    return sum / (n * bandwidth);
  });
}

export async function svgElementToPngDataUrl(svgEl: SVGSVGElement): Promise<string> {
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgEl);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const width = svgEl.viewBox.baseVal.width || 880;
      const height = svgEl.viewBox.baseVal.height || 460;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize SVG chart'));
    };
    img.src = url;
  });
}

export const ChartCanvas: React.FC<ChartCanvasProps> = ({
  rows,
  columns,
  numericColumns,
  library,
  chartType,
  xCol,
  yCol,
  hueCol,
  title,
  color,
  palette,
  bins,
  darkMode,
  svgRef,
}) => {
  const [tooltip, setTooltip] = useState<{ x: number; y: number; text: string } | null>(null);

  const width = 880;
  const height = 460;
  const margin = { top: 52, right: 32, bottom: 72, left: 72 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const bg = darkMode ? '#0f172a' : '#ffffff';
  const panelBg = darkMode ? '#1e293b' : '#f8fafc';
  const textCol = darkMode ? '#f1f5f9' : '#0f172a';
  const mutedCol = darkMode ? '#94a3b8' : '#475569';
  const gridCol = darkMode ? '#334155' : '#e2e8f0';
  const palColors = PALETTES[palette] || PALETTES.default;

  const validationError = useMemo(() => {
    if (rows.length === 0) return 'Filtered dataset is empty (0 rows). Adjust your filters.';
    if (chartType === 'Heatmap' || chartType === 'Correlation Analysis' || chartType === 'Pair Plot') {
      if (numericColumns.length < 2) {
        return `At least 2 numeric columns are required for ${chartType}.`;
      }
      return null;
    }
    if (chartType === 'Histogram' || chartType === 'Distribution Plot') {
      const target = numericColumns.includes(xCol) ? xCol : yCol;
      if (!numericColumns.includes(target)) {
        return `${chartType} requires a numeric column.`;
      }
      if (getNumericValues(rows, target).length < 2) {
        return `At least 2 non-null numeric values are required for ${chartType}.`;
      }
      return null;
    }
    if (chartType === 'Scatter Plot') {
      if (!numericColumns.includes(xCol) || !numericColumns.includes(yCol)) {
        return 'Scatter Plot requires both X-axis and Y-axis to be numeric columns.';
      }
      return null;
    }
    if (chartType === 'Line Chart' || chartType === 'Box Plot' || chartType === 'Violin Plot') {
      if (!numericColumns.includes(yCol)) {
        return `${chartType} requires a numeric Y-axis column.`;
      }
      return null;
    }
    if (!columns.includes(xCol)) {
      return 'Select a valid X-axis column.';
    }
    return null;
  }, [rows, columns, numericColumns, chartType, xCol, yCol]);

  if (validationError) {
    return (
      <div className="flex h-[420px] items-center justify-center rounded-lg border border-amber-200 bg-amber-50/60 p-6 text-center dark:border-amber-900/50 dark:bg-amber-950/20">
        <div>
          <p className="font-display text-sm font-semibold text-amber-800 dark:text-amber-300">
            Insufficient or Incompatible Data
          </p>
          <p className="mt-1 text-sm text-amber-700 dark:text-amber-400">{validationError}</p>
        </div>
      </div>
    );
  }

  const resolvedTitle =
    title.trim() ||
    (chartType === 'Heatmap' || chartType === 'Correlation Analysis'
      ? `${chartType} Matrix`
      : chartType === 'Pair Plot'
        ? 'Pair Plot (Numeric Feature Matrix)'
        : chartType === 'Histogram' || chartType === 'Distribution Plot'
          ? `${chartType} of ${numericColumns.includes(xCol) ? xCol : yCol}`
          : yCol && yCol !== 'None' && chartType !== 'Count Plot'
            ? `${yCol} vs ${xCol} (${chartType})`
            : `${chartType} of ${xCol}`);

  const renderChartBody = () => {
    // 1. Bar Chart & Count Plot
    if (chartType === 'Bar Chart' || chartType === 'Count Plot') {
      const useMean = chartType === 'Bar Chart' && yCol !== 'None' && numericColumns.includes(yCol);
      const groups = new Map<string, number[]>();
      for (const r of rows) {
        if (isNullish(r[xCol])) continue;
        const key = String(r[xCol]);
        if (useMean) {
          const val = r[yCol];
          if (isNullish(val)) continue;
          const num = Number(val);
          if (!Number.isFinite(num)) continue;
          groups.set(key, [...(groups.get(key) || []), num]);
        } else {
          groups.set(key, [...(groups.get(key) || []), 1]);
        }
      }
      const items = Array.from(groups.entries())
        .map(([label, vals]) => ({
          label,
          value: useMean ? vals.reduce((a, b) => a + b, 0) / vals.length : vals.length,
        }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 14);

      if (items.length === 0) return null;
      const maxVal = Math.max(...items.map((d) => d.value), 1) * 1.12;
      const barStep = plotW / items.length;
      const barW = Math.min(48, barStep * 0.65);

      return (
        <g transform={`translate(${margin.left},${margin.top})`}>
          <rect width={plotW} height={plotH} fill={panelBg} rx={4} />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={0} y1={y} x2={plotW} y2={y} stroke={gridCol} strokeDasharray="3 3" />
                <text x={-10} y={y + 4} textAnchor="end" fontSize={11} fill={mutedCol}>
                  {(maxVal * t).toFixed(useMean ? 1 : 0)}
                </text>
              </g>
            );
          })}
          {items.map((item, idx) => {
            const h = (item.value / maxVal) * plotH;
            const x = idx * barStep + (barStep - barW) / 2;
            const y = plotH - h;
            const barFill = library === 'Seaborn' ? palColors[idx % palColors.length] : color;
            return (
              <g key={item.label}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={Math.max(h, 1)}
                  fill={barFill}
                  rx={3}
                  opacity={0.9}
                  onMouseEnter={() =>
                    setTooltip({
                      x: margin.left + x + barW / 2,
                      y: margin.top + y,
                      text: `${item.label}: ${item.value.toFixed(useMean ? 2 : 0)}`,
                    })
                  }
                  onMouseLeave={() => setTooltip(null)}
                />
                <text
                  x={x + barW / 2}
                  y={plotH + 16}
                  textAnchor="end"
                  fontSize={10.5}
                  fill={mutedCol}
                  transform={`rotate(-25, ${x + barW / 2}, ${plotH + 16})`}
                >
                  {item.label.length > 14 ? `${item.label.slice(0, 12)}…` : item.label}
                </text>
              </g>
            );
          })}
          <text x={plotW / 2} y={plotH + 56} textAnchor="middle" fontSize={12} fontWeight={600} fill={textCol}>
            {xCol}
          </text>
          <text
            x={-plotH / 2}
            y={-50}
            textAnchor="middle"
            fontSize={12}
            fontWeight={600}
            fill={textCol}
            transform="rotate(-90)"
          >
            {useMean ? `Mean ${yCol}` : 'Record Count'}
          </text>
        </g>
      );
    }

    // 2. Line Chart
    if (chartType === 'Line Chart') {
      const xIsNum = numericColumns.includes(xCol);
      let points: { label: string; xVal: number; yVal: number }[] = [];
      if (xIsNum) {
        points = rows
          .filter((r) => !isNullish(r[xCol]) && !isNullish(r[yCol]))
          .map((r) => ({ label: String(r[xCol]), xVal: Number(r[xCol]), yVal: Number(r[yCol]) }))
          .filter((p) => Number.isFinite(p.xVal) && Number.isFinite(p.yVal))
          .sort((a, b) => a.xVal - b.xVal);
      } else {
        const grouped = new Map<string, number[]>();
        for (const r of rows) {
          if (isNullish(r[xCol]) || isNullish(r[yCol])) continue;
          const k = String(r[xCol]);
          const ny = Number(r[yCol]);
          if (Number.isFinite(ny)) grouped.set(k, [...(grouped.get(k) || []), ny]);
        }
        points = Array.from(grouped.entries()).map(([k, vals], idx) => ({
          label: k,
          xVal: idx,
          yVal: vals.reduce((a, b) => a + b, 0) / vals.length,
        }));
      }
      if (points.length < 2) return null;

      const minX = Math.min(...points.map((p) => p.xVal));
      const maxX = Math.max(...points.map((p) => p.xVal)) || minX + 1;
      const minY = Math.min(...points.map((p) => p.yVal));
      const maxY = Math.max(...points.map((p) => p.yVal));
      const padY = (maxY - minY || 1) * 0.1;
      const yLo = minY - padY;
      const yHi = maxY + padY;

      const toX = (v: number) => ((v - minX) / (maxX - minX || 1)) * plotW;
      const toY = (v: number) => plotH - ((v - yLo) / (yHi - yLo || 1)) * plotH;
      const pathD = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.xVal)} ${toY(p.yVal)}`).join(' ');

      return (
        <g transform={`translate(${margin.left},${margin.top})`}>
          <rect width={plotW} height={plotH} fill={panelBg} rx={4} />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = plotH * (1 - t);
            const val = yLo + (yHi - yLo) * t;
            return (
              <g key={t}>
                <line x1={0} y1={y} x2={plotW} y2={y} stroke={gridCol} strokeDasharray="3 3" />
                <text x={-10} y={y + 4} textAnchor="end" fontSize={11} fill={mutedCol}>
                  {val.toFixed(1)}
                </text>
              </g>
            );
          })}
          <path d={pathD} fill="none" stroke={color} strokeWidth={2.5} />
          {points.map((p, i) => (
            <circle
              key={i}
              cx={toX(p.xVal)}
              cy={toY(p.yVal)}
              r={4}
              fill={color}
              stroke={bg}
              strokeWidth={1.5}
              onMouseEnter={() =>
                setTooltip({
                  x: margin.left + toX(p.xVal),
                  y: margin.top + toY(p.yVal),
                  text: `${p.label}: ${p.yVal.toFixed(2)}`,
                })
              }
              onMouseLeave={() => setTooltip(null)}
            />
          ))}
          <text x={plotW / 2} y={plotH + 46} textAnchor="middle" fontSize={12} fontWeight={600} fill={textCol}>
            {xCol}
          </text>
          <text
            x={-plotH / 2}
            y={-50}
            textAnchor="middle"
            fontSize={12}
            fontWeight={600}
            fill={textCol}
            transform="rotate(-90)"
          >
            {yCol}
          </text>
        </g>
      );
    }

    // 3. Pie Chart
    if (chartType === 'Pie Chart') {
      const useSum = yCol !== 'None' && numericColumns.includes(yCol);
      const totals = new Map<string, number>();
      for (const r of rows) {
        if (isNullish(r[xCol])) continue;
        const k = String(r[xCol]);
        const add = useSum ? Number(r[yCol]) : 1;
        if (Number.isFinite(add) && add > 0) {
          totals.set(k, (totals.get(k) || 0) + add);
        }
      }
      const slices = Array.from(totals.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);
      const sumAll = slices.reduce((acc, s) => acc + s[1], 0) || 1;
      const cx = width * 0.4;
      const cy = height * 0.54;
      const radius = 148;
      let startAngle = -Math.PI / 2;

      return (
        <g>
          {slices.map(([label, val], idx) => {
            const angle = (val / sumAll) * Math.PI * 2;
            const endAngle = startAngle + angle;
            const x1 = cx + radius * Math.cos(startAngle);
            const y1 = cy + radius * Math.sin(startAngle);
            const x2 = cx + radius * Math.cos(endAngle);
            const y2 = cy + radius * Math.sin(endAngle);
            const largeArc = angle > Math.PI ? 1 : 0;
            const d = `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
            const mid = startAngle + angle / 2;
            const lx = cx + radius * 0.62 * Math.cos(mid);
            const ly = cy + radius * 0.62 * Math.sin(mid);
            startAngle = endAngle;
            const pct = ((val / sumAll) * 100).toFixed(1);
            return (
              <g key={label}>
                <path
                  d={d}
                  fill={palColors[idx % palColors.length]}
                  stroke={bg}
                  strokeWidth={2}
                  onMouseEnter={() =>
                    setTooltip({ x: lx, y: ly, text: `${label}: ${val.toFixed(useSum ? 1 : 0)} (${pct}%)` })
                  }
                  onMouseLeave={() => setTooltip(null)}
                />
                {angle > 0.25 && (
                  <text x={lx} y={ly} textAnchor="middle" fontSize={11} fontWeight={700} fill="#ffffff">
                    {pct}%
                  </text>
                )}
              </g>
            );
          })}
          {slices.map(([label, val], idx) => {
            const ly = 96 + idx * 28;
            return (
              <g key={label} transform={`translate(${width * 0.66}, ${ly})`}>
                <rect width={14} height={14} rx={3} fill={palColors[idx % palColors.length]} />
                <text x={22} y={11} fontSize={12} fill={textCol}>
                  {label} ({((val / sumAll) * 100).toFixed(1)}%)
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    // 4. Histogram & Seaborn Distribution Plot (with KDE curve)
    if (chartType === 'Histogram' || chartType === 'Distribution Plot') {
      const target = numericColumns.includes(xCol) ? xCol : yCol;
      const values = getNumericValues(rows, target);
      const minV = Math.min(...values);
      const maxV = Math.max(...values);
      const binCount = Math.max(5, Math.min(bins, 40));
      const span = maxV - minV || 1;
      const binSize = span / binCount;
      const counts = Array(binCount).fill(0);
      for (const v of values) {
        const idx = Math.min(binCount - 1, Math.floor((v - minV) / binSize));
        counts[idx] += 1;
      }
      const maxCount = Math.max(...counts, 1);

      const kdePoints = Array.from({ length: 60 }, (_, i) => minV + (i / 59) * span);
      const kdeDensities = kdeEstimate(values, kdePoints);
      const scaleFactor = values.length * binSize;
      const kdeScaled = kdeDensities.map((d) => d * scaleFactor);
      const yMax = Math.max(maxCount, ...kdeScaled, 1) * 1.12;
      const kdePath = kdePoints
        .map((pt, i) => {
          const px = ((pt - minV) / span) * plotW;
          const py = plotH - (kdeScaled[i] / yMax) * plotH;
          return `${i === 0 ? 'M' : 'L'} ${px} ${py}`;
        })
        .join(' ');

      const barW = plotW / binCount;

      return (
        <g transform={`translate(${margin.left},${margin.top})`}>
          <rect width={plotW} height={plotH} fill={panelBg} rx={4} />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={0} y1={y} x2={plotW} y2={y} stroke={gridCol} strokeDasharray="3 3" />
                <text x={-10} y={y + 4} textAnchor="end" fontSize={11} fill={mutedCol}>
                  {(yMax * t).toFixed(0)}
                </text>
              </g>
            );
          })}
          {counts.map((c, idx) => {
            const h = (c / yMax) * plotH;
            const x = idx * barW;
            const lo = (minV + idx * binSize).toFixed(2);
            const hi = (minV + (idx + 1) * binSize).toFixed(2);
            return (
              <rect
                key={idx}
                x={x + 1}
                y={plotH - h}
                width={Math.max(barW - 2, 1)}
                height={Math.max(h, 0)}
                fill={color}
                opacity={0.78}
                onMouseEnter={() =>
                  setTooltip({ x: margin.left + x + barW / 2, y: margin.top + plotH - h, text: `[${lo}, ${hi}]: ${c}` })
                }
                onMouseLeave={() => setTooltip(null)}
              />
            );
          })}
          {chartType === 'Distribution Plot' && (
            <path d={kdePath} fill="none" stroke="#f59e0b" strokeWidth={2.5} />
          )}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <text key={t} x={plotW * t} y={plotH + 18} textAnchor="middle" fontSize={11} fill={mutedCol}>
              {(minV + span * t).toFixed(1)}
            </text>
          ))}
          <text x={plotW / 2} y={plotH + 46} textAnchor="middle" fontSize={12} fontWeight={600} fill={textCol}>
            {target}
          </text>
          <text
            x={-plotH / 2}
            y={-50}
            textAnchor="middle"
            fontSize={12}
            fontWeight={600}
            fill={textCol}
            transform="rotate(-90)"
          >
            Frequency
          </text>
        </g>
      );
    }

    // 5. Scatter Plot
    if (chartType === 'Scatter Plot') {
      const pts = rows
        .filter((r) => !isNullish(r[xCol]) && !isNullish(r[yCol]))
        .map((r) => ({
          x: Number(r[xCol]),
          y: Number(r[yCol]),
          hue: hueCol !== 'None' && !isNullish(r[hueCol]) ? String(r[hueCol]) : 'All',
        }))
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
      if (pts.length < 2) return null;

      const hues = Array.from(new Set(pts.map((p) => p.hue)));
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x)) || minX + 1;
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y)) || minY + 1;
      const padX = (maxX - minX) * 0.08 || 1;
      const padY = (maxY - minY) * 0.08 || 1;
      const xLo = minX - padX;
      const xHi = maxX + padX;
      const yLo = minY - padY;
      const yHi = maxY + padY;

      const toX = (v: number) => ((v - xLo) / (xHi - xLo)) * plotW;
      const toY = (v: number) => plotH - ((v - yLo) / (yHi - yLo)) * plotH;

      return (
        <g transform={`translate(${margin.left},${margin.top})`}>
          <rect width={plotW} height={plotH} fill={panelBg} rx={4} />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={0} y1={y} x2={plotW} y2={y} stroke={gridCol} strokeDasharray="3 3" />
                <text x={-10} y={y + 4} textAnchor="end" fontSize={11} fill={mutedCol}>
                  {(yLo + (yHi - yLo) * t).toFixed(1)}
                </text>
                <text x={plotW * t} y={plotH + 18} textAnchor="middle" fontSize={11} fill={mutedCol}>
                  {(xLo + (xHi - xLo) * t).toFixed(1)}
                </text>
              </g>
            );
          })}
          {pts.map((p, idx) => {
            const hueIdx = hues.indexOf(p.hue);
            const ptColor = hueCol !== 'None' ? palColors[hueIdx % palColors.length] : color;
            return (
              <circle
                key={idx}
                cx={toX(p.x)}
                cy={toY(p.y)}
                r={5}
                fill={ptColor}
                opacity={0.82}
                stroke={bg}
                strokeWidth={1}
                onMouseEnter={() =>
                  setTooltip({
                    x: margin.left + toX(p.x),
                    y: margin.top + toY(p.y),
                    text: `${p.hue !== 'All' ? `${p.hue} · ` : ''}(${p.x}, ${p.y})`,
                  })
                }
                onMouseLeave={() => setTooltip(null)}
              />
            );
          })}
          {hueCol !== 'None' &&
            hues.slice(0, 6).map((h, idx) => (
              <g key={h} transform={`translate(${plotW - 120}, ${14 + idx * 18})`}>
                <circle r={4.5} fill={palColors[idx % palColors.length]} />
                <text x={10} y={4} fontSize={10.5} fill={textCol}>
                  {h}
                </text>
              </g>
            ))}
          <text x={plotW / 2} y={plotH + 46} textAnchor="middle" fontSize={12} fontWeight={600} fill={textCol}>
            {xCol}
          </text>
          <text
            x={-plotH / 2}
            y={-50}
            textAnchor="middle"
            fontSize={12}
            fontWeight={600}
            fill={textCol}
            transform="rotate(-90)"
          >
            {yCol}
          </text>
        </g>
      );
    }

    // 6. Box Plot & Violin Plot
    if (chartType === 'Box Plot' || chartType === 'Violin Plot') {
      const grouped = new Map<string, number[]>();
      const useGroup = xCol && xCol !== yCol && columns.includes(xCol);
      for (const r of rows) {
        if (isNullish(r[yCol])) continue;
        const val = Number(r[yCol]);
        if (!Number.isFinite(val)) continue;
        const key = useGroup && !isNullish(r[xCol]) ? String(r[xCol]) : yCol;
        grouped.set(key, [...(grouped.get(key) || []), val]);
      }

      const entries = Array.from(grouped.entries())
        .filter(([, vals]) => vals.length >= 2)
        .slice(0, 10);
      if (entries.length === 0) return null;

      const allVals = entries.flatMap(([, vals]) => vals);
      const minY = Math.min(...allVals);
      const maxY = Math.max(...allVals);
      const pad = (maxY - minY || 1) * 0.1;
      const yLo = minY - pad;
      const yHi = maxY + pad;
      const toY = (v: number) => plotH - ((v - yLo) / (yHi - yLo)) * plotH;
      const step = plotW / entries.length;
      const boxW = Math.min(44, step * 0.52);

      return (
        <g transform={`translate(${margin.left},${margin.top})`}>
          <rect width={plotW} height={plotH} fill={panelBg} rx={4} />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={0} y1={y} x2={plotW} y2={y} stroke={gridCol} strokeDasharray="3 3" />
                <text x={-10} y={y + 4} textAnchor="end" fontSize={11} fill={mutedCol}>
                  {(yLo + (yHi - yLo) * t).toFixed(1)}
                </text>
              </g>
            );
          })}
          {entries.map(([label, vals], idx) => {
            const sorted = [...vals].sort((a, b) => a - b);
            const q1 = quantileSorted(sorted, 0.25);
            const med = quantileSorted(sorted, 0.5);
            const q3 = quantileSorted(sorted, 0.75);
            const iqr = q3 - q1;
            const lowW = Math.max(sorted[0], q1 - 1.5 * iqr);
            const highW = Math.min(sorted[sorted.length - 1], q3 + 1.5 * iqr);
            const cx = idx * step + step / 2;
            const fillCol = library === 'Seaborn' ? palColors[idx % palColors.length] : color;

            // Violin KDE polygon if Violin Plot
            let violinPath = '';
            if (chartType === 'Violin Plot') {
              const gMin = sorted[0];
              const gMax = sorted[sorted.length - 1];
              const pts = Array.from({ length: 24 }, (_, k) => gMin + (k / 23) * (gMax - gMin || 1));
              const dens = kdeEstimate(sorted, pts);
              const maxD = Math.max(...dens, 0.001);
              const halfMaxW = Math.min(34, step * 0.4);
              const rightSide = pts.map((v, k) => `${cx + (dens[k] / maxD) * halfMaxW} ${toY(v)}`);
              const leftSide = [...pts]
                .reverse()
                .map((v, k) => `${cx - (dens[pts.length - 1 - k] / maxD) * halfMaxW} ${toY(v)}`);
              violinPath = `M ${rightSide.join(' L ')} L ${leftSide.join(' L ')} Z`;
            }

            return (
              <g
                key={label}
                onMouseEnter={() =>
                  setTooltip({
                    x: margin.left + cx,
                    y: margin.top + toY(med),
                    text: `${label} · Med: ${med.toFixed(2)} | Q1: ${q1.toFixed(2)} | Q3: ${q3.toFixed(2)}`,
                  })
                }
                onMouseLeave={() => setTooltip(null)}
              >
                {chartType === 'Violin Plot' && (
                  <path d={violinPath} fill={fillCol} opacity={0.48} stroke={fillCol} strokeWidth={1.5} />
                )}
                <line x1={cx} y1={toY(highW)} x2={cx} y2={toY(lowW)} stroke={textCol} strokeWidth={1.5} />
                <line x1={cx - 8} y1={toY(highW)} x2={cx + 8} y2={toY(highW)} stroke={textCol} strokeWidth={1.5} />
                <line x1={cx - 8} y1={toY(lowW)} x2={cx + 8} y2={toY(lowW)} stroke={textCol} strokeWidth={1.5} />
                <rect
                  x={chartType === 'Violin Plot' ? cx - 6 : cx - boxW / 2}
                  y={toY(q3)}
                  width={chartType === 'Violin Plot' ? 12 : boxW}
                  height={Math.max(toY(q1) - toY(q3), 2)}
                  fill={chartType === 'Violin Plot' ? textCol : fillCol}
                  opacity={chartType === 'Violin Plot' ? 0.85 : 0.78}
                  stroke={textCol}
                  strokeWidth={1.2}
                  rx={2}
                />
                <line
                  x1={chartType === 'Violin Plot' ? cx - 6 : cx - boxW / 2}
                  y1={toY(med)}
                  x2={chartType === 'Violin Plot' ? cx + 6 : cx + boxW / 2}
                  y2={toY(med)}
                  stroke="#ffffff"
                  strokeWidth={2}
                />
                <text
                  x={cx}
                  y={plotH + 18}
                  textAnchor="end"
                  fontSize={10.5}
                  fill={mutedCol}
                  transform={`rotate(-22, ${cx}, ${plotH + 18})`}
                >
                  {label.length > 13 ? `${label.slice(0, 11)}…` : label}
                </text>
              </g>
            );
          })}
          <text
            x={-plotH / 2}
            y={-50}
            textAnchor="middle"
            fontSize={12}
            fontWeight={600}
            fill={textCol}
            transform="rotate(-90)"
          >
            {yCol}
          </text>
        </g>
      );
    }

    // 7. Heatmap & Correlation Analysis
    if (chartType === 'Heatmap' || chartType === 'Correlation Analysis') {
      const cols = numericColumns.slice(0, 8);
      const matrix = computePearsonCorrelation(rows, cols);
      const size = Math.min(plotW, plotH);
      const cell = size / cols.length;
      const offsetX = (plotW - size) / 2;

      return (
        <g transform={`translate(${margin.left + offsetX},${margin.top})`}>
          {cols.map((rowName, rIdx) =>
            cols.map((colName, cIdx) => {
              const val = matrix[rIdx][cIdx];
              const fill = interpolateHeatColor(val, palette);
              const bright = palette === 'viridis' ? val > 0.2 : Math.abs(val) < 0.55;
              const txtCol = bright ? '#0f172a' : '#ffffff';
              return (
                <g
                  key={`${rIdx}-${cIdx}`}
                  onMouseEnter={() =>
                    setTooltip({
                      x: margin.left + offsetX + cIdx * cell + cell / 2,
                      y: margin.top + rIdx * cell,
                      text: `${rowName} × ${colName}: r = ${val.toFixed(2)}`,
                    })
                  }
                  onMouseLeave={() => setTooltip(null)}
                >
                  <rect
                    x={cIdx * cell}
                    y={rIdx * cell}
                    width={cell - 2}
                    height={cell - 2}
                    fill={fill}
                    rx={3}
                  />
                  <text
                    x={cIdx * cell + cell / 2}
                    y={rIdx * cell + cell / 2 + 4}
                    textAnchor="middle"
                    fontSize={Math.min(11.5, cell * 0.28)}
                    fontWeight={600}
                    fill={txtCol}
                  >
                    {val.toFixed(2)}
                  </text>
                </g>
              );
            }),
          )}
          {cols.map((name, idx) => (
            <React.Fragment key={name}>
              <text x={-8} y={idx * cell + cell / 2 + 4} textAnchor="end" fontSize={10.5} fill={textCol}>
                {name.length > 12 ? `${name.slice(0, 10)}…` : name}
              </text>
              <text
                x={idx * cell + cell / 2}
                y={size + 16}
                textAnchor="end"
                fontSize={10.5}
                fill={textCol}
                transform={`rotate(-28, ${idx * cell + cell / 2}, ${size + 16})`}
              >
                {name.length > 12 ? `${name.slice(0, 10)}…` : name}
              </text>
            </React.Fragment>
          ))}
        </g>
      );
    }

    // 8. Pair Plot (Scatter Matrix for up to 4 numeric features)
    if (chartType === 'Pair Plot') {
      const cols = numericColumns.slice(0, 4);
      const n = cols.length;
      const matrixSize = Math.min(plotW, plotH + 20);
      const cellSize = matrixSize / n;
      const gap = 8;
      const inner = cellSize - gap;
      const offsetX = (plotW - matrixSize) / 2;

      return (
        <g transform={`translate(${margin.left + offsetX},${margin.top - 6})`}>
          {cols.map((yName, rIdx) =>
            cols.map((xName, cIdx) => {
              const gx = cIdx * cellSize;
              const gy = rIdx * cellSize;
              if (rIdx === cIdx) {
                const vals = getNumericValues(rows, xName);
                const minV = Math.min(...vals);
                const maxV = Math.max(...vals);
                const span = maxV - minV || 1;
                const bCount = 8;
                const counts = Array(bCount).fill(0);
                for (const v of vals) {
                  counts[Math.min(bCount - 1, Math.floor(((v - minV) / span) * bCount))] += 1;
                }
                const maxC = Math.max(...counts, 1);
                return (
                  <g key={`${rIdx}-${cIdx}`} transform={`translate(${gx},${gy})`}>
                    <rect width={inner} height={inner} fill={panelBg} stroke={gridCol} rx={3} />
                    {counts.map((c, bi) => {
                      const bw = inner / bCount;
                      const bh = (c / maxC) * (inner - 16);
                      return (
                        <rect
                          key={bi}
                          x={bi * bw + 1}
                          y={inner - bh}
                          width={Math.max(bw - 2, 1)}
                          height={bh}
                          fill={palColors[rIdx % palColors.length]}
                          opacity={0.85}
                        />
                      );
                    })}
                    <text x={inner / 2} y={13} textAnchor="middle" fontSize={9.5} fontWeight={600} fill={textCol}>
                      {xName.slice(0, 12)}
                    </text>
                  </g>
                );
              }
              const xVals = getNumericValues(rows, xName);
              const yVals = getNumericValues(rows, yName);
              const xMin = Math.min(...xVals);
              const xMax = Math.max(...xVals) || xMin + 1;
              const yMin = Math.min(...yVals);
              const yMax = Math.max(...yVals) || yMin + 1;
              return (
                <g key={`${rIdx}-${cIdx}`} transform={`translate(${gx},${gy})`}>
                  <rect width={inner} height={inner} fill={panelBg} stroke={gridCol} rx={3} />
                  {rows.slice(0, 80).map((r, pIdx) => {
                    const vx = Number(r[xName]);
                    const vy = Number(r[yName]);
                    if (!Number.isFinite(vx) || !Number.isFinite(vy)) return null;
                    const px = 4 + ((vx - xMin) / (xMax - xMin || 1)) * (inner - 8);
                    const py = inner - 4 - ((vy - yMin) / (yMax - yMin || 1)) * (inner - 8);
                    return (
                      <circle
                        key={pIdx}
                        cx={px}
                        cy={py}
                        r={2.2}
                        fill={palColors[(rIdx + cIdx) % palColors.length]}
                        opacity={0.75}
                      />
                    );
                  })}
                </g>
              );
            }),
          )}
        </g>
      );
    }

    return null;
  };

  return (
    <div className="relative w-full overflow-x-auto">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800"
        role="img"
        aria-label={resolvedTitle}
      >
        <rect width={width} height={height} fill={bg} />
        <text x={width / 2} y={28} textAnchor="middle" fontSize={15} fontWeight={700} fill={textCol}>
          {resolvedTitle}
        </text>
        {renderChartBody()}
      </svg>

      {tooltip && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-slate-200 bg-slate-900 px-2.5 py-1 text-xs font-medium text-white shadow-sm dark:border-slate-700 dark:bg-slate-800"
          style={{ left: `${(tooltip.x / width) * 100}%`, top: `${(tooltip.y / height) * 100}%` }}
        >
          {tooltip.text}
        </div>
      )}
    </div>
  );
};
