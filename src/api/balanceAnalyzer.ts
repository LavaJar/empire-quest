// ============================================================
// Empire Quest - Balance Analyzer
// ============================================================
// Auto-detects economy bugs, dead-end strategies, and broken
// systems by analyzing telemetry snapshots.
// ============================================================

import type { TelemetrySnapshot, KingdomSnapshot, ResourceDelta } from './telemetryEngine';

export interface BalanceIssue {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  category: string;
  kingdomId?: string;
  kingdomName?: string;
  description: string;
  tick: number;
  day: number;
  data: Record<string, any>;
  recommendation?: string;
}

export interface BalanceReport {
  tick: number;
  day: number;
  issues: BalanceIssue[];
  summary: {
    critical: number;
    warnings: number;
    info: number;
  };
  healthScore: number; // 0-100
}

export class BalanceAnalyzer {
  private issues: BalanceIssue[] = [];
  private previousSnapshots: TelemetrySnapshot[] = [];
  private readonly MAX_HISTORY = 100;

  /** Analyze a new snapshot and return any issues found */
  analyze(snapshot: TelemetrySnapshot): BalanceIssue[] {
    this.previousSnapshots.push(snapshot);
    if (this.previousSnapshots.length > this.MAX_HISTORY) {
      this.previousSnapshots.shift();
    }

    const newIssues: BalanceIssue[] = [];

    // Run all checks
    newIssues.push(...this.checkRunawayResources(snapshot));
    newIssues.push(...this.checkEconomyCollapse(snapshot));
    newIssues.push(...this.checkPopulationCrash(snapshot));
    newIssues.push(...this.checkMilitaryImbalance(snapshot));
    newIssues.push(...this.checkBuildingEfficiency(snapshot));
    newIssues.push(...this.checkResourceDeadlock(snapshot));
    newIssues.push(...this.checkMoraleCollapse(snapshot));
    newIssues.push(...this.checkAlertFlood(snapshot));

    // Store issues
    this.issues.push(...newIssues);

    // Trim old issues (keep last 500)
    if (this.issues.length > 500) {
      this.issues = this.issues.slice(-500);
    }

    return newIssues;
  }

  /** Get full balance report */
  getReport(): BalanceReport {
    const latest = this.previousSnapshots[this.previousSnapshots.length - 1];
    if (!latest) {
      return {
        tick: 0,
        day: 0,
        issues: [],
        summary: { critical: 0, warnings: 0, info: 0 },
        healthScore: 100,
      };
    }

    const critical = this.issues.filter((i) => i.severity === 'critical').length;
    const warnings = this.issues.filter((i) => i.severity === 'warning').length;
    const info = this.issues.filter((i) => i.severity === 'info').length;

    // Health score: start at 100, deduct for issues
    let healthScore = 100;
    healthScore -= critical * 15;
    healthScore -= warnings * 5;
    healthScore -= info * 1;
    healthScore = Math.max(0, Math.min(100, healthScore));

    return {
      tick: latest.tick,
      day: latest.day,
      issues: this.issues.slice(-50), // last 50 issues
      summary: { critical, warnings, info },
      healthScore,
    };
  }

  /** Clear all collected issues */
  clear(): void {
    this.issues = [];
    this.previousSnapshots = [];
  }

  // --- Check functions ---

  private checkRunawayResources(snapshot: TelemetrySnapshot): BalanceIssue[] {
    const issues: BalanceIssue[] = [];

    for (const kingdom of snapshot.kingdoms) {
      for (const delta of kingdom.resourceDeltas) {
        // Check if any resource grew by more than 10x per tick (should be ~1/24 of daily rate)
        const dailyRate = delta.ratePerDay;
        const currentValue = delta.current;

        // If production rate exceeds 10000/day for non-gold resources, flag it
        if (Math.abs(dailyRate) > 10000 && delta.resourceId !== 'gold') {
          issues.push({
            id: `runaway-${kingdom.id}-${delta.resourceId}-${snapshot.tick}`,
            severity: 'critical',
            category: 'runaway_resources',
            kingdomId: kingdom.id,
            kingdomName: kingdom.name,
            description: `${delta.resourceId} production rate of ${dailyRate.toFixed(1)}/day is excessive`,
            tick: snapshot.tick,
            day: snapshot.day,
            data: {
              resourceId: delta.resourceId,
              current: currentValue,
              ratePerDay: dailyRate,
              tickDelta: delta.delta,
            },
            recommendation: `Check production multipliers for ${delta.resourceId} in ${kingdom.name}`,
          });
        }

        // If a resource value exceeds 1 million, flag as potential overflow
        if (currentValue > 1000000) {
          issues.push({
            id: `overflow-${kingdom.id}-${delta.resourceId}-${snapshot.tick}`,
            severity: 'warning',
            category: 'resource_overflow',
            kingdomId: kingdom.id,
            kingdomName: kingdom.name,
            description: `${delta.resourceId} value of ${currentValue.toLocaleString()} may indicate overflow`,
            tick: snapshot.tick,
            day: snapshot.day,
            data: {
              resourceId: delta.resourceId,
              current: currentValue,
            },
            recommendation: `Review consumption and storage limits for ${delta.resourceId}`,
          });
        }
      }
    }

    return issues;
  }

