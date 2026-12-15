// Battle Theater Type Definitions

export interface BattleUnit {
  id: string;
  type: 'infantry' | 'archer' | 'cavalry' | 'engineer' | 'siege' | 'wagon' | 'medic' | 'general';
  faction: 'attacker' | 'defender';
  count: number; // actual number of soldiers this represents
  visibleCount: number; // number of models rendered
  x: number;
  z: number;
  formation: FormationType;
  morale: number;
  fatigue: number;
  health: number;
  state: UnitState;
  targetX?: number;
  targetZ?: number;
  animationOffset: number;
}

export type FormationType = 'line' | 'column' | 'wedge' | 'circle' | 'square' | 'skirmish' | 'siege_line';

export type UnitState = 'idle' | 'marching' | 'charging' | 'fighting' | 'firing' | 'retreating' | 'victory' | 'defeated';

export interface CastleSection {
  id: string;
  type: 'wall' | 'tower' | 'gate' | 'battlement' | 'keep';
  x: number;
  z: number;
  rotation: number;
  width: number;
  height: number;
  depth: number;
  health: number;
  damageStage: DamageStage;
  breached: boolean;
}

export type DamageStage = 'intact' | 'light' | 'cracked' | 'heavy' | 'breached' | 'collapsed';

export interface BattleScene {
  id: string;
  name: string;
  castle: CastleSection[];
  attackers: BattleUnit[];
  defenders: BattleUnit[];
  siegeEngines: BattleUnit[];
  terrain: BattleTerrain;
  weather: BattleWeather;
  timeOfDay: number; // 0-24
  season: 'spring' | 'summer' | 'autumn' | 'winter';
  phase: BattlePhase;
  outcome?: BattleOutcome;
}

export interface BattleTerrain {
  type: 'plains' | 'hills' | 'forest' | 'river' | 'mud' | 'snow';
  elevation: (x: number, z: number) => number;
  slope: (x: number, z: number) => number;
}

export interface BattleWeather {
  type: 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog' | 'wind';
  intensity: number; // 0-1
  windDirection: number; // radians
  windSpeed: number; // 0-1
}

export type BattlePhase = 
  | 'assembling'
  | 'siege_prep'
  | 'siege_fire'
  | 'advance'
  | 'engagement'
  | 'breach'
  | 'melee'
  | 'victory'
  | 'defeat';

export interface BattleOutcome {
  winner: 'attacker' | 'defender';
  attackerCasualties: number;
  defenderCasualties: number;
  castleDamage: number;
  morale: { attacker: number; defender: number };
}

export interface CameraView {
  type: 'strategic' | 'tactical' | 'formation' | 'cavalry' | 'siege' | 'wall' | 'breach' | 'victory' | 'free';
  target?: { x: number; y: number; z: number };
  distance?: number;
  elevation?: number;
}

export interface ParticleEffect {
  type: 'smoke' | 'fire' | 'dust' | 'arrow' | 'snow' | 'rain' | 'debris' | 'spark' | 'ember';
  x: number;
  y: number;
  z: number;
  intensity: number;
  lifetime: number;
}

export interface BattleMetrics {
  attackerStrength: number;
  defenderStrength: number;
  visibleRepresentatives: number;
  attackerMorale: number;
  defenderMorale: number;
  attackerFatigue: number;
  defenderFatigue: number;
  attackerFood: number;
  defenderFood: number;
  attackerAmmo: number;
  defenderAmmo: number;
  wallIntegrity: number;
  gateIntegrity: number;
  attackerCasualties: number;
  defenderCasualties: number;
  phase: BattlePhase;
  weather: BattleWeather;
  timeOfDay: number;
  reinforcements: { attacker: number; defender: number };
}