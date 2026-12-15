// ============================================================
// Empire Quest - Kingdom Status Types
// ============================================================
// Tracks kingdom-wide metrics: loyalty, stability, control,
// corruption, threat level, and active buffs / debuffs.
// ============================================================

export interface KingdomBuff {
  id: string;
  name: string;
  durationDays: number;
  effects: Record<string, number>; // e.g. { foodProduction: 0.15, morale: 0.1 }
}

export interface KingdomDebuff {
  id: string;
  name: string;
  durationDays: number;
  effects: Record<string, number>;
}

export interface KingdomStatus {
  loyalty: number;       // 0-100
  stability: number;     // 0-100
  control: number;       // 0-100
  corruption: number;    // 0-100 (higher = worse)
  threats: 'low' | 'medium' | 'high' | 'critical';
  activeBuffs: KingdomBuff[];
  activeDebuffs: KingdomDebuff[];
}

/** Per-tick change applied to a kingdom status metric. */
export interface StatusDelta {
  loyalty: number;
  stability: number;
  control: number;
  corruption: number;
}

/** Event that can spawn a buff or debuff. */
export interface StatusEvent {
  type: 'buff' | 'debuff';
  name: string;
  durationDays: number;
  effects: Record<string, number>;
}