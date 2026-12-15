// ============================================================
// Empire Quest - Kingdom Status Engine
// ============================================================
// Tracks and updates kingdom status each tick: loyalty,
// stability, control, corruption, threat level, buffs/debuffs.
// ============================================================

import type { SimulationState, KingdomState, ArmyState } from '../types';
import type { KingdomStatus, KingdomBuff, KingdomDebuff, StatusDelta, StatusEvent } from '../types/kingdomStatus';

// --- Constants ---

/** Thresholds for threat level calculation */
const THREAT_THRESHOLDS = {
  low: { armyCount: 0, loyaltyBelow: 80, corruptionBelow: 30 },
  medium: { armyCount: 1, loyaltyBelow: 60, corruptionBelow: 50 },
  high: { armyCount: 2, loyaltyBelow: 40, corruptionBelow: 70 },
  critical: { armyCount: 3, loyaltyBelow: 20, corruptionBelow: 90 },
};

/** Natural decay / growth rates per tick */
const NATURAL_RATES = {
  loyaltyDecay: 0.005,       // slow natural drift downward
  stabilityDecay: 0.003,     // very slow natural drift
  controlDecay: 0.004,       // slow natural drift
  corruptionGrowth: 0.002,   // very slow natural growth
};

/** Impact multipliers for various conditions */
const IMPACT = {
  foodShortageLoyaltyDrop: 0.3,      // per tick when food is critically low
  highCorruptionLoyaltyDrop: 0.05,   // per tick when corruption > 60
  militaryLossStabilityDrop: 0.1,    // per tick when armies are losing
  armyFarFromCapitalControlDrop: 0.02, // per tick per distant army
  tradeWithoutOversightCorruption: 0.05, // per tick when trading without oversight
  plagueStabilityDrop: 0.2,          // per tick during plague
  riotStabilityDrop: 0.15,           // per tick during riots
  rebellionControlDrop: 0.25,        // per tick during rebellion
};

/** Capital positions per kingdom (approximate, matches engine initialization) */
const CAPITAL_POSITIONS: Record<string, { x: number; y: number }> = {};

/** Distance threshold (map units) for "army far from capital" */
const FAR_FROM_CAPITAL_THRESHOLD = 300;

// --- Buff / Debuff Catalog ---

const KNOWN_BUFFS: KingdomBuff[] = [
  {
    id: 'blessed_harvest',
    name: 'Blessed Harvest',
    durationDays: 30,
    effects: { foodProduction: 0.15, morale: 0.1 },
  },
  {
    id: 'golden_age',
    name: 'Golden Age',
    durationDays: 60,
    effects: { loyalty: 0.1, stability: 0.05, corruption: -0.05 },
  },
  {
    id: 'military_victory',
    name: 'Military Victory',
    durationDays: 14,
    effects: { morale: 0.15, loyalty: 0.08, control: 0.05 },
  },
  {
    id: 'trade_prosperity',
    name: 'Trade Prosperity',
    durationDays: 21,
    effects: { goldIncome: 0.1, stability: 0.03 },
  },
  {
    id: 'divine_favor',
    name: 'Divine Favor',
    durationDays: 45,
    effects: { stability: 0.08, loyalty: 0.05 },
  },
];

const KNOWN_DEBUFFS: KingdomDebuff[] = [
  {
    id: 'famine',
    name: 'Famine',
    durationDays: 30,
    effects: { loyalty: -0.1, stability: -0.05, foodProduction: -0.2 },
  },
  {
    id: 'plague',
    name: 'Plague',
    durationDays: 40,
    effects: { stability: -0.1, loyalty: -0.05, morale: -0.1 },
  },
  {
    id: 'rebellion',
    name: 'Rebellion',
    durationDays: 60,
    effects: { control: -0.15, stability: -0.1, loyalty: -0.08 },
  },
  {
    id: 'economic_crisis',
    name: 'Economic Crisis',
    durationDays: 25,
    effects: { loyalty: -0.08, stability: -0.05 },
  },
  {
    id: 'border_invasion',
    name: 'Border Invasion',
    durationDays: 20,
    effects: { control: -0.1, stability: -0.08, morale: -0.1 },
  },
];

// --- Initialization ---

/** Create a default kingdom status for a new kingdom. */
export function createKingdomStatus(): KingdomStatus {
  return {
    loyalty: 70,
    stability: 65,
    control: 70,
    corruption: 15,
    threats: 'low',
    activeBuffs: [],
    activeDebuffs: [],
  };
}

/** Ensure a kingdom has a status object; attach one if missing. */
export function ensureKingdomStatus(kingdom: KingdomState, status: KingdomStatus): void {
  // We store status on the kingdom object as a non-typed extension
  // since we cannot modify the existing KingdomState interface.
  (kingdom as KingdomState & { kingdomStatus?: KingdomStatus }).kingdomStatus = status;
}

/** Get or create the kingdom status for a kingdom. */
export function getKingdomStatus(kingdom: KingdomState): KingdomStatus {
  const ext = kingdom as KingdomState & { kingdomStatus?: KingdomStatus };
  if (!ext.kingdomStatus) {
    ext.kingdomStatus = createKingdomStatus();
  }
  return ext.kingdomStatus;
}

