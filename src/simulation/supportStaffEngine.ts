// ============================================================
// Empire Quest - Support Staff Engine
// ============================================================
// Calculate support staff effects on army performance. More
// medics = fewer casualties. More cooks = less food consumed.
// More engineers = faster building/repair. More scouts = better
// visibility. Apply as modifiers during combat and movement.
// ============================================================

import type { SupportStaff, SupportStaffEffects } from '../types/supportStaff';
import { DEFAULT_SUPPORT_STAFF } from '../types/supportStaff';

// --- Constants ---

/** Maximum effect per staff category (diminishing returns). */
const MAX_EFFECTS = {
  moraleBonus: 20,           // max morale bonus percentage
  casualtyReduction: 0.5,    // max 50% casualty reduction
  healRate: 5,              // max wounded healed per tick
  foodEfficiencyMin: 0.5,    // min food multiplier (50% of normal)
  armorRepairRate: 2,        // max equipment condition restored per tick
  movementSpeedBonus: 0.3,   // max 30% speed bonus
  visibilityBonus: 30,       // max visibility bonus percentage
};

/** Base effect per staff member (before diminishing returns). */
const BASE_EFFECTS = {
  officers: { moraleBonus: 4, visibilityBonus: 2 },
  medics: { casualtyReduction: 0.08, healRate: 1.5 },
  nurses: { healRate: 1, casualtyReduction: 0.02 },
  cooks: { foodEfficiency: 0.04 },  // each cook reduces consumption by 4% (before clamp)
  blacksmiths: { armorRepairRate: 0.5 },
  engineers: { armorRepairRate: 0.3, movementSpeedBonus: 0.03 },
  peasants: { movementSpeedBonus: 0.02, foodEfficiency: 0.01 },
  scouts: { visibilityBonus: 5 },
};

// --- Core Calculation ---

/** Calculate the combined effects of a support staff roster. */
export function calculateSupportStaffEffects(staff: SupportStaff): SupportStaffEffects {
  let moraleBonus = 0;
  let casualtyReduction = 0;
  let healRate = 0;
  let foodEfficiency = 1.0;  // 1.0 = no change, lower = better
  let armorRepairRate = 0;
  let movementSpeedBonus = 0;
  let visibilityBonus = 0;

  // --- Officers ---
  if (staff.officers > 0) {
    const raw = staff.officers * BASE_EFFECTS.officers.moraleBonus;
    moraleBonus += applyDiminishingReturns(raw, MAX_EFFECTS.moraleBonus * 0.6);
    visibilityBonus += applyDiminishingReturns(staff.officers * BASE_EFFECTS.officers.visibilityBonus, MAX_EFFECTS.visibilityBonus * 0.3);
  }

  // --- Medics ---
  if (staff.medics > 0) {
    const raw = staff.medics * BASE_EFFECTS.medics.casualtyReduction;
    casualtyReduction += applyDiminishingReturns(raw, MAX_EFFECTS.casualtyReduction * 0.7);
    healRate += applyDiminishingReturns(staff.medics * BASE_EFFECTS.medics.healRate, MAX_EFFECTS.healRate * 0.7);
  }

  // --- Nurses ---
  if (staff.nurses > 0) {
    healRate += applyDiminishingReturns(staff.nurses * BASE_EFFECTS.nurses.healRate, MAX_EFFECTS.healRate * 0.5);
    casualtyReduction += applyDiminishingReturns(staff.nurses * BASE_EFFECTS.nurses.casualtyReduction, MAX_EFFECTS.casualtyReduction * 0.3);
  }

  // --- Cooks ---
  if (staff.cooks > 0) {
    const reduction = applyDiminishingReturns(staff.cooks * BASE_EFFECTS.cooks.foodEfficiency, 1 - MAX_EFFECTS.foodEfficiencyMin);
    foodEfficiency = Math.max(MAX_EFFECTS.foodEfficiencyMin, 1 - reduction);
  }

  // --- Blacksmiths ---
  if (staff.blacksmiths > 0) {
    armorRepairRate += applyDiminishingReturns(
      staff.blacksmiths * BASE_EFFECTS.blacksmiths.armorRepairRate,
      MAX_EFFECTS.armorRepairRate * 0.6
    );
  }

  // --- Engineers ---
  if (staff.engineers > 0) {
    armorRepairRate += applyDiminishingReturns(
      staff.engineers * BASE_EFFECTS.engineers.armorRepairRate,
      MAX_EFFECTS.armorRepairRate * 0.4
    );
    movementSpeedBonus += applyDiminishingReturns(
      staff.engineers * BASE_EFFECTS.engineers.movementSpeedBonus,
      MAX_EFFECTS.movementSpeedBonus * 0.4
    );
  }

  // --- Peasants (supply carriers) ---
  if (staff.peasants > 0) {
    movementSpeedBonus += applyDiminishingReturns(
      staff.peasants * BASE_EFFECTS.peasants.movementSpeedBonus,
      MAX_EFFECTS.movementSpeedBonus * 0.4
    );
    const peasantFoodReduction = applyDiminishingReturns(
      staff.peasants * BASE_EFFECTS.peasants.foodEfficiency,
      (1 - MAX_EFFECTS.foodEfficiencyMin) * 0.2
    );
    foodEfficiency = Math.max(MAX_EFFECTS.foodEfficiencyMin, foodEfficiency - peasantFoodReduction);
  }

  // --- Scouts ---
  if (staff.scouts > 0) {
    visibilityBonus += applyDiminishingReturns(
      staff.scouts * BASE_EFFECTS.scouts.visibilityBonus,
      MAX_EFFECTS.visibilityBonus * 0.7
    );
  }

  // Clamp all values
  return {
    moraleBonus: clamp(moraleBonus, 0, MAX_EFFECTS.moraleBonus),
    casualtyReduction: clamp(casualtyReduction, 0, MAX_EFFECTS.casualtyReduction),
    healRate: clamp(healRate, 0, MAX_EFFECTS.healRate),
    foodEfficiency: clamp(foodEfficiency, MAX_EFFECTS.foodEfficiencyMin, 1.0),
    armorRepairRate: clamp(armorRepairRate, 0, MAX_EFFECTS.armorRepairRate),
    movementSpeedBonus: clamp(movementSpeedBonus, 0, MAX_EFFECTS.movementSpeedBonus),
    visibilityBonus: clamp(visibilityBonus, 0, MAX_EFFECTS.visibilityBonus),
  };
}

