import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  CategoricalStat,
  ColumnKind,
  ColumnMeta,
  DataRow,
  DatasetOverview,
  MissingStrategy,
  NumericalStat,
  TargetDataType,
} from '../types/analytics';

export function isNullish(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed === '' || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'nan';
  }
  return false;
}

function coerceCellValue(val: unknown): string | number | null {
  if (isNullish(val)) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const str = String(val).trim();
  if (str === '') return null;
  if (/^-?\d+(\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num)) return num;
  }
  return str;
}

export function parseCsvString(csvText: string): { rows: DataRow[]; columns: string[]; error?: string } {
  if (!csvText || !csvText.trim()) {
    return { rows: [], columns: [], error: 'The CSV file is empty.' };
  }
  const result = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  if (result.errors && result.errors.length > 0 && result.data.length === 0) {
    return { rows: [], columns: [], error: `CSV parse error: ${result.errors[0].message}` };
  }

  const rawFields = (result.meta.fields || []).map((f) => f.trim()).filter(Boolean);
  if (rawFields.length === 0) {
    return { rows: [], columns: [], error: 'No column headers detected in the CSV file.' };
  }

  const rows: DataRow[] = result.data.map((raw) => {
    const row: DataRow = {};
    for (const col of rawFields) {
      row[col] = coerceCellValue(raw[col]);
    }
    return row;
  });

  if (rows.length === 0) {
    return { rows: [], columns: rawFields, error: 'The dataset contains headers but 0 data rows.' };
  }

  return { rows, columns: rawFields };
}

export async function inspectExcelSheets(file: File): Promise<{ sheets: string[]; workbook: XLSX.WorkBook; error?: string }> {
  try {
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength === 0) {
      return { sheets: [], workbook: XLSX.utils.book_new(), error: 'The uploaded Excel file is empty (0 bytes).' };
    }
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return { sheets: [], workbook, error: 'The Excel workbook contains no sheets.' };
    }
    return { sheets: workbook.SheetNames, workbook };
  } catch (err) {
    return {
      sheets: [],
      workbook: XLSX.utils.book_new(),
      error: `Unable to read Excel file: ${err instanceof Error ? err.message : 'Invalid workbook'}`,
    };
  }
}

export function parseExcelSheet(
  workbook: XLSX.WorkBook,
  sheetName: string,
): { rows: DataRow[]; columns: string[]; error?: string } {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    return { rows: [], columns: [], error: `Sheet "${sheetName}" was not found.` };
  }
  const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  if (rawJson.length === 0) {
    return { rows: [], columns: [], error: `Sheet "${sheetName}" is empty (0 rows).` };
  }
  const colSet = new Set<string>();
  for (const item of rawJson) {
    for (const key of Object.keys(item)) {
      const cleanedKey = key.trim();
      if (cleanedKey) colSet.add(cleanedKey);
    }
  }
  const columns = Array.from(colSet);
  if (columns.length === 0) {
    return { rows: [], columns: [], error: 'No valid columns found in the Excel sheet.' };
  }
  const rows: DataRow[] = rawJson.map((item) => {
    const row: DataRow = {};
    for (const col of columns) {
      row[col] = coerceCellValue(item[col]);
    }
    return row;
  });
  return { rows, columns };
}

export function inferColumnKind(rows: DataRow[], col: string): ColumnKind {
  let nonNull = 0;
  let numericCount = 0;
  let dateCount = 0;

  for (const row of rows) {
    const val = row[col];
    if (isNullish(val)) continue;
    nonNull += 1;
    if (typeof val === 'number' && Number.isFinite(val)) {
      numericCount += 1;
    } else if (typeof val === 'string') {
      if (/^-?\d+(\.\d+)?$/.test(val.trim())) {
        numericCount += 1;
      } else if (/^\d{4}-\d{2}-\d{2}/.test(val.trim()) && !Number.isNaN(Date.parse(val.trim()))) {
        dateCount += 1;
      }
    }
  }

  if (nonNull === 0) return 'categorical';
  if (numericCount / nonNull >= 0.85) return 'numeric';
  if (dateCount / nonNull >= 0.85) return 'datetime';
  return 'categorical';
}

