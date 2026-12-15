// ============================================================
// Empire Quest — Event System Types
// ============================================================

import type { MapFeature, Position, WeatherState, ResourceType } from '../types';

// --- Event Severity & Tier ---

export type EventSeverity = 'routine' | 'important' | 'critical' | 'historic';

export type EventTier = 1 | 2 | 3 | 4;

export const SEVERITY_TO_TIER: Record<EventSeverity, EventTier> = {
  routine: 1,
  important: 2,
  critical: 3,
  historic: 4,
};

// --- Event Categories ---

export type EventCategory =
  | 'production'
  | 'trade'
  | 'weather'
  | 'training'
  | 'construction'
  | 'market'
  | 'raided'
  | 'scout'
  | 'shortage'
  | 'reinforcement'
  | 'port_blocked'
  | 'storm_damage'
  | 'castle_fallen'
  | 'city_captured'
  | 'army_defeated'
  | 'alliance_betrayed'
  | 'dragon_sighted'
  | 'titan_awakened'
  | 'capital_threatened'
  | 'rebellion'
  | 'bridge_destroyed'
  | 'fleet_sunk'
  | 'plague'
  | 'legendary_killed'
  | 'capital_fallen'
  | 'kingdom_eliminated'
  | 'wonder_completed'
  | 'wonder_destroyed'
  | 'magical_catastrophe'
  | 'dynasty_ended'
  | 'final_alliance_breaks'
  | 'victory';

// --- Resource Change ---

export interface ResourceChange {
  resourceId: ResourceType | string;
  amount: number; // positive = gained, negative = lost
}

// --- Casualty Report ---

export interface CasualtyReport {
  kingdomId: string;
  militaryLost: number;
  militaryWounded: number;
  civiliansLost: number;
  prisoners: number;
  escaped: number;
  moraleChange: number; // -100 to +100
}

// --- Structural Damage ---

export interface StructuralDamage {
  sectionId: string;
  sectionName: string;
  integrityBefore: number;
  integrityAfter: number;
  destroyed: boolean;
}

// --- Territory Change ---

export interface TerritoryChange {
  featureId: string;
  featureName: string;
  previousKingdomId: string | null;
  newKingdomId: string;
}

// --- Diplomatic Consequence ---

export interface DiplomaticConsequence {
  kingdomA: string;
  kingdomB: string;
  trustChange: number;
  fearChange: number;
  grievanceChange: number;
  pactChanged?: { pactType: string; action: 'formed' | 'broken' | 'expired' };
}

// --- Follow-up Decision ---

export interface FollowUpDecision {
  id: string;
  title: string;
  description: string;
  options: DecisionOption[];
  expiresAt?: number; // tick
}

export interface DecisionOption {
  id: string;
  label: string;
  description: string;
  cost?: ResourceChange[];
  consequences?: string[];
}

// --- Sound Profile ---

export interface SoundProfile {
  musicState?: string;
  musicTransition?: 'smooth' | 'sting' | 'abrupt';
  sfx: string[]; // paths relative to public/audio/
  ambientOverride?: string;
}

// --- Camera Template ---

export interface CameraTemplate {
  /** Starting camera position (world coords) */
  start: Position & { zoom: number };
  /** Keyframes: { time%, position, zoom, shake } */
  keyframes: Array<{
    time: number; // 0-100
    position: Position;
    zoom: number;
    shake?: number;
  }>;
  /** Duration in ms */
  duration: number;
}

// --- Animation Template ---

export type AnimationTemplate =
  | 'none'
  | 'simple_card'
  | 'layered_report'
  | 'castle_fall'
  | 'bridge_collapse'
  | 'army_defeat'
  | 'city_capture'
  | 'betrayal'
  | 'dragon_sight'
  | 'titan_awaken'
  | 'plague_spread'
  | 'capital_fall'
  | 'victory_ceremony'
  | 'custom';

// --- Core Event ---

