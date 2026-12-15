// ============================================================
// Empire Quest - Feedback Collector
// ============================================================
// In-game player feedback: bug reports, ratings, suggestions,
// and satisfaction scores. Local-first storage with export.
// ============================================================

export interface FeedbackEntry {
  id: string;
  timestamp: number;
  tick: number;
  day: number;
  type: 'bug' | 'suggestion' | 'rating' | 'crash' | 'balance';
  category: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  screenshotRef?: string;
  gameState?: Record<string, any>;
  resolved: boolean;
}

export interface SatisfactionScore {
  timestamp: number;
  tick: number;
  overall: number; // 1-10
  categories: {
    gameplay: number;
    visuals: number;
    performance: number;
    balance: number;
    ui: number;
  };
  notes: string;
}

export class FeedbackCollector {
  private entries: FeedbackEntry[] = [];
  private scores: SatisfactionScore[] = [];
  private nextId = 1;

  /** Submit a feedback entry */
  submit(entry: Omit<FeedbackEntry, 'id' | 'timestamp' | 'resolved'>): string {
    const id = `fb-${this.nextId++}-${Date.now()}`;
    this.entries.push({
      ...entry,
      id,
      timestamp: Date.now(),
      resolved: false,
    });
    return id;
  }

  /** Record a satisfaction score */
  recordScore(score: SatisfactionScore): void {
    this.scores.push(score);
  }

  /** Get all feedback entries */
  getEntries(): FeedbackEntry[] {
    return [...this.entries];
  }

  /** Get unresolved entries */
  getUnresolved(): FeedbackEntry[] {
    return this.entries.filter((e) => !e.resolved);
  }

  /** Mark an entry as resolved */
  resolve(id: string): boolean {
    const entry = this.entries.find((e) => e.id === id);
    if (entry) {
      entry.resolved = true;
      return true;
    }
    return false;
  }

  /** Get all satisfaction scores */
  getScores(): SatisfactionScore[] {
    return [...this.scores];
  }

  /** Get average satisfaction by category */
  getAverageScores(): { overall: number; categories: SatisfactionScore['categories'] } | null {
    if (this.scores.length === 0) return null;

    const avg = (key: keyof SatisfactionScore['categories']) =>
      Math.round(
        (this.scores.reduce((sum, s) => sum + s.categories[key], 0) /
          this.scores.length) *
          10
      ) / 10;

    return {
      overall:
        Math.round(
          (this.scores.reduce((sum, s) => sum + s.overall, 0) /
            this.scores.length) *
            10
        ) / 10,
      categories: {
        gameplay: avg('gameplay'),
        visuals: avg('visuals'),
        performance: avg('performance'),
        balance: avg('balance'),
        ui: avg('ui'),
      },
    };
  }

  /** Export all feedback as JSON */
  exportJSON(): string {
    return JSON.stringify(
      {
        entries: this.entries,
        scores: this.scores,
        exportedAt: Date.now(),
      },
      null,
      2
    );
  }

  /** Clear all data */
  clear(): void {
    this.entries = [];
    this.scores = [];
    this.nextId = 1;
  }
}

// --- Singleton ---
export const feedbackCollector = new FeedbackCollector();