export function getColumnProfile(rows: DataRow[], columns: string[]): ColumnMeta[] {
  const total = Math.max(rows.length, 1);
  return columns.map((col) => {
    let nonNullCount = 0;
    const uniques = new Set<string>();
    let sampleValue = 'N/A';

    for (const row of rows) {
      const val = row[col];
      if (!isNullish(val)) {
        nonNullCount += 1;
        const s = String(val);
        uniques.add(s);
        if (sampleValue === 'N/A') sampleValue = s;
      }
    }
    const missingCount = rows.length - nonNullCount;
    return {
      name: col,
      kind: inferColumnKind(rows, col),
      nonNullCount,
      missingCount,
      missingPct: Number(((missingCount / total) * 100).toFixed(2)),
      uniqueCount: uniques.size,
      sampleValue: sampleValue.slice(0, 36),
    };
  });
}

export function countDuplicateRows(rows: DataRow[], columns: string[], subset?: string[]): number {
  const activeCols = subset && subset.length > 0 ? subset : columns;
  const seen = new Set<string>();
  let duplicates = 0;
  for (const row of rows) {
    const key = activeCols.map((c) => JSON.stringify(row[c] ?? null)).join('|');
    if (seen.has(key)) duplicates += 1;
    else seen.add(key);
  }
  return duplicates;
}

export function getDatasetOverview(rows: DataRow[], columns: string[]): DatasetOverview {
  const profile = getColumnProfile(rows, columns);
  const missingValues = profile.reduce((acc, item) => acc + item.missingCount, 0);
  const totalCells = Math.max(rows.length * columns.length, 1);
  const completenessPct = Number((((totalCells - missingValues) / totalCells) * 100).toFixed(2));

  return {
    totalRows: rows.length,
    totalColumns: columns.length,
    missingValues,
    duplicateRows: countDuplicateRows(rows, columns),
    completenessPct,
    numericColumns: profile.filter((p) => p.kind === 'numeric').map((p) => p.name),
    categoricalColumns: profile.filter((p) => p.kind === 'categorical').map((p) => p.name),
    datetimeColumns: profile.filter((p) => p.kind === 'datetime').map((p) => p.name),
  };
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function getNumericValues(rows: DataRow[], col: string): number[] {
  const vals: number[] = [];
  for (const r of rows) {
    const raw = r[col];
    if (isNullish(raw)) continue;
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(num)) vals.push(num);
  }
  return vals;
}

export function getNumericalSummary(rows: DataRow[], numericColumns: string[]): NumericalStat[] {
  const stats: NumericalStat[] = [];
  for (const col of numericColumns) {
    const vals = getNumericValues(rows, col);
    if (vals.length === 0) continue;
    const sorted = [...vals].sort((a, b) => a - b);
    const count = vals.length;
    const mean = vals.reduce((a, b) => a + b, 0) / count;
    const variance =
      count > 1 ? vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (count - 1) : 0;
    const std = Math.sqrt(variance);
    const median = quantile(sorted, 0.5);
    const q25 = quantile(sorted, 0.25);
    const q75 = quantile(sorted, 0.75);
    const skewness =
      count > 2 && std > 0
        ? vals.reduce((acc, v) => acc + ((v - mean) / std) ** 3, 0) / count
        : 0;

    stats.push({
      column: col,
      count,
      mean: Number(mean.toFixed(3)),
      median: Number(median.toFixed(3)),
      std: Number(std.toFixed(3)),
      min: Number(sorted[0].toFixed(3)),
      q25: Number(q25.toFixed(3)),
      q75: Number(q75.toFixed(3)),
      max: Number(sorted[sorted.length - 1].toFixed(3)),
      missing: rows.length - count,
      skewness: Number(skewness.toFixed(3)),
    });
  }
  return stats;
}