/** Apply diminishing returns: each additional unit gives less value. */
function applyDiminishingReturns(raw: number, knee: number): number {
  if (raw <= knee) return raw;
  return knee + (raw - knee) * 0.3; // 70% diminishing returns past the knee
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// --- Combat Modifiers ---

/** Calculate casualty multiplier for an army in combat (lower = fewer casualties). */
export function getCombatCasualtyMultiplier(staff: SupportStaff): number {
  const effects = calculateSupportStaffEffects(staff);
  return 1 - effects.casualtyReduction;
}

/** Calculate morale bonus applied to an army's morale during/after combat. */
export function getCombatMoraleBonus(staff: SupportStaff): number {
  const effects = calculateSupportStaffEffects(staff);
  return effects.moraleBonus;
}

// --- Movement Modifiers ---

/** Calculate the movement speed multiplier for an army. */
export function getMovementSpeedMultiplier(staff: SupportStaff): number {
  const effects = calculateSupportStaffEffects(staff);
  return 1 + effects.movementSpeedBonus;
}

/** Calculate the food consumption multiplier (lower = less food used). */
export function getFoodConsumptionMultiplier(staff: SupportStaff): number {
  const effects = calculateSupportStaffEffects(staff);
  return effects.foodEfficiency;
}

// --- Healing & Repair ---

/** Calculate wounded healed per tick. */
export function getWoundedHealedPerTick(staff: SupportStaff): number {
  const effects = calculateSupportStaffEffects(staff);
  return effects.healRate;
}

/** Calculate equipment condition restored per tick. */
export function getEquipmentRepairPerTick(staff: SupportStaff): number {
  const effects = calculateSupportStaffEffects(staff);
  return effects.armorRepairRate;
}

// --- Visibility / Intelligence ---

/** Calculate the visibility/intelligence bonus percentage. */
export function getVisibilityBonus(staff: SupportStaff): number {
  const effects = calculateSupportStaffEffects(staff);
  return effects.visibilityBonus;
}

// --- Building / Siege Modifiers ---

/** Calculate construction/repair speed multiplier from engineers. */
export function getConstructionSpeedMultiplier(staff: SupportStaff): number {
  const engineers = staff.engineers;
  if (engineers === 0) return 1.0;
  // Each engineer adds up to 50% construction speed bonus (diminishing)
  const raw = engineers * 0.15;
  return 1 + applyDiminishingReturns(raw, 0.3);
}

// --- Recommended Allocation ---

/** Get recommended support staff allocation based on army size. */
export function getRecommendedStaff(combatTroopCount: number): SupportStaff {
  const ratio = Math.max(1, Math.floor(combatTroopCount / 100));

  return {
    officers: Math.max(1, Math.ceil(ratio * 0.5)),
    medics: Math.max(1, ratio),
    nurses: Math.max(0, Math.ceil(ratio * 0.5)),
    cooks: Math.max(2, Math.ceil(ratio * 1.2)),
    blacksmiths: Math.max(0, Math.ceil(ratio * 0.3)),
    engineers: Math.max(0, Math.ceil(ratio * 0.2)),
    peasants: Math.max(2, Math.ceil(ratio * 1.5)),
    scouts: Math.max(1, Math.ceil(ratio * 0.5)),
  };
}

/** Calculate the total support staff count. */
export function getTotalSupportStaff(staff: SupportStaff): number {
  return (
    staff.officers +
    staff.medics +
    staff.nurses +
    staff.cooks +
    staff.blacksmiths +
    staff.engineers +
    staff.peasants +
    staff.scouts
  );
}

/** Create a default support staff roster. */
export function createDefaultSupportStaff(): SupportStaff {
  return { ...DEFAULT_SUPPORT_STAFF };
}

/** Create a zeroed support staff roster. */
export function createEmptySupportStaff(): SupportStaff {
  return {
    officers: 0,
    medics: 0,
    nurses: 0,
    cooks: 0,
    blacksmiths: 0,
    engineers: 0,
    peasants: 0,
    scouts: 0,
  };
}

/** Merge two support staff rosters (add counts). */
export function mergeSupportStaff(a: SupportStaff, b: SupportStaff): SupportStaff {
  return {
    officers: a.officers + b.officers,
    medics: a.medics + b.medics,
    nurses: a.nurses + b.nurses,
    cooks: a.cooks + b.cooks,
    blacksmiths: a.blacksmiths + b.blacksmiths,
    engineers: a.engineers + b.engineers,
    peasants: a.peasants + b.peasants,
    scouts: a.scouts + b.scouts,
  };
}