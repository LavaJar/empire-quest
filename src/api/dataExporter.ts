// ============================================================
// Empire Quest - Data Exporter
// ============================================================
// Structured JSON/CSV export of all telemetry + analysis data.
// Triggers download or returns blob for user to save.
// ============================================================

import { telemetryEngine } from './telemetryEngine';
import { balanceAnalyzer } from './balanceAnalyzer';
import { feedbackCollector } from './feedbackCollector';
import { abTestEngine } from './abTestEngine';

export interface ExportBundle {
  exportedAt: string;
  version: string;
  session: any;
  balanceReport: any;
  feedback: any;
  abTests: any;
}

export class DataExporter {
  /** Create a full export bundle */
  createBundle(): ExportBundle {
    return {
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
      session: telemetryEngine.getSession(),
      balanceReport: balanceAnalyzer.getReport(),
      feedback: JSON.parse(feedbackCollector.exportJSON()),
      abTests: JSON.parse(abTestEngine.exportJSON()),
    };
  }

  /** Export as JSON file download */
  exportJSON(filename: string = 'empire-quest-export.json'): void {
    const bundle = this.createBundle();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    this.downloadBlob(blob, filename);
  }

  /** Export telemetry as CSV */
  exportTelemetryCSV(filename: string = 'empire-quest-telemetry.csv'): void {
    const csv = telemetryEngine.exportCSV();
    if (!csv) return;
    const blob = new Blob([csv], { type: 'text/csv' });
    this.downloadBlob(blob, filename);
  }

  /** Export balance report */
  exportBalanceReport(
    filename: string = 'empire-quest-balance.json'
  ): void {
    const report = balanceAnalyzer.getReport();
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json',
    });
    this.downloadBlob(blob, filename);
  }

  /** Export feedback */
  exportFeedback(
    filename: string = 'empire-quest-feedback.json'
  ): void {
    const blob = new Blob([feedbackCollector.exportJSON()], {
      type: 'application/json',
    });
    this.downloadBlob(blob, filename);
  }

  /** Export A/B test data */
  exportABTests(
    filename: string = 'empire-quest-abtests.json'
  ): void {
    const blob = new Blob([abTestEngine.exportJSON()], {
      type: 'application/json',
    });
    this.downloadBlob(blob, filename);
  }

  /** Copy export to clipboard */
  copyToClipboard(): void {
    const bundle = this.createBundle();
    navigator.clipboard.writeText(JSON.stringify(bundle, null, 2)).then(() => {
      console.log('Export copied to clipboard');
    });
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

// --- Singleton ---
export const dataExporter = new DataExporter();