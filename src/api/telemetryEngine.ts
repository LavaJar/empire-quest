// ============================================================
// Empire Quest - Telemetry Engine
// ============================================================
// Local-first telemetry: instruments every simulation tick,
// capturing resource deltas, population changes, army movements,
// combat outcomes, and economy health metrics.
// ============================================================

import type { SimulationState, KingdomState, ArmyState, Alert, BuildingState } from '../types';

// --- Types ---

export interface ResourceDelta {
  tick: number;
  kingdomId: string;
  resourceId: string;
  previous: number;
  current: number;
  delta: number;
  ratePerDay: number;
}

export interface TelemetrySnapshot {
  tick: number;
  day: number;
  season: string;
  year: number;
  kingdoms: KingdomSnapshot[];
  alerts: AlertSummary;
  performance: PerformanceMetrics;
}

export interface KingdomSnapshot {
  id: string;
  name: string;
  population: number;
  resources: Record<string, number>;
  resourceDeltas: ResourceDelta[];
  buildings: BuildingSnapshot[];
  armies: ArmySnapshot[];
  economyHealth: EconomyHealth;
  militaryStrength: number;
  morale: number;
  foodDaysRemaining: number;
  waterDaysRemaining: number;
}

export interface BuildingSnapshot {
  id: string;
  type: string;
  level: number;
  health: number;
  production: Record<string, number>;
  workforce: number;
}

export interface ArmySnapshot {
  id: string;
  name: string;
  totalStrength: number;
  morale: number;
  fatigue: number;
  supplyDaysRemaining: number;
  position: { x: number; y: number };
  status: string;
}

export interface EconomyHealth {
  foodSurplus: number; // positive = surplus, negative = deficit
  waterSurplus: number;
  goldSurplus: number;
  productionRate: number;
  consumptionRate: number;
  growthRate: number; // population growth per day
  balanceScore: number; // 0-100, higher = healthier
}

export interface AlertSummary {
  total: number;
  bySeverity: Record<string, number>;
  byCategory: Record<string, number>;
  duplicates: number;
  cooldowned: number;
}

export interface PerformanceMetrics {
  tickMs: number; // time to process one tick
  renderMs: number; // time to render one frame
  fps: number;
  memoryMB: number;
  entityCount: number;
}

export interface TelemetrySession {
  id: string;
  startedAt: number;
  snapshots: TelemetrySnapshot[];
  maxSnapshots: number;
}

// --- Telemetry Engine ---

export class TelemetryEngine {
  private session: TelemetrySession | null = null;
  private previousResources: Map<string, Map<string, number>> = new Map();
  private tickStart = 0;
  private lastTickMs = 0;
  private frameCount = 0;
  private lastFpsTime = 0;
  private currentFps = 60;

  constructor(private maxSnapshots: number = 10000) {}

  /** Start a new telemetry session */
  startSession(): string {
    this.session = {
      id: `session-${Date.now()}`,
      startedAt: Date.now(),
      snapshots: [],
      maxSnapshots: this.maxSnapshots,
    };
    this.lastFpsTime = performance.now();
    this.frameCount = 0;
    return this.session.id;
  }

  /** Check if telemetry is active */
  get isActive(): boolean {
    return this.session !== null;
  }

  /** Record FPS (call once per render frame) */
  recordFrame(): number {
    this.frameCount++;
    const now = performance.now();
    const elapsed = now - this.lastFpsTime;
    if (elapsed >= 1000) {
      this.currentFps = Math.round((this.frameCount * 1000) / elapsed);
      this.frameCount = 0;
      this.lastFpsTime = now;
    }
    return this.currentFps;
  }

  /** Begin timing a tick */
  beginTick(): void {
    this.tickStart = performance.now();
  }

  /** End timing a tick */
  endTick(): number {
    this.lastTickMs = performance.now() - this.tickStart;
    return this.lastTickMs;
  }

