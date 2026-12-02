export type ColumnKind = 'numeric' | 'categorical' | 'datetime';

export type DataRow = Record<string, string | number | null>;

export interface ColumnMeta {
  name: string;
  kind: ColumnKind;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  sampleValue: string;
}

export interface DatasetOverview {
  totalRows: number;
  totalColumns: number;
  missingValues: number;
  duplicateRows: number;
  completenessPct: number;
  numericColumns: string[];
  categoricalColumns: string[];
  datetimeColumns: string[];
}

export interface NumericalStat {
  column: string;
  count: number;
  mean: number;
  median: number;
  std: number;
  min: number;
  q25: number;
  q75: number;
  max: number;
  missing: number;
  skewness: number;
}

export interface CategoricalStat {
  column: string;
  uniqueCategories: number;
  topCategory: string;
  topFrequency: number;
  missing: number;
}

export interface AnalysisHistoryEntry {
  id: string;
  datasetName: string;
  rowCount: number;
  columnCount: number;
  missingValues: number;
  duplicateRows: number;
  timestamp: string;
}

export interface CleaningLogEntry {
  id: string;
  action: string;
  details: string;
  rowsBefore: number;
  rowsAfter: number;
  timestamp: string;
}

export interface SavedChartSnapshot {
  id: string;
  title: string;
  library: 'Matplotlib' | 'Seaborn';
  chartType: string;
  dataUrl: string;
  createdAt: string;
}

export type MissingStrategy =
  | 'drop_rows'
  | 'drop_columns'
  | 'fill_mean'
  | 'fill_median'
  | 'fill_mode'
  | 'fill_custom';

export type TargetDataType = 'int' | 'float' | 'string' | 'datetime';

export type MatplotlibChartType =
  | 'Bar Chart'
  | 'Line Chart'
  | 'Pie Chart'
  | 'Histogram'
  | 'Scatter Plot'
  | 'Box Plot';

export type SeabornChartType =
  | 'Heatmap'
  | 'Pair Plot'
  | 'Count Plot'
  | 'Violin Plot'
  | 'Distribution Plot'
  | 'Correlation Analysis';

export type ActiveSection =
  | 'dashboard'
  | 'upload'
  | 'cleaning'
  | 'visualizations'
  | 'reports'
  | 'python';