export function getCategoricalSummary(rows: DataRow[], categoricalColumns: string[]): CategoricalStat[] {
  return categoricalColumns.map((col) => {
    const counts = new Map<string, number>();
    let missing = 0;
    for (const row of rows) {
      const val = row[col];
      if (isNullish(val)) {
        missing += 1;
      } else {
        const s = String(val);
        counts.set(s, (counts.get(s) || 0) + 1);
      }
    }
    let topCategory = 'N/A';
    let topFrequency = 0;
    for (const [k, v] of counts.entries()) {
      if (v > topFrequency) {
        topFrequency = v;
        topCategory = k;
      }
    }
    return {
      column: col,
      uniqueCategories: counts.size,
      topCategory,
      topFrequency,
      missing,
    };
  });
}

export function computePearsonCorrelation(rows: DataRow[], cols: string[]): number[][] {
  const n = cols.length;
  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      if (i === j) {
        matrix[i][j] = 1;
        continue;
      }
      const pairs: [number, number][] = [];
      for (const r of rows) {
        const vx = r[cols[i]];
        const vy = r[cols[j]];
        if (isNullish(vx) || isNullish(vy)) continue;
        const nx = typeof vx === 'number' ? vx : Number(vx);
        const ny = typeof vy === 'number' ? vy : Number(vy);
        if (Number.isFinite(nx) && Number.isFinite(ny)) {
          pairs.push([nx, ny]);
        }
      }
      if (pairs.length < 2) {
        matrix[i][j] = 0;
        matrix[j][i] = 0;
        continue;
      }
      const mx = pairs.reduce((acc, p) => acc + p[0], 0) / pairs.length;
      const my = pairs.reduce((acc, p) => acc + p[1], 0) / pairs.length;
      let num = 0;
      let dx = 0;
      let dy = 0;
      for (const [x, y] of pairs) {
        const ax = x - mx;
        const ay = y - my;
        num += ax * ay;
        dx += ax * ax;
        dy += ay * ay;
      }
      const denom = Math.sqrt(dx * dy);
      const corr = denom > 0 ? Number((num / denom).toFixed(3)) : 0;
      matrix[i][j] = corr;
      matrix[j][i] = corr;
    }
  }
  return matrix;
}

export function generateKeyInsights(rows: DataRow[], columns: string[]): string[] {
  if (rows.length === 0) return ['Upload a dataset to generate automated insights.'];
  const overview = getDatasetOverview(rows, columns);
  const insights: string[] = [
    `Dataset contains ${overview.totalRows.toLocaleString()} records across ${overview.totalColumns} columns (${overview.numericColumns.length} numeric, ${overview.categoricalColumns.length} categorical).`,
  ];

  if (overview.missingValues > 0) {
    const profile = getColumnProfile(rows, columns);
    const worst = [...profile].sort((a, b) => b.missingCount - a.missingCount)[0];
    insights.push(
      `Found ${overview.missingValues.toLocaleString()} missing cells (${overview.completenessPct}% overall completeness); "${worst.name}" has the most missing values (${worst.missingCount}).`,
    );
  } else {
    insights.push('Dataset is 100% complete with zero missing values.');
  }

  if (overview.duplicateRows > 0) {
    insights.push(
      `Detected ${overview.duplicateRows} exact duplicate row(s) that can be deduplicated in Data Cleaning.`,
    );
  }

  if (overview.numericColumns.length >= 2) {
    const corrCols = overview.numericColumns.slice(0, 10);
    const matrix = computePearsonCorrelation(rows, corrCols);
    let bestVal = 0;
    let bestPair: [string, string] = [corrCols[0], corrCols[1]];
    for (let i = 0; i < corrCols.length; i++) {
      for (let j = i + 1; j < corrCols.length; j++) {
        if (Math.abs(matrix[i][j]) > Math.abs(bestVal)) {
          bestVal = matrix[i][j];
          bestPair = [corrCols[i], corrCols[j]];
        }
      }
    }
    const dir = bestVal >= 0 ? 'positive' : 'negative';
    insights.push(
      `Strongest linear correlation is between "${bestPair[0]}" and "${bestPair[1]}" (r = ${bestVal.toFixed(3)}, ${dir}).`,
    );
  }

  return insights;
}