// --- Core Tick Logic ---

/** Process kingdom status for all kingdoms each simulation tick. */
export function processKingdomStatus(state: SimulationState): void {
  // Pre-compute capital positions
  Object.entries(state.kingdoms).forEach(([kingdomId, kingdom]) => {
    if (!CAPITAL_POSITIONS[kingdomId]) {
      // Derive capital from vault position or default
      const capitalVault = Object.values(state.vaults).find(
        v => v.kingdomId === kingdomId && v.type === 'capital_treasury'
      );
      CAPITAL_POSITIONS[kingdomId] = capitalVault?.position ?? { x: 400, y: 400 };
    }
  });

  Object.values(state.kingdoms).forEach(kingdom => {
    const status = getKingdomStatus(kingdom);
    const delta = calculateStatusDelta(state, kingdom, status);

    // Apply deltas
    status.loyalty = clamp(status.loyalty + delta.loyalty, 0, 100);
    status.stability = clamp(status.stability + delta.stability, 0, 100);
    status.control = clamp(status.control + delta.control, 0, 100);
    status.corruption = clamp(status.corruption + delta.corruption, 0, 100);

    // Tick down buff/debuff durations (convert days to ticks)
    const ticksPerDay = state.config.ticksPerDay;
    tickDownEffects(status.activeBuffs, ticksPerDay);
    tickDownEffects(status.activeDebuffs, ticksPerDay);

    // Recalculate threat level
    status.threats = calculateThreatLevel(state, kingdom, status);

    // Sync back to kingdom state fields (legacy compatibility)
    kingdom.loyalty = status.loyalty;
    kingdom.stability = status.stability;
    kingdom.corruption = status.corruption;
  });
}

/** Calculate the per-tick delta for all status metrics. */
function calculateStatusDelta(
  state: SimulationState,
  kingdom: KingdomState,
  status: KingdomStatus
): StatusDelta {
  const delta: StatusDelta = {
    loyalty: 0,
    stability: 0,
    control: 0,
    corruption: 0,
  };

  // --- Natural drift ---
  delta.loyalty -= NATURAL_RATES.loyaltyDecay;
  delta.stability -= NATURAL_RATES.stabilityDecay;
  delta.control -= NATURAL_RATES.controlDecay;
  delta.corruption += NATURAL_RATES.corruptionGrowth;

  // --- Food shortage impact on loyalty ---
  const foodTotal =
    (kingdom.resources.grain || 0) +
    (kingdom.resources.bread || 0) +
    (kingdom.resources.fish || 0) +
    (kingdom.resources.preserved_fish || 0);
  const dailyFoodNeed = kingdom.population * 0.3;
  const foodDays = dailyFoodNeed > 0 ? foodTotal / dailyFoodNeed : 999;

  if (foodDays < 3) {
    delta.loyalty -= IMPACT.foodShortageLoyaltyDrop;
    delta.stability -= 0.05;
  } else if (foodDays < 7) {
    delta.loyalty -= IMPACT.foodShortageLoyaltyDrop * 0.3;
  }

  // --- High corruption erodes loyalty ---
  if (status.corruption > 60) {
    delta.loyalty -= IMPACT.highCorruptionLoyaltyDrop * ((status.corruption - 60) / 40);
  }

  // --- Military losses impact ---
  const kingdomArmies = Object.values(state.armies).filter(a => a.kingdomId === kingdom.def.id);
  const losingArmies = kingdomArmies.filter(a => a.morale < 30 || a.combatReadiness < 20);
  if (losingArmies.length > 0) {
    delta.stability -= IMPACT.militaryLossStabilityDrop * losingArmies.length;
    delta.loyalty -= 0.02 * losingArmies.length;
  }

  // --- Army distance from capital impacts control ---
  const capital = CAPITAL_POSITIONS[kingdom.def.id];
  if (capital) {
    kingdomArmies.forEach(army => {
      const dist = Math.sqrt(
        (army.position.x - capital.x) ** 2 + (army.position.y - capital.y) ** 2
      );
      if (dist > FAR_FROM_CAPITAL_THRESHOLD) {
        const distanceFactor = (dist - FAR_FROM_CAPITAL_THRESHOLD) / FAR_FROM_CAPITAL_THRESHOLD;
        delta.control -= IMPACT.armyFarFromCapitalControlDrop * Math.min(distanceFactor, 2);
      }
    });
  }

  // --- Trade without oversight increases corruption ---
  const tradeDeals = Object.values(state.diplomaticRelations)
    .filter(rel =>
      (rel.kingdomA === kingdom.def.id || rel.kingdomB === kingdom.def.id) &&
      rel.pacts.some(p => p.active)
    );
  const antiCorruptionPolicy = state.nationalPolicies[kingdom.def.id]?.antiCorruption ?? 50;
  if (tradeDeals.length > 0 && antiCorruptionPolicy < 40) {
    delta.corruption += IMPACT.tradeWithoutOversightCorruption * (1 - antiCorruptionPolicy / 50);
  }

  // --- Apply buff/debuff effects ---
  status.activeBuffs.forEach(buff => {
    applyEffectDelta(delta, buff.effects);
  });
  status.activeDebuffs.forEach(debuff => {
    applyEffectDelta(delta, debuff.effects);
  });

  return delta;
}