  /** Capture snapshot before tick (for delta tracking) */
  capturePreTick(state: SimulationState): void {
    for (const kingdom of Object.values(state.kingdoms)) {
      const prev = new Map<string, number>();
      for (const [key, value] of Object.entries(kingdom.resources)) {
        prev.set(key, value);
      }
      this.previousResources.set(kingdom.def.id, prev);
    }
  }

  /** Capture snapshot after tick and store */
  capturePostTick(state: SimulationState, renderMs: number = 0): void {
    if (!this.session) return;

    const tickMs = this.lastTickMs;

    const kingdoms = Object.values(state.kingdoms).map((kingdom) =>
      this.buildKingdomSnapshot(kingdom, state)
    );

    const alertSummary = this.buildAlertSummary(state.alerts);

    const snapshot: TelemetrySnapshot = {
      tick: state.tick,
      day: Math.floor(state.tick / 24),
      season: this.getSeason(state.tick),
      year: Math.floor(Math.floor(state.tick / 24) / 365),
      kingdoms,
      alerts: alertSummary,
      performance: {
        tickMs,
        renderMs,
        fps: this.currentFps,
        memoryMB: typeof performance !== 'undefined' && (performance as any).memory
          ? Math.round((performance as any).memory.usedJSHeapSize / 1048576)
          : 0,
        entityCount:
          Object.values(state.armies).length +
          Object.values(state.kingdoms).reduce(
            (sum, k) => sum + Object.values(k.buildings).length,
            0
          ),
      },
    };

    this.session.snapshots.push(snapshot);

    // Trim old snapshots
    if (this.session.snapshots.length > this.maxSnapshots) {
      this.session.snapshots = this.session.snapshots.slice(-this.maxSnapshots);
    }
  }

  /** Get current session data for export */
  getSession(): TelemetrySession | null {
    return this.session;
  }

  /** Export session as JSON string */
  exportJSON(): string {
    if (!this.session) return '{}';
    return JSON.stringify(this.session, null, 2);
  }

  /** Export session as CSV */
  exportCSV(): string {
    if (!this.session || this.session.snapshots.length === 0) return '';

    const headers = [
      'tick',
      'day',
      'season',
      'year',
      'kingdomId',
      'kingdomName',
      'population',
      'resourceId',
      'resourceValue',
      'resourceDelta',
      'ratePerDay',
      'economyBalanceScore',
      'foodDaysRemaining',
      'waterDaysRemaining',
      'militaryStrength',
      'morale',
      'tickMs',
      'renderMs',
      'fps',
    ];

    const rows = [headers.join(',')];

    for (const snap of this.session.snapshots) {
      for (const kingdom of snap.kingdoms) {
        for (const delta of kingdom.resourceDeltas) {
          rows.push([
            snap.tick,
            snap.day,
            snap.season,
            snap.year,
            kingdom.id,
            kingdom.name.replace(/,/g, ';'),
            kingdom.population,
            delta.resourceId,
            delta.current,
            delta.delta,
            delta.ratePerDay,
            kingdom.economyHealth.balanceScore,
            kingdom.foodDaysRemaining,
            kingdom.waterDaysRemaining,
            kingdom.militaryStrength,
            kingdom.morale,
            snap.performance.tickMs,
            snap.performance.renderMs,
            snap.performance.fps,
          ].join(','));
        }
      }
    }

    return rows.join('\n');
  }