// Cleaning functions
export function removeDuplicateRows(
  rows: DataRow[],
  columns: string[],
  subset?: string[],
): { rows: DataRow[]; removed: number } {
  const activeCols = subset && subset.length > 0 ? subset : columns;
  const seen = new Set<string>();
  const kept: DataRow[] = [];
  for (const row of rows) {
    const key = activeCols.map((c) => JSON.stringify(row[c] ?? null)).join('|');
    if (!seen.has(key)) {
      seen.add(key);
      kept.push({ ...row });
    }
  }
  return { rows: kept, removed: rows.length - kept.length };
}

export function applyMissingStrategy(
  rows: DataRow[],
  columns: string[],
  strategy: MissingStrategy,
  targetCols: string[],
  customValue = '0',
): { rows: DataRow[]; columns: string[]; message: string } {
  const cols = targetCols.length > 0 ? targetCols.filter((c) => columns.includes(c)) : [...columns];
  if (cols.length === 0) {
    return { rows, columns, message: 'No valid columns selected.' };
  }

  if (strategy === 'drop_rows') {
    const filtered = rows.filter((r) => cols.every((c) => !isNullish(r[c])));
    return {
      rows: filtered,
      columns,
      message: `Dropped ${rows.length - filtered.length} row(s) with missing values.`,
    };
  }

  if (strategy === 'drop_columns') {
    const toDrop = cols.filter((c) => rows.some((r) => isNullish(r[c])));
    if (toDrop.length === columns.length) {
      return { rows, columns, message: 'Aborted: cannot drop every column in the dataset.' };
    }
    const remaining = columns.filter((c) => !toDrop.includes(c));
    const updatedRows = rows.map((r) => {
      const next: DataRow = {};
      for (const c of remaining) next[c] = r[c];
      return next;
    });
    return {
      rows: updatedRows,
      columns: remaining,
      message:
        toDrop.length > 0
          ? `Dropped ${toDrop.length} column(s) containing missing values: ${toDrop.join(', ')}.`
          : 'No selected columns contained missing values.',
    };
  }

  const nextRows = rows.map((r) => ({ ...r }));
  let filledCells = 0;

  for (const col of cols) {
    const kind = inferColumnKind(nextRows, col);
    let replacement: string | number | null = null;

    if (strategy === 'fill_mean' || strategy === 'fill_median') {
      if (kind !== 'numeric') continue;
      const vals = getNumericValues(nextRows, col).sort((a, b) => a - b);
      if (vals.length === 0) continue;
      replacement =
        strategy === 'fill_mean'
          ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(3))
          : Number(quantile(vals, 0.5).toFixed(3));
    } else if (strategy === 'fill_mode') {
      const freq = new Map<string, { val: string | number; count: number }>();
      for (const r of nextRows) {
        const v = r[col];
        if (isNullish(v)) continue;
        const k = String(v);
        const existing = freq.get(k);
        if (existing) existing.count += 1;
        else freq.set(k, { val: v as string | number, count: 1 });
      }
      let best: { val: string | number; count: number } | null = null;
      for (const item of freq.values()) {
        if (!best || item.count > best.count) best = item;
      }
      if (!best) continue;
      replacement = best.val;
    } else if (strategy === 'fill_custom') {
      replacement = kind === 'numeric' && /^-?\d+(\.\d+)?$/.test(customValue.trim())
        ? Number(customValue.trim())
        : customValue;
    }

    if (replacement !== null) {
      for (const r of nextRows) {
        if (isNullish(r[col])) {
          r[col] = replacement;
          filledCells += 1;
        }
      }
    }
  }

  return {
    rows: nextRows,
    columns,
    message: `Filled ${filledCells} missing cell(s) using ${strategy.replace('fill_', '')}.`,
  };
}