/** Apply an effect map to a delta object. */
function applyEffectDelta(delta: StatusDelta, effects: Record<string, number>): void {
  Object.entries(effects).forEach(([key, value]) => {
    switch (key) {
      case 'loyalty':
        delta.loyalty += value;
        break;
      case 'stability':
        delta.stability += value;
        break;
      case 'control':
        delta.control += value;
        break;
      case 'corruption':
        delta.corruption += value;
        break;
      // Other effects (foodProduction, morale, etc.) are consumed by
      // their respective subsystems; we ignore them here.
    }
  });
}

/** Tick down durations on a list of buffs or debuffs. */
function tickDownEffects(items: (KingdomBuff | KingdomDebuff)[], ticksPerDay: number): void {
  for (let i = items.length - 1; i >= 0; i--) {
    items[i].durationDays -= 1 / ticksPerDay;
    if (items[i].durationDays <= 0) {
      items.splice(i, 1);
    }
  }
}

// --- Threat Level ---

/** Recalculate the threat level based on current conditions. */
function calculateThreatLevel(
  _state: SimulationState,
  kingdom: KingdomState,
  status: KingdomStatus
): KingdomStatus['threats'] {
  const armyCount = Object.values(_state.armies).filter(a => a.kingdomId === kingdom.def.id).length;
  const hostileArmies = Object.values(_state.armies).filter(
    a => a.kingdomId !== kingdom.def.id && a.currentOrder !== 'idle'
  ).length;

  let score = 0;

  // Low loyalty increases threat
  if (status.loyalty < THREAT_THRESHOLDS.critical.loyaltyBelow) score += 4;
  else if (status.loyalty < THREAT_THRESHOLDS.high.loyaltyBelow) score += 3;
  else if (status.loyalty < THREAT_THRESHOLDS.medium.loyaltyBelow) score += 2;

  // High corruption increases threat
  if (status.corruption > 80) score += 2;
  else if (status.corruption > 60) score += 1;

  // Low stability increases threat
  if (status.stability < 30) score += 2;
  else if (status.stability < 50) score += 1;

  // Active debuffs increase threat
  score += status.activeDebuffs.length;

  // Hostile armies nearby
  score += Math.min(hostileArmies, 3);

  if (score >= 7) return 'critical';
  if (score >= 4) return 'high';
  if (score >= 2) return 'medium';
  return 'low';
}

// --- Event-Driven Buffs / Debuffs ---

/** Add a buff to a kingdom's status. */
export function addBuff(kingdom: KingdomState, buff: KingdomBuff): void {
  const status = getKingdomStatus(kingdom);
  // Remove existing buff with same id if present
  status.activeBuffs = status.activeBuffs.filter(b => b.id !== buff.id);
  status.activeBuffs.push({ ...buff });
}

/** Add a debuff to a kingdom's status. */
export function addDebuff(kingdom: KingdomState, debuff: KingdomDebuff): void {
  const status = getKingdomStatus(kingdom);
  status.activeDebuffs = status.activeDebuffs.filter(d => d.id !== debuff.id);
  status.activeDebuffs.push({ ...debuff });
}

/** Remove a buff by id. */
export function removeBuff(kingdom: KingdomState, buffId: string): void {
  const status = getKingdomStatus(kingdom);
  status.activeBuffs = status.activeBuffs.filter(b => b.id !== buffId);
}

/** Remove a debuff by id. */
export function removeDebuff(kingdom: KingdomState, debuffId: string): void {
  const status = getKingdomStatus(kingdom);
  status.activeDebuffs = status.activeDebuffs.filter(d => d.id !== debuffId);
}

/** Get a known buff by id. */
export function getKnownBuff(id: string): KingdomBuff | undefined {
  return KNOWN_BUFFS.find(b => b.id === id);
}

/** Get a known debuff by id. */
export function getKnownDebuff(id: string): KingdomDebuff | undefined {
  return KNOWN_DEBUFFS.find(d => d.id === id);
}

/** List all known buffs. */
export function listKnownBuffs(): ReadonlyArray<KingdomBuff> {
  return KNOWN_BUFFS;
}

/** List all known debuffs. */
export function listKnownDebuffs(): ReadonlyArray<KingdomDebuff> {
  return KNOWN_DEBUFFS;
}

/** Generate a random status event (for event-driven gameplay). */
export function generateRandomStatusEvent(
  tick: number,
  rng: () => number
): StatusEvent | null {
  // 2% chance per day of a status event
  if (rng() > 0.02) return null;

  const isBuff = rng() > 0.4; // 60% chance of debuff (harder game)
  const pool = isBuff ? KNOWN_BUFFS : KNOWN_DEBUFFS;
  const template = pool[Math.floor(rng() * pool.length)];

  return {
    type: isBuff ? 'buff' : 'debuff',
    name: template.name,
    durationDays: template.durationDays,
    effects: { ...template.effects },
  };
}

// --- Utility ---

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}