  /** Get balance analysis from collected data */
  getBalanceAnalysis(): BalanceAnalysis {
    if (!this.session || this.session.snapshots.length < 24) {
      return { warnings: [], recommendations: [], dataPoints: 0 };
    }

    const warnings: string[] = [];
    const recommendations: string[] = [];
    const snapshots = this.session.snapshots;
    const first = snapshots[0];
    const last = snapshots[snapshots.length - 1];

    // Check for runaway resources
    for (const kingdom of last.kingdoms) {
      for (const delta of kingdom.resourceDeltas) {
        // If any resource grew by more than 1000x from first to last snapshot
        const firstKingdom = first.kingdoms.find((k) => k.id === kingdom.id);
        if (firstKingdom) {
          const firstValue = firstKingdom.resources[delta.resourceId] || 0;
          if (firstValue > 0 && delta.current > firstValue * 1000) {
            warnings.push(
              `RUNAWAY: ${kingdom.name} ${delta.resourceId} grew ${Math.round(delta.current / firstValue)}x in ${last.day - first.day} days`
            );
          }
        }

        // If production rate exceeds consumption by 10x consistently
        if (
          Math.abs(delta.ratePerDay) > 10000 &&
          delta.resourceId !== 'gold'
        ) {
          warnings.push(
            `EXCESSIVE RATE: ${kingdom.name} ${delta.resourceId} at ${delta.ratePerDay.toFixed(1)}/day`
          );
        }
      }

      // Check economy health
      if (kingdom.economyHealth.balanceScore < 20) {
        warnings.push(
          `CRITICAL ECONOMY: ${kingdom.name} balance score ${kingdom.economyHealth.balanceScore}/100`
        );
        recommendations.push(
          `Review production/consumption ratios for ${kingdom.name}`
        );
      }

      // Check food/water sustainability
      if (kingdom.foodDaysRemaining < 7 && kingdom.foodDaysRemaining > 0) {
        warnings.push(
          `FOOD CRISIS: ${kingdom.name} has ${kingdom.foodDaysRemaining.toFixed(1)} days of food`
        );
      }

      if (kingdom.waterDaysRemaining < 7 && kingdom.waterDaysRemaining > 0) {
        warnings.push(
          `WATER CRISIS: ${kingdom.name} has ${kingdom.waterDaysRemaining.toFixed(1)} days of water`
        );
      }
    }

    // Check alert spam
    const avgAlerts =
      this.session.snapshots.reduce((sum, s) => sum + s.alerts.total, 0) /
      this.session.snapshots.length;
    if (avgAlerts > 50) {
      warnings.push(`ALERT FLOOD: Average ${avgAlerts.toFixed(1)} alerts per tick`);
      recommendations.push('Enable alert deduplication and cooldowns');
    }

    // Check performance
    const avgTickMs =
      this.session.snapshots.reduce((sum, s) => sum + s.performance.tickMs, 0) /
      this.session.snapshots.length;
    if (avgTickMs > 16) {
      warnings.push(
        `PERFORMANCE: Average tick time ${avgTickMs.toFixed(2)}ms (target: <16ms)`
      );
    }

    return {
      warnings,
      recommendations,
      dataPoints: this.session.snapshots.length,
    };
  }

  // --- Private helpers ---