export function renameDatasetColumn(
  rows: DataRow[],
  columns: string[],
  oldName: string,
  newName: string,
): { rows: DataRow[]; columns: string[]; message: string; ok: boolean } {
  const trimmed = newName.trim();
  if (!trimmed) return { rows, columns, message: 'Column name cannot be empty.', ok: false };
  if (trimmed === oldName) return { rows, columns, message: 'New name matches current name.', ok: false };
  if (columns.includes(trimmed)) {
    return { rows, columns, message: `Column "${trimmed}" already exists.`, ok: false };
  }
  const nextCols = columns.map((c) => (c === oldName ? trimmed : c));
  const nextRows = rows.map((r) => {
    const next: DataRow = {};
    for (const c of columns) {
      const targetKey = c === oldName ? trimmed : c;
      next[targetKey] = r[c];
    }
    return next;
  });
  return { rows: nextRows, columns: nextCols, message: `Renamed "${oldName}" to "${trimmed}".`, ok: true };
}

export function selectDatasetColumns(
  rows: DataRow[],
  columns: string[],
  selected: string[],
): { rows: DataRow[]; columns: string[]; message: string } {
  const valid = columns.filter((c) => selected.includes(c));
  if (valid.length === 0) {
    return { rows, columns, message: 'At least one column must remain selected.' };
  }
  const nextRows = rows.map((r) => {
    const next: DataRow = {};
    for (const c of valid) next[c] = r[c];
    return next;
  });
  return {
    rows: nextRows,
    columns: valid,
    message: `Retained ${valid.length} of ${columns.length} columns.`,
  };
}

export function convertColumnDataType(
  rows: DataRow[],
  col: string,
  target: TargetDataType,
): { rows: DataRow[]; message: string } {
  let converted = 0;
  const nextRows = rows.map((r) => {
    const next = { ...r };
    const raw = next[col];
    if (isNullish(raw)) return next;

    if (target === 'int') {
      const num = Number(raw);
      if (Number.isFinite(num)) {
        next[col] = Math.round(num);
        converted += 1;
      } else {
        next[col] = null;
      }
    } else if (target === 'float') {
      const num = Number(raw);
      if (Number.isFinite(num)) {
        next[col] = Number(num.toFixed(4));
        converted += 1;
      } else {
        next[col] = null;
      }
    } else if (target === 'string') {
      next[col] = String(raw);
      converted += 1;
    } else if (target === 'datetime') {
      const parsed = Date.parse(String(raw));
      if (!Number.isNaN(parsed)) {
        next[col] = new Date(parsed).toISOString().slice(0, 10);
        converted += 1;
      } else {
        next[col] = null;
      }
    }
    return next;
  });
  return {
    rows: nextRows,
    message: `Converted ${converted} value(s) in "${col}" to ${target}.`,
  };
}

export function normalizeHeadersForTableau(columns: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const seen = new Set<string>();
  for (const col of columns) {
    const cleaned = col.replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || 'Column';
    let candidate = cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
    let idx = 2;
    while (seen.has(candidate)) {
      candidate = `${cleaned} ${idx}`;
      idx += 1;
    }
    seen.add(candidate);
    mapping[col] = candidate;
  }
  return mapping;
}

export function buildCsvDownload(rows: DataRow[], columns: string[], tableauReady = false): string {
  const headerMap = tableauReady ? normalizeHeadersForTableau(columns) : null;
  const exportRows = rows.map((r) => {
    const obj: Record<string, string | number | null> = {};
    for (const c of columns) {
      const outKey = headerMap ? headerMap[c] : c;
      obj[outKey] = r[c] ?? '';
    }
    return obj;
  });
  const csv = Papa.unparse(exportRows);
  return '\uFEFF' + csv;
}

export function downloadTableauExcel(rows: DataRow[], columns: string[], fileName = 'tableau_ready_dataset.xlsx'): void {
  const headerMap = normalizeHeadersForTableau(columns);
  const exportRows = rows.map((r) => {
    const obj: Record<string, string | number | null> = {};
    for (const c of columns) {
      obj[headerMap[c]] = r[c] ?? null;
    }
    return obj;
  });
  const ws = XLSX.utils.json_to_sheet(exportRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Tableau_Dataset');
  XLSX.writeFile(wb, fileName);
}

export function triggerFileDownload(content: string | Blob, filename: string, mimeType: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
