// ============================================================
// Empire Quest - Physical Convoy Simulation Engine
// ============================================================
// Manages checkpoint-based trade routes, escort combat, and
// ambush resolution. Designed to integrate with the existing
// SimulationState.convoy map and the ConvoyPanel UI.
// ============================================================

import type {
  Convoy,
  ConvoyRoute,
  ConvoyCheckpoint,
  ConvoyCargo,
  ConvoyEscort,
  AmbushEvent,
  ConvoySystemState,
  CreateConvoyParams,
  CreateRouteParams,
} from '../types/convoy';
import type { Position, ResourceType } from '../types';

// --- Seeded RNG (shared with engine.ts) ---
function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// --- Internal State ---

const state: ConvoySystemState = {
  routes: {},
  convoys: {},
  ambushLog: [],
};

// --- Utility ---

function lerpPosition(from: Position, to: Position, t: number): Position {
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
  };
}

function distance(a: Position, b: Position): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function generateId(): string {
  return `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// --- Route Management ---

/**
 * Register a new trade route between two settlements.
 * Checkpoints define waypoints along the route with ETAs in minutes.
 */
export function createRoute(params: CreateRouteParams): ConvoyRoute {
  const checkpoints: ConvoyCheckpoint[] = params.checkpoints.map(cp => ({
    ...cp,
    status: 'pending' as const,
  }));

  // Calculate total distance and estimated time from checkpoints
  let totalDistance = 0;
  let prevPos: Position | null = null;
  for (const cp of checkpoints) {
    if (prevPos) {
      totalDistance += distance(prevPos, cp.position);
    }
    prevPos = cp.position;
  }

  const estimatedTimeMinutes = checkpoints[checkpoints.length - 1]?.etaMinutes ?? 0;

  const route: ConvoyRoute = {
    id: params.id,
    name: params.name,
    origin: params.origin,
    destination: params.destination,
    checkpoints,
    totalDistance,
    estimatedTimeMinutes,
    ambushRisk: params.ambushRisk,
    enemyPresence: params.enemyPresence,
  };

  state.routes[route.id] = route;
  return route;
}

/** Get all registered routes. */
export function getConvoyRoutes(): ConvoyRoute[] {
  return Object.values(state.routes);
}

/** Get a single route by ID. */
export function getRoute(routeId: string): ConvoyRoute | undefined {
  return state.routes[routeId];
}

// --- Convoy Creation ---

/**
 * Calculate escort strength from squad composition.
 * Infantry: 1x, Archers: 1.2x, Cavalry: 1.5x
 */
function calculateEscortStrength(infantry: number, archers: number, cavalry: number): number {
  return Math.round(infantry * 1.0 + archers * 1.2 + cavalry * 1.5);
}

/**
 * Create a new convoy on a registered route.
 * The convoy starts at the first checkpoint and is in 'queued' status.
 */
export function createConvoy(params: CreateConvoyParams): Convoy | null {
  const route = state.routes[params.routeId];
  if (!route) {
    console.warn(`[ConvoyEngine] Route "${params.routeId}" not found`);
    return null;
  }

  if (route.checkpoints.length === 0) {
    console.warn(`[ConvoyEngine] Route "${params.routeId}" has no checkpoints`);
    return null;
  }

  const strength = calculateEscortStrength(
    params.escort.infantry,
    params.escort.archers,
    params.escort.cavalry,
  );

  const convoy: Convoy = {
    id: generateId(),
    routeId: params.routeId,
    cargo: { ...params.cargo },
    escort: {
      strength,
      infantry: params.escort.infantry,
      archers: params.escort.archers,
      cavalry: params.escort.cavalry,
      morale: params.escort.morale,
    },
    currentPosition: { ...route.checkpoints[0].position },
    currentCheckpointIndex: 0,
    elapsedMinutes: 0,
    status: 'queued',
    departureTick: 0,
  };

  state.convoys[convoy.id] = convoy;
  return convoy;
}

/**
 * Dispatch a queued convoy — transitions it to 'moving' and records departure tick.
 */
export function dispatchConvoy(convoyId: string, tick: number): boolean {
  const convoy = state.convoys[convoyId];
  if (!convoy || convoy.status !== 'queued') return false;

  convoy.status = 'moving';
  convoy.departureTick = tick;

  // Mark first checkpoint as departed
  const route = state.routes[convoy.routeId];
  if (route && route.checkpoints.length > 0) {
    route.checkpoints[0].status = 'departed';
  }

  return true;
}

// --- Ambush Resolution ---

/**
 * Determine if an ambush occurs this tick.
 * Risk scales with route ambushRisk and inversely with escort strength.
 */
function rollAmbush(route: ConvoyRoute, escort: ConvoyEscort, rng: () => number): boolean {
  const riskThresholds: Record<string, number> = {
    low: 0.03,
    medium: 0.08,
    high: 0.15,
  };

  const baseChance = riskThresholds[route.ambushRisk] ?? 0.05;

  // Weak escort increases risk
  const escortModifier = escort.strength < 30 ? 1.5 : escort.strength < 60 ? 1.2 : 0.8;

  // High enemy presence increases risk
  const enemyModifier = 1 + (route.enemyPresence / 200) * 0.5;

  const finalChance = baseChance * escortModifier * enemyModifier;

  return rng() < finalChance;
}

/**
 * Resolve combat between escort and ambushers.
 * Returns the outcome and cargo loss.
 */
function resolveAmbushCombat(
  escort: ConvoyEscort,
  enemyStrength: number,
  rng: () => number,
): {
  outcome: 'victory' | 'defeat' | 'retreat';
  cargoLostFraction: number;
  escortLosses: { infantry: number; archers: number; cavalry: number };
  moraleImpact: number;
} {
  // Combat calculation: escort strength * morale bonus vs enemy strength
  const moraleBonus = escort.morale / 100;
  const escortPower = escort.strength * (0.7 + moraleBonus * 0.6);
  const enemyPower = enemyStrength * (0.8 + rng() * 0.4);

  const ratio = escortPower / Math.max(1, enemyPower);
  let outcome: 'victory' | 'defeat' | 'retreat';
  let cargoLostFraction = 0;
  let moraleImpact = 0;

  // Calculate escort losses
  const totalTroops = escort.infantry + escort.archers + escort.cavalry;
  const lossFraction = Math.min(0.5, Math.max(0.05, (1 - ratio) * 0.3 + rng() * 0.1));
  const totalLosses = Math.max(0, Math.round(totalTroops * lossFraction));

  // Distribute losses proportionally
  const losses = { infantry: 0, archers: 0, cavalry: 0 };
  if (totalTroops > 0 && totalLosses > 0) {
    losses.infantry = Math.round(totalLosses * (escort.infantry / totalTroops));
    losses.archers = Math.round(totalLosses * (escort.archers / totalTroops));
    losses.cavalry = totalLosses - losses.infantry - losses.archers;
    losses.cavalry = Math.max(0, losses.cavalry);
  }

  if (ratio >= 1.3) {
    // Victory — escort overpowers ambushers
    outcome = 'victory';
    cargoLostFraction = 0;
    moraleImpact = 5; // morale boost
  } else if (ratio >= 0.7) {
    // Retreat — escort fights back but convoy retreats, partial cargo loss
    outcome = 'retreat';
    cargoLostFraction = 0.1 + rng() * 0.2; // 10-30% lost
    moraleImpact = -10;
  } else {
    // Defeat — escort overwhelmed, heavy cargo loss
    outcome = 'defeat';
    cargoLostFraction = 0.4 + rng() * 0.5; // 40-90% lost
    moraleImpact = -25;
  }

  return { outcome, cargoLostFraction, escortLosses: losses, moraleImpact };
}

// --- Convoy Tick Update ---

/**
 * Advance a single convoy by one tick.
 * Each tick = 1 in-game minute of travel time.
 */
export function updateConvoy(convoyId: string, tick: number): Convoy | null {
  const convoy = state.convoys[convoyId];
  if (!convoy) return null;

  // Only update moving convoys
  if (convoy.status !== 'moving') return convoy;

  const route = state.routes[convoy.routeId];
  if (!route) return convoy;

  const rng = mulberry32(tick + convoy.id.charCodeAt(4));

  // Advance elapsed time (1 tick = 1 minute)
  convoy.elapsedMinutes += 1;

  // --- Ambush Check ---
  if (route.ambushRisk !== 'low' && convoy.currentCheckpointIndex < route.checkpoints.length - 1) {
    if (rollAmbush(route, convoy.escort, rng)) {
      // Ambush triggered!
      const ambushEnemyStrength = Math.round(
        route.enemyPresence * (0.3 + rng() * 0.4)
      );

      const result = resolveAmbushCombat(convoy.escort, ambushEnemyStrength, rng);

      // Apply escort losses
      convoy.escort.infantry = Math.max(0, convoy.escort.infantry - result.escortLosses.infantry);
      convoy.escort.archers = Math.max(0, convoy.escort.archers - result.escortLosses.archers);
      convoy.escort.cavalry = Math.max(0, convoy.escort.cavalry - result.escortLosses.cavalry);
      convoy.escort.strength = calculateEscortStrength(
        convoy.escort.infantry,
        convoy.escort.archers,
        convoy.escort.cavalry,
      );
      convoy.escort.morale = Math.max(0, Math.min(100, convoy.escort.morale + result.moraleImpact));

      // Apply cargo loss
      const amountLost = Math.round(convoy.cargo.amount * result.cargoLostFraction);
      convoy.cargo.amount = Math.max(0, convoy.cargo.amount - amountLost);

      // Log the ambush
      const ambushEvent: AmbushEvent = {
        tick,
        checkpointName: route.checkpoints[convoy.currentCheckpointIndex]?.name ?? 'Unknown',
        enemyStrength: ambushEnemyStrength,
        escortStrength: convoy.escort.strength,
        outcome: result.outcome,
        cargoLost: amountLost,
        escortLosses: result.escortLosses,
        moraleImpact: result.moraleImpact,
      };
      state.ambushLog.push(ambushEvent);

      // Mark checkpoint as ambushed
      if (route.checkpoints[convoy.currentCheckpointIndex]) {
        route.checkpoints[convoy.currentCheckpointIndex].status = 'ambushed';
      }

      // Determine convoy fate
      if (result.outcome === 'defeat' && convoy.escort.strength < 5) {
        convoy.status = 'lost';
        convoy.cargo.amount = 0;
      } else if (result.outcome === 'retreat') {
        // Convoy stops briefly then resumes
        convoy.status = 'stopped';
        // Auto-resume after 2 ticks
        if (rng() > 0.5) {
          convoy.status = 'moving';
        }
      } else {
        // Victory — convoy continues
        convoy.status = 'moving';
      }

      return convoy;
    }
  }

  // --- Movement Progress ---
  const checkpoints = route.checkpoints;
  if (convoy.currentCheckpointIndex >= checkpoints.length - 1) {
    // Reached final destination
    convoy.status = 'delivered';
    convoy.currentPosition = checkpoints[checkpoints.length - 1].position;

    // Mark all checkpoints as completed
    checkpoints.forEach(cp => { cp.status = 'completed'; });

    return convoy;
  }

  // Calculate progress toward next checkpoint
  const currentCp = checkpoints[convoy.currentCheckpointIndex];
  const nextCp = checkpoints[convoy.currentCheckpointIndex + 1];

  if (!currentCp || !nextCp) return convoy;

  const segDistance = distance(currentCp.position, nextCp.position);
  const segEta = nextCp.etaMinutes - currentCp.etaMinutes;
  const minutesInSegment = convoy.elapsedMinutes - currentCp.etaMinutes;
  const progress = Math.min(1, Math.max(0, minutesInSegment / Math.max(1, segEta)));

  // Update position
  convoy.currentPosition = lerpPosition(currentCp.position, nextCp.position, progress);

  // Check if we reached the next checkpoint
  if (progress >= 1) {
    // Mark current checkpoint as arrived
    currentCp.status = 'arrived';
    convoy.currentCheckpointIndex += 1;

    // Mark new current checkpoint as in_transit
    if (checkpoints[convoy.currentCheckpointIndex]) {
      checkpoints[convoy.currentCheckpointIndex].status = 'in_transit';
    }

    // If this was the last checkpoint, delivery complete
    if (convoy.currentCheckpointIndex >= checkpoints.length - 1) {
      convoy.status = 'delivered';
      checkpoints.forEach(cp => { cp.status = 'completed'; });
    }
  }

  return convoy;
}

/**
 * Advance all active convoys by one tick.
 */
export function updateAllConvoys(tick: number): void {
  Object.keys(state.convoys).forEach(id => {
    updateConvoy(id, tick);
  });
}

// --- Delivery ---

/**
 * Called when a convoy reaches 'delivered' status.
 * Adds cargo to the destination settlement's resources.
 * This is a hook for integration with the main simulation.
 */
export function onDelivery(convoy: Convoy, destinationResources: Record<string, number>): void {
  if (convoy.status !== 'delivered') return;

  const resourceId = convoy.cargo.resourceId;
  destinationResources[resourceId] = (destinationResources[resourceId] || 0) + convoy.cargo.amount;
}

// --- Query Functions ---

/** Get all active (non-terminal) convoys. */
export function getActiveConvoys(): Convoy[] {
  return Object.values(state.convoys).filter(
    c => c.status === 'queued' || c.status === 'moving' || c.status === 'stopped',
  );
}

/** Get all convoys (including completed/lost). */
export function getAllConvoys(): Convoy[] {
  return Object.values(state.convoys);
}

/** Get a specific convoy. */
export function getConvoy(convoyId: string): Convoy | undefined {
  return state.convoys[convoyId];
}

/** Get all ambush events. */
export function getAmbushLog(): AmbushEvent[] {
  return state.ambushLog;
}

/** Get the route for a specific convoy. */
export function getConvoyRoute(convoy: Convoy): ConvoyRoute | undefined {
  return state.routes[convoy.routeId];
}

// --- Convoy Removal ---

/** Remove a completed or lost convoy from the system. */
export function removeConvoy(convoyId: string): boolean {
  if (state.convoys[convoyId]) {
    delete state.convoys[convoyId];
    return true;
  }
  return false;
}

/** Clear all delivered/lost convoys. */
export function cleanupConvoys(): number {
  let count = 0;
  Object.keys(state.convoys).forEach(id => {
    const c = state.convoys[id];
    if (c.status === 'delivered' || c.status === 'lost') {
      delete state.convoys[id];
      count++;
    }
  });
  return count;
}

// --- Reset (for testing / new game) ---

export function resetConvoySystem(): void {
  state.routes = {};
  state.convoys = {};
  state.ambushLog = [];
}

// --- Integration Helpers ---

/**
 * Format ETA in minutes to a human-readable string (e.g., "5m 12s").
 */
export function formatETA(minutes: number): string {
  const m = Math.floor(minutes);
  const s = Math.round((minutes - m) * 60);
  if (m === 0 && s === 0) return '0s';
  if (m === 0) return `${s}s`;
  if (s === 0) return `${m}m`;
  return `${m}m ${s}s`;
}

/**
 * Get the remaining ETA for a convoy in minutes.
 */
export function getRemainingETA(convoy: Convoy): number {
  const route = state.routes[convoy.routeId];
  if (!route) return 0;
  const remaining = route.estimatedTimeMinutes - convoy.elapsedMinutes;
  return Math.max(0, remaining);
}

/**
 * Get the progress percentage for a convoy (0-100).
 */
export function getConvoyProgress(convoy: Convoy): number {
  const route = state.routes[convoy.routeId];
  if (!route) return 0;
  return Math.min(100, Math.round((convoy.elapsedMinutes / route.estimatedTimeMinutes) * 100));
}

/**
 * Get the color for ambush risk.
 */
export function getAmbushRiskColor(risk: 'low' | 'medium' | 'high'): string {
  switch (risk) {
    case 'low': return '#4ade80'; // green-400
    case 'medium': return '#facc15'; // yellow-400
    case 'high': return '#f87171'; // red-400
  }
}

/**
 * Get the status color for a convoy.
 */
export function getConvoyStatusColor(status: Convoy['status']): string {
  switch (status) {
    case 'queued': return '#94a3b8'; // slate-400
    case 'moving': return '#60a5fa'; // blue-400
    case 'stopped': return '#fbbf24'; // amber-400
    case 'ambushed': return '#f87171'; // red-400
    case 'delivered': return '#4ade80'; // green-400
    case 'lost': return '#ef4444'; // red-500
  }
}