// ============================================================
// Empire Quest - Physical Convoy System Types
// ============================================================
// Distinct from the legacy physicalEconomy Convoy; these types
// model checkpoint-based trade routes with escort squads and
// ambush mechanics for the Physical Convoy UI panel.
// ============================================================

import type { Position, ResourceType } from './index';

// --- Route Definition ---

export interface ConvoyCheckpoint {
  name: string;
  position: Position;
  etaMinutes: number;
  status: 'pending' | 'departed' | 'in_transit' | 'arrived' | 'ambushed' | 'completed';
}

export interface ConvoyRoute {
  id: string;
  name: string;
  origin: string; // settlement name
  destination: string;
  checkpoints: ConvoyCheckpoint[];
  totalDistance: number;
  estimatedTimeMinutes: number;
  ambushRisk: 'low' | 'medium' | 'high';
  enemyPresence: number; // enemy troop count nearby
}

// --- Cargo ---

export interface ConvoyCargo {
  resourceId: string;
  amount: number;
  maxCapacity: number;
}

// --- Escort Squad ---

export interface ConvoyEscort {
  strength: number;
  infantry: number;
  archers: number;
  cavalry: number;
  morale: number;
}

// --- Convoy Instance ---

export interface Convoy {
  id: string;
  routeId: string;
  cargo: ConvoyCargo;
  escort: ConvoyEscort;
  currentPosition: Position;
  currentCheckpointIndex: number;
  elapsedMinutes: number;
  status: 'queued' | 'moving' | 'stopped' | 'ambushed' | 'delivered' | 'lost';
  departureTick: number;
}

// --- Ambush Event ---

export interface AmbushEvent {
  tick: number;
  checkpointName: string;
  enemyStrength: number;
  escortStrength: number;
  outcome: 'victory' | 'defeat' | 'retreat';
  cargoLost: number;
  escortLosses: { infantry: number; archers: number; cavalry: number };
  moraleImpact: number;
}

// --- Convoy State (engine-level store) ---

export interface ConvoySystemState {
  routes: Record<string, ConvoyRoute>;
  convoys: Record<string, Convoy>;
  ambushLog: AmbushEvent[];
}

// --- Creation Parameters ---

export interface CreateConvoyParams {
  routeId: string;
  cargo: ConvoyCargo;
  escort: Omit<ConvoyEscort, 'strength'>; // strength is derived
}

export interface CreateRouteParams {
  id: string;
  name: string;
  origin: string;
  destination: string;
  checkpoints: Omit<ConvoyCheckpoint, 'status'>[];
  ambushRisk: 'low' | 'medium' | 'high';
  enemyPresence: number;
}