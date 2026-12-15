// ============================================================
// Empire Quest - Support Staff Types
// ============================================================
// Models non-combat personnel attached to armies and their
// performance-modifying effects.
// ============================================================

export interface SupportStaff {
  officers: number;       // boost morale and command
  medics: number;         // reduce casualties
  nurses: number;         // heal wounded
  cooks: number;          // improve food efficiency
  blacksmiths: number;    // repair armor/weapons
  engineers: number;      // build/repair structures
  peasants: number;       // carry supplies
  scouts: number;         // improve visibility
}

export interface SupportStaffEffects {
  moraleBonus: number;           // additive bonus to army morale (0-20)
  casualtyReduction: number;     // multiplicative reduction (0-0.5 = up to 50% fewer casualties)
  healRate: number;              // wounded healed per tick
  foodEfficiency: number;        // multiplier on food consumption (lower = better, 0.5-1.0)
  armorRepairRate: number;       // equipment condition restored per tick
  movementSpeedBonus: number;    // additive bonus to movement speed (0-0.3)
  visibilityBonus: number;       // additive bonus to intelligence/visibility (0-30)
}

/** Default starting allocation for a new army. */
export const DEFAULT_SUPPORT_STAFF: SupportStaff = {
  officers: 1,
  medics: 1,
  nurses: 0,
  cooks: 2,
  blacksmiths: 0,
  engineers: 0,
  peasants: 3,
  scouts: 1,
};