  private checkEconomyCollapse(snapshot: TelemetrySnapshot): BalanceIssue[] {
    const issues: BalanceIssue[] = [];

    for (const kingdom of snapshot.kingdoms) {
      const { economyHealth } = kingdom;

      // Food crisis
      if (kingdom.foodDaysRemaining < 3 && kingdom.foodDaysRemaining > 0) {
        issues.push({
          id: `food-crisis-${kingdom.id}-${snapshot.tick}`,
          severity: 'critical',
          category: 'economy_collapse',
          kingdomId: kingdom.id,
          kingdomName: kingdom.name,
          description: `Only ${kingdom.foodDaysRemaining.toFixed(1)} days of food remaining`,
          tick: snapshot.tick,
          day: snapshot.day,
          data: {
            foodDaysRemaining: kingdom.foodDaysRemaining,
            foodSurplus: economyHealth.foodSurplus,
            population: kingdom.population,
          },
          recommendation: 'Increase food production or reduce population',
        });
      }

      // Water crisis
      if (kingdom.waterDaysRemaining < 3 && kingdom.waterDaysRemaining > 0) {
        issues.push({
          id: `water-crisis-${kingdom.id}-${snapshot.tick}`,
          severity: 'critical',
          category: 'economy_collapse',
          kingdomId: kingdom.id,
          kingdomName: kingdom.name,
          description: `Only ${kingdom.waterDaysRemaining.toFixed(1)} days of water remaining`,
          tick: snapshot.tick,
          day: snapshot.day,
          data: {
            waterDaysRemaining: kingdom.waterDaysRemaining,
            waterSurplus: economyHealth.waterSurplus,
            population: kingdom.population,
          },
          recommendation: 'Increase water production or reduce population',
        });
      }

      // Overall economy health critical
      if (economyHealth.balanceScore < 20) {
        issues.push({
          id: `economy-critical-${kingdom.id}-${snapshot.tick}`,
          severity: 'critical',
          category: 'economy_collapse',
          kingdomId: kingdom.id,
          kingdomName: kingdom.name,
          description: `Economy balance score is ${economyHealth.balanceScore}/100`,
          tick: snapshot.tick,
          day: snapshot.day,
          data: {
            balanceScore: economyHealth.balanceScore,
            foodSurplus: economyHealth.foodSurplus,
            waterSurplus: economyHealth.waterSurplus,
            goldSurplus: economyHealth.goldSurplus,
          },
          recommendation: 'Review all production and consumption rates',
        });
      }
    }

    return issues;
  }

  private checkPopulationCrash(snapshot: TelemetrySnapshot): BalanceIssue[] {
    const issues: BalanceIssue[] = [];

    // Need at least 2 snapshots to detect crashes
    if (this.previousSnapshots.length < 2) return issues;

    const prev = this.previousSnapshots[this.previousSnapshots.length - 2];
    const curr = snapshot;

    for (const currKingdom of curr.kingdoms) {
      const prevKingdom = prev.kingdoms.find((k) => k.id === currKingdom.id);
      if (!prevKingdom) continue;

      const popDelta = currKingdom.population - prevKingdom.population;
      const popChangePercent =
        prevKingdom.population > 0
          ? (popDelta / prevKingdom.population) * 100
          : 0;

      // Population dropped by more than 10% in one day
      if (popChangePercent < -10) {
        issues.push({
          id: `pop-crash-${currKingdom.id}-${snapshot.tick}`,
          severity: 'critical',
          category: 'population_crash',
          kingdomId: currKingdom.id,
          kingdomName: currKingdom.name,
          description: `Population dropped ${Math.abs(popChangePercent).toFixed(1)}% in one day`,
          tick: snapshot.tick,
          day: snapshot.day,
          data: {
            previousPopulation: prevKingdom.population,
            currentPopulation: currKingdom.population,
            change: popDelta,
            changePercent: popChangePercent,
          },
          recommendation: 'Check food/water availability and disease events',
        });
      }
    }

    return issues;
  }