export interface EmpireEvent {
  id: string;
  eventId: string; // event type ID (e.g. 'castle_fallen')
  category: EventCategory;
  severity: EventSeverity;
  tier: EventTier;
  title: string;
  description: string;
  location: Position;
  locationName: string;
  featureId?: string;
  tick: number;
  day: number;
  hour: number;
  season: number;
  year: number;
  weather: WeatherState;
  /** Kingdoms involved */
  kingdoms: string[];
  /** Primary actor (attacker, instigator) */
  actorKingdomId?: string;
  /** Target (defender, victim) */
  targetKingdomId?: string;
  /** Banners / colors for rendering */
  actorColor?: string;
  targetColor?: string;
  /** Resources lost by target */
  resourcesLost?: ResourceChange[];
  /** Resources captured by actor */
  resourcesCaptured?: ResourceChange[];
  /** Casualties per kingdom */
  casualties?: CasualtyReport[];
  /** Structural damage to buildings */
  structuralDamage?: StructuralDamage[];
  /** Territory changes */
  territoryChanges?: TerritoryChange[];
  /** Diplomatic consequences */
  diplomaticConsequences?: DiplomaticConsequence[];
  /** Economic impact */
  economicImpact?: {
    marketShift?: ResourceChange[];
    tradeRouteChanges?: string[];
    repairCost?: number;
    occupationCost?: number;
  };
  /** Post-event state description */
  postEventState?: string;
  /** Follow-up decisions for the player */
  decisions?: FollowUpDecision[];
  /** Sound profile */
  soundProfile?: SoundProfile;
  /** Animation template */
  animationTemplate: AnimationTemplate;
  /** Camera template */
  cameraTemplate?: CameraTemplate;
  /** Duration of presentation in ms */
  presentationDuration: number;
  /** Whether this event interrupts gameplay */
  interrupts: boolean;
  /** Whether the player has already viewed it */
  viewed: boolean;
  /** Whether the player can replay it */
  replayable: boolean;
  /** Related map feature for camera focus */
  focusFeature?: MapFeature;
  /** Extra data for custom templates */
  data?: Record<string, unknown>;
}

// --- Event History Entry ---

export interface EventHistoryEntry {
  eventId: string;
  event: EmpireEvent;
  viewedAt: number; // timestamp
  replayCount: number;
  thumbnail?: string; // data URL or path
}

// --- Event Dispatch ---

export interface EventDispatchOptions {
  /** Force a specific tier override */
  forceTier?: EventTier;
  /** Suppress sound */
  silent?: boolean;
  /** Skip presentation entirely (record only) */
  recordOnly?: boolean;
}

// --- Event Engine Callbacks ---

export interface EventEngineCallbacks {
  /** Called when an event is queued for presentation */
  onEventQueued?: (event: EmpireEvent) => void;
  /** Called when a Tier 3+ event starts playing */
  onEventPlaying?: (event: EmpireEvent) => void;
  /** Called when a Tier 3+ event finishes */
  onEventFinished?: (event: EmpireEvent) => void;
  /** Called when a decision is made */
  onDecisionMade?: (eventId: string, optionId: string) => void;
  /** Called to add event to history */
  onHistoryEntry?: (entry: EventHistoryEntry) => void;
}

// --- Event Settings ---

export interface EventSettings {
  /** Minimum severity to show animated events */
  minAnimatedSeverity: EventSeverity;
  /** Whether to show only player-related major events */
  playerRelatedOnly: boolean;
  /** Replace animations with text reports */
  reportsOnly: boolean;
  /** Skip previously viewed recurring events */
  skipRecurring: boolean;
  /** Auto-advance after X seconds */
  autoAdvanceTimeout: number;
}

export const DEFAULT_EVENT_SETTINGS: EventSettings = {
  minAnimatedSeverity: 'important',
  playerRelatedOnly: false,
  reportsOnly: false,
  skipRecurring: false,
  autoAdvanceTimeout: 8000,
};