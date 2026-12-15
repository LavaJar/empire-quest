// ============================================================
// Empire Quest - A/B Test Engine
// ============================================================
// Parameter variant management for testing balance changes.
// Run different parameter sets and compare outcomes.
// ============================================================

export interface ABTestVariant {
  id: string;
  name: string;
  description: string;
  parameters: Record<string, number>; // e.g., { foodConsumption: 0.3, grainProduction: 1.2 }
  startedAt: number; // tick
  sessions: number; // how many sessions used this variant
  outcomes: ABTestOutcome[];
}

export interface ABTestOutcome {
  sessionId: string;
  duration: number; // ticks
  finalResources: Record<string, number>;
  finalPopulation: number;
  balanceScore: number;
  crashCount: number;
  feedbackScore?: number;
}

export interface ABTestConfig {
  id: string;
  name: string;
  description: string;
  controlVariantId: string;
  testVariantIds: string[];
  metrics: string[]; // which metrics to compare
  startedAt: number;
  completed: boolean;
}

export class ABTestEngine {
  private variants: Map<string, ABTestVariant> = new Map();
  private configs: Map<string, ABTestConfig> = new Map();
  private activeVariantId: string | null = null;
  private nextVariantId = 1;

  /** Create a new variant */
  createVariant(
    name: string,
    description: string,
    parameters: Record<string, number>
  ): string {
    const id = `variant-${this.nextVariantId++}`;
    this.variants.set(id, {
      id,
      name,
      description,
      parameters,
      startedAt: 0,
      sessions: 0,
      outcomes: [],
    });
    return id;
  }

  /** Create a test config (control vs variants) */
  createTest(
    name: string,
    description: string,
    controlVariantId: string,
    testVariantIds: string[],
    metrics: string[]
  ): string {
    const id = `test-${Date.now()}`;
    this.configs.set(id, {
      id,
      name,
      description,
      controlVariantId,
      testVariantIds,
      metrics,
      startedAt: Date.now(),
      completed: false,
    });
    return id;
  }

  /** Activate a variant for the current session */
  activateVariant(variantId: string): boolean {
    if (!this.variants.has(variantId)) return false;
    this.activeVariantId = variantId;
    const variant = this.variants.get(variantId)!;
    variant.sessions++;
    variant.startedAt = Date.now();
    return true;
  }

  /** Get the active variant's parameters */
  getActiveParameters(): Record<string, number> {
    if (!this.activeVariantId) return {};
    return this.variants.get(this.activeVariantId)?.parameters || {};
  }

  /** Record an outcome for the active variant */
  recordOutcome(outcome: Omit<ABTestOutcome, 'sessionId'>): void {
    if (!this.activeVariantId) return;
    const variant = this.variants.get(this.activeVariantId);
    if (variant) {
      variant.outcomes.push({
        ...outcome,
        sessionId: `session-${Date.now()}`,
      });
    }
  }

  /** Get all variants */
  getVariants(): ABTestVariant[] {
    return Array.from(this.variants.values());
  }

  /** Get all test configs */
  getTests(): ABTestConfig[] {
    return Array.from(this.configs.values());
  }

  /** Compare variants and return analysis */
  compareVariants(variantIds: string[]): VariantComparison {
    const control = this.variants.get(variantIds[0]);
    if (!control) return { error: 'Control variant not found' };

    const comparison: VariantComparison = {
      controlId: control.id,
      controlName: control.name,
      variants: [],
    };

    for (const id of variantIds.slice(1)) {
      const variant = this.variants.get(id);
      if (!variant) continue;

      const controlAvg = this.avgOutcomes(control.outcomes);
      const variantAvg = this.avgOutcomes(variant.outcomes);

      (comparison.variants ??= []).push({
        variantId: variant.id,
        variantName: variant.name,
        sessions: variant.sessions,
        outcomes: variant.outcomes.length,
        avgBalanceScore: variantAvg.balanceScore,
        avgPopulation: variantAvg.population,
        avgResources: variantAvg.resources,
        deltaBalanceScore: variantAvg.balanceScore - controlAvg.balanceScore,
        deltaPopulation: variantAvg.population - controlAvg.population,
      });
    }

    return comparison;
  }

  /** Export all test data */
  exportJSON(): string {
    return JSON.stringify(
      {
        variants: Array.from(this.variants.values()),
        tests: Array.from(this.configs.values()),
        exportedAt: Date.now(),
      },
      null,
      2
    );
  }

  private avgOutcomes(outcomes: ABTestOutcome[]): {
    balanceScore: number;
    population: number;
    resources: Record<string, number>;
  } {
    if (outcomes.length === 0)
      return { balanceScore: 0, population: 0, resources: {} };

    const avg = (key: keyof ABTestOutcome) =>
      outcomes.reduce((sum, o) => sum + ((o[key] as any) || 0), 0) /
      outcomes.length;

    return {
      balanceScore: Math.round(avg('balanceScore') * 10) / 10,
      population: Math.round(avg('finalPopulation')),
      resources: {}, // simplified
    };
  }
}

export interface VariantComparison {
  error?: string;
  controlId?: string;
  controlName?: string;
  variants?: {
    variantId: string;
    variantName: string;
    sessions: number;
    outcomes: number;
    avgBalanceScore: number;
    avgPopulation: number;
    avgResources: Record<string, number>;
    deltaBalanceScore: number;
    deltaPopulation: number;
  }[];
}

// --- Singleton ---
export const abTestEngine = new ABTestEngine();