  private checkMilitaryImbalance(snapshot: TelemetrySnapshot): BalanceIssue[] {
    const issues: BalanceIssue[] = [];

    for (const kingdom of snapshot.kingdoms) {
      // If military strength exceeds population, something is wrong
      if (
        kingdom.population > 0 &&
        kingdom.militaryStrength > kingdom.population * 0.5
      ) {
        issues.push({
          id: `mil-imbalance-${kingdom.id}-${snapshot.tick}`,
          severity: 'warning',
          category: 'military_imbalance',
          kingdomId: kingdom.id,
          kingdomName: kingdom.name,
          description: `Military (${kingdom.militaryStrength}) exceeds 50% of population (${kingdom.population})`,
          tick: snapshot.tick,
          day: snapshot.day,
          data: {
            militaryStrength: kingdom.militaryStrength,
            population: kingdom.population,
            ratio: kingdom.militaryStrength / kingdom.population,
          },
          recommendation: 'Review army recruitment limits',
        });
      }
    }

    return issues;
  }

  private checkBuildingEfficiency(snapshot: TelemetrySnapshot): BalanceIssue[] {
    const issues: BalanceIssue[] = [];

    for (const kingdom of snapshot.kingdoms) {
      for (const building of kingdom.buildings) {
        // If a building has workforce but zero production
        if (building.workforce > 0) {
          const totalProduction = Object.values(building.production).reduce(
            (sum, v) => sum + v,
            0
          );
          if (totalProduction === 0) {
            issues.push({
              id: `inefficient-${building.id}-${snapshot.tick}`,
              severity: 'info',
              category: 'building_efficiency',
              kingdomId: kingdom.id,
              kingdomName: kingdom.name,
              description: `Building ${building.type} has ${building.workforce} workers but zero production`,
              tick: snapshot.tick,
              day: snapshot.day,
              data: {
                buildingId: building.id,
                type: building.type,
                workforce: building.workforce,
                production: building.production,
              },
              recommendation: 'Check building production formulas and workforce assignments',
            });
          }
        }
      }
    }

    return issues;
  }

  private checkResourceDeadlock(snapshot: TelemetrySnapshot): BalanceIssue[] {
    const issues: BalanceIssue[] = [];

    for (const kingdom of snapshot.kingdoms) {
      // If all resources are zero or near-zero, the economy is dead
      const totalResources = Object.values(kingdom.resources).reduce(
        (sum, v) => sum + v,
        0
      );
      if (totalResources < 10 && kingdom.population > 0) {
        issues.push({
          id: `deadlock-${kingdom.id}-${snapshot.tick}`,
          severity: 'critical',
          category: 'resource_deadlock',
          kingdomId: kingdom.id,
          kingdomName: kingdom.name,
          description: `Total resources near zero (${totalResources}) with ${kingdom.population} population`,
          tick: snapshot.tick,
          day: snapshot.day,
          data: {
            totalResources,
            population: kingdom.population,
            resources: kingdom.resources,
          },
          recommendation: 'Emergency resource injection or population reduction needed',
        });
      }
    }

    return issues;
  }

  private checkMoraleCollapse(snapshot: TelemetrySnapshot): BalanceIssue[] {
    const issues: BalanceIssue[] = [];

    for (const kingdom of snapshot.kingdoms) {
      if (kingdom.morale < 15) {
        issues.push({
          id: `morale-collapse-${kingdom.id}-${snapshot.tick}`,
          severity: 'warning',
          category: 'morale_collapse',
          kingdomId: kingdom.id,
          kingdomName: kingdom.name,
          description: `Morale critically low at ${kingdom.morale}%`,
          tick: snapshot.tick,
          day: snapshot.day,
          data: {
            morale: kingdom.morale,
          },
          recommendation: 'Invest in morale-boosting buildings or events',
        });
      }
    }

    return issues;
  }

  private checkAlertFlood(snapshot: TelemetrySnapshot): BalanceIssue[] {
    const issues: BalanceIssue[] = [];

    if (snapshot.alerts.total > 100) {
      issues.push({
        id: `alert-flood-${snapshot.tick}`,
        severity: 'warning',
        category: 'alert_flood',
        description: `Alert count of ${snapshot.alerts.total} may overwhelm the player`,
        tick: snapshot.tick,
        day: snapshot.day,
        data: {
          total: snapshot.alerts.total,
          bySeverity: snapshot.alerts.bySeverity,
          byCategory: snapshot.alerts.byCategory,
        },
        recommendation: 'Enable alert deduplication and prioritize critical alerts',
      });
    }

    return issues;
  }
}

// --- Singleton instance ---
export const balanceAnalyzer = new BalanceAnalyzer();