  private buildKingdomSnapshot(
    kingdom: KingdomState,
    state: SimulationState
  ): KingdomSnapshot {
    const prevResources = this.previousResources.get(kingdom.def.id) || new Map();

    const resourceDeltas: ResourceDelta[] = [];
    for (const [key, value] of Object.entries(kingdom.resources)) {
      const previous = prevResources.get(key) || 0;
      const delta = value - previous;
      resourceDeltas.push({
        tick: state.tick,
        kingdomId: kingdom.def.id,
        resourceId: key,
        previous,
        current: value,
        delta,
        ratePerDay: delta * 24, // ticks per day
      });
    }

    const buildings = kingdom.buildings.map((b) => ({
      id: b.id,
      type: b.type,
      level: b.level,
      health: b.overallCondition,
      production: b.productionRate as Record<string, number>,
      workforce: b.workers,
    }));

    const kingdomArmies = Object.values(state.armies).filter(
      (a) => a.kingdomId === kingdom.def.id
    );

    const armies = kingdomArmies.map((a) => ({
      id: a.id,
      name: a.name,
      totalStrength: a.composition.reduce((sum, c) => sum + c.count, 0),
      morale: a.morale,
      fatigue: a.fatigue,
      supplyDaysRemaining: a.supplyDaysRemaining,
      position: { x: a.position.x, y: a.position.y },
      status: a.destination ? 'moving' : 'idle',
    }));

    const foodTotal =
      (kingdom.resources.grain || 0) +
      (kingdom.resources.bread || 0) +
      (kingdom.resources.fish || 0) +
      (kingdom.resources.preserved_fish || 0);

    const waterTotal =
      (kingdom.resources.water || 0) + (kingdom.resources.purified_water || 0);

    const foodConsumptionPerDay = kingdom.population * 0.3;
    const waterConsumptionPerDay = kingdom.population * 0.5;

    const economyHealth: EconomyHealth = {
      foodSurplus:
        (resourceDeltas.find((d) => d.resourceId === 'grain')?.ratePerDay ?? 0) -
        foodConsumptionPerDay,
      waterSurplus:
        (resourceDeltas.find((d) => d.resourceId === 'water')?.ratePerDay ?? 0) -
        waterConsumptionPerDay,
      goldSurplus:
        resourceDeltas.find((d) => d.resourceId === 'gold')?.ratePerDay ?? 0,
      productionRate: resourceDeltas.reduce(
        (sum, d) => sum + Math.max(0, d.ratePerDay),
        0
      ),
      consumptionRate: resourceDeltas.reduce(
        (sum, d) => sum + Math.max(0, -d.ratePerDay),
        0
      ),
      growthRate: 0, // calculated from population changes
      balanceScore: this.calculateBalanceScore(kingdom, foodTotal, waterTotal),
    };

    return {
      id: kingdom.def.id,
      name: kingdom.def.name,
      population: kingdom.population,
      resources: kingdom.resources,
      resourceDeltas,
      buildings,
      armies,
      economyHealth,
      militaryStrength: armies.reduce((sum, a) => sum + a.totalStrength, 0),
      // KingdomState has no morale field; use stability as the morale proxy.
      // (Previously hardcoded to 50, which made the morale-collapse check
      // in the balance analyzer permanently dead.)
      morale: kingdom.stability,
      foodDaysRemaining:
        foodConsumptionPerDay > 0 ? foodTotal / foodConsumptionPerDay : Infinity,
      waterDaysRemaining:
        waterConsumptionPerDay > 0 ? waterTotal / waterConsumptionPerDay : Infinity,
    };
  }

  private calculateBalanceScore(
    kingdom: KingdomState,
    foodTotal: number,
    waterTotal: number
  ): number {
    let score = 100;

    // Penalize deficits
    const foodDays = foodTotal / (kingdom.population * 0.3 || 1);
    const waterDays = waterTotal / (kingdom.population * 0.5 || 1);

    if (foodDays < 1) score -= 40;
    else if (foodDays < 7) score -= 20;
    else if (foodDays < 30) score -= 5;

    if (waterDays < 1) score -= 40;
    else if (waterDays < 7) score -= 20;
    else if (waterDays < 30) score -= 5;

    // Penalize low stability (proxy for morale)
    if (kingdom.stability < 20) score -= 20;
    else if (kingdom.stability < 40) score -= 10;

    // Penalize overpopulation relative to production
    const totalProduction = Object.values(kingdom.resources).reduce(
      (sum, v) => sum + v,
      0
    );
    if (kingdom.population > 0 && totalProduction / kingdom.population < 5) {
      score -= 15;
    }

    return Math.max(0, Math.min(100, score));
  }

  private buildAlertSummary(alerts: Alert[]): AlertSummary {
    const bySeverity: Record<string, number> = {};
    const byCategory: Record<string, number> = {};

    for (const alert of alerts) {
      bySeverity[alert.priority] = (bySeverity[alert.priority] || 0) + 1;
      byCategory[alert.category] = (byCategory[alert.category] || 0) + 1;
    }

    return {
      total: alerts.length,
      bySeverity,
      byCategory,
      duplicates: 0, // tracked by alert dedup system
      cooldowned: 0,
    };
  }

  private getSeason(tick: number): string {
    const day = Math.floor(tick / 24);
    const dayInYear = day % 365;
    if (dayInYear < 91) return 'Spring';
    if (dayInYear < 182) return 'Summer';
    if (dayInYear < 273) return 'Autumn';
    return 'Winter';
  }
}

export interface BalanceAnalysis {
  warnings: string[];
  recommendations: string[];
  dataPoints: number;
}

// --- Singleton instance ---
export const telemetryEngine = new TelemetryEngine();