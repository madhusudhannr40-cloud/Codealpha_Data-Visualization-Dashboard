import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Papa from 'papaparse';
import type { DataRow, SavedChartSnapshot } from '../types/analytics';
import {
  generateKeyInsights,
  getColumnProfile,
  getDatasetOverview,
  getNumericalSummary,
  triggerFileDownload,
} from './dataEngine';

export function downloadSummaryReportCsv(rows: DataRow[], columns: string[]): void {
  const profile = getColumnProfile(rows, columns);
  const overview = getDatasetOverview(rows, columns);
  const numStats = getNumericalSummary(rows, overview.numericColumns);
  const statMap = new Map(numStats.map((s) => [s.column, s]));

  const merged = profile.map((p) => {
    const ns = statMap.get(p.name);
    return {
      Column: p.name,
      DetectedType: p.kind,
      NonNullCount: p.nonNullCount,
      MissingCount: p.missingCount,
      MissingPct: p.missingPct,
      UniqueValues: p.uniqueCount,
      Mean: ns?.mean ?? '',
      Median: ns?.median ?? '',
      StdDev: ns?.std ?? '',
      Min: ns?.min ?? '',
      Max: ns?.max ?? '',
    };
  });

  triggerFileDownload('\uFEFF' + Papa.unparse(merged), 'dataset_summary_report.csv', 'text/csv;charset=utf-8;');
}

export function downloadStatisticalReportCsv(rows: DataRow[], columns: string[]): void {
  const overview = getDatasetOverview(rows, columns);
  const numStats = getNumericalSummary(rows, overview.numericColumns);
  const csv = Papa.unparse(numStats);
  triggerFileDownload('\uFEFF' + csv, 'statistical_analysis_report.csv', 'text/csv;charset=utf-8;');
}

export function downloadAnalyticsPdfReport(
  rows: DataRow[],
  columns: string[],
  datasetName: string,
  reportTitle: string,
  savedCharts: SavedChartSnapshot[],
): void {
  const overview = getDatasetOverview(rows, columns);
  const insights = generateKeyInsights(rows, columns);
  const profile = getColumnProfile(rows, columns);
  const numStats = getNumericalSummary(rows, overview.numericColumns);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(reportTitle || 'Analytics & Visualization Report', 14, 18);

  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Dataset: ${datasetName}  |  Generated: ${new Date().toLocaleString()}`, 14, 24);

  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Dataset Overview', 14, 34);

  autoTable(doc, {
    startY: 37,
    head: [['Metric', 'Value']],
    body: [
      ['Total Records', overview.totalRows.toLocaleString()],
      ['Total Columns', String(overview.totalColumns)],
      ['Missing Values', `${overview.missingValues.toLocaleString()} (${overview.completenessPct}% complete)`],
      ['Duplicate Records', overview.duplicateRows.toLocaleString()],
      ['Numeric / Categorical', `${overview.numericColumns.length} / ${overview.categoricalColumns.length}`],
    ],
    theme: 'grid',
    styles: { fontSize: 9 },
    headStyles: { fillColor: [37, 99, 235] },
  });

  let yPos = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 85;
  yPos += 8;

  doc.setFontSize(12);
  doc.text('2. Key Analytical Insights', 14, yPos);
  yPos += 6;
  doc.setFontSize(9.5);
  for (const [idx, insight] of insights.entries()) {
    const lines = doc.splitTextToSize(`${idx + 1}. ${insight}`, 180);
    doc.text(lines, 14, yPos);
    yPos += lines.length * 5 + 1;
  }

  yPos += 4;
  doc.setFontSize(12);
  doc.text('3. Column Profile', 14, yPos);

  autoTable(doc, {
    startY: yPos + 3,
    head: [['Column', 'Type', 'Non-Null', 'Missing', 'Unique', 'Sample']],
    body: profile.slice(0, 25).map((p) => [
      p.name,
      p.kind,
      String(p.nonNullCount),
      `${p.missingCount} (${p.missingPct}%)`,
      String(p.uniqueCount),
      p.sampleValue,
    ]),
    theme: 'striped',
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  if (numStats.length > 0) {
    const nextY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 8;
    doc.setFontSize(12);
    doc.text('4. Numerical Statistical Summary', 14, nextY);
    autoTable(doc, {
      startY: nextY + 3,
      head: [['Column', 'Count', 'Mean', 'Median', 'Std Dev', 'Min', 'Max']],
      body: numStats.map((s) => [
        s.column,
        String(s.count),
        s.mean.toFixed(2),
        s.median.toFixed(2),
        s.std.toFixed(2),
        s.min.toFixed(2),
        s.max.toFixed(2),
      ]),
      theme: 'striped',
      styles: { fontSize: 8 },
      headStyles: { fillColor: [37, 99, 235] },
    });
  }

  if (savedCharts.length > 0) {
    doc.addPage();
    doc.setFontSize(13);
    doc.text('5. Visualization Snapshots', 14, 18);
    let chartY = 26;
    for (const snap of savedCharts) {
      if (chartY > 205) {
        doc.addPage();
        chartY = 20;
      }
      doc.setFontSize(10);
      doc.text(`${snap.title} (${snap.library} · ${snap.chartType})`, 14, chartY);
      doc.addImage(snap.dataUrl, 'PNG', 14, chartY + 3, 180, 95);
      chartY += 108;
    }
  }

  doc.save('analytics_visualization_report.pdf');
}
