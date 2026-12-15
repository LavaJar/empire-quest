// ============================================================
// Empire Quest - Core Type Definitions
// ============================================================

export * from './physicalEconomy';
import type { Vault, Convoy, EducationField, PopulationIndexes, NationalPolicies, KingReputation, LogisticsPolicy, ReportingAccuracy } from './physicalEconomy';

// --- Position & Geometry ---
export interface Position {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// --- Terrain & Biome ---
export type BiomeType =
  | 'deep_water'
  | 'coastal'
  | 'lake'
  | 'grassland'
  | 'forest'
  | 'dense_forest'
  | 'mountain'
  | 'mountain_pass'
  | 'desert'
  | 'marsh'
  | 'farmland'
  | 'tundra';

export interface Biome {
  type: BiomeType;
  color: string;
  colorDark: string;
  movementCost: number; // 1.0 = normal, higher = slower
  defenseBonus: number; // percentage bonus
  productionBonus?: Partial<Record<ResourceType, number>>;
}

// --- Resources ---
export type ResourceType =
  | 'gold'
  | 'grain'
  | 'bread'
  | 'fish'
  | 'preserved_fish'
  | 'meat'
  | 'fresh_water'
  | 'timber'
  | 'stone'
  | 'iron_ore'
  | 'iron_bars'
  | 'charcoal'
  | 'leather'
  | 'cloth'
  | 'medicine'
  | 'horses'
  | 'wagons'
  | 'weapons'
  | 'armor'
  | 'tools'
  | 'siege_ammo'
  | 'mana';

export interface ResourceDef {
  id: ResourceType;
  name: string;
  icon: string;
  weight: number; // kg per unit
  volume: number; // cubic units
  storageRequirement: number; // storage slots per 100 units
  spoilageDays: number; // 0 = never spoils
  baseMarketValue: number; // gold per unit
  militaryImportance: number; // 0-10
  transportCostMultiplier: number;
  color: string;
}

export interface ResourceStock {
  [resourceId: string]: number;
}

export interface MarketPrice {
  resourceId: ResourceType;
  price: number;
  trend: 'rising' | 'stable' | 'falling';
  lastUpdated: number; // tick
}

// --- Classes / Professions ---
export type ClassCategory =
  | 'government'
  | 'agriculture'
  | 'fishing_water'
  | 'food_production'
  | 'mining'
  | 'forestry'
  | 'construction'
  | 'crafting'
  | 'transportation'
  | 'medicine'
  | 'communications'
  | 'commerce'
  | 'scholarship'
  | 'religion'
  | 'espionage'
  | 'infantry'
  | 'ranged'
  | 'cavalry'
  | 'siege'
  | 'naval'
  | 'mystic';

export interface ClassEffect {
  type: 'production' | 'consumption' | 'military' | 'logistics' | 'market' | 'travel' | 'health' | 'repair' | 'siege' | 'diplomatic' | 'magical' | 'morale';
  target?: string;
  value: number;
  perPerson: boolean;
}

export interface ClassDef {
  id: string;
  name: string;
  category: ClassCategory;
  description: string;
  icon: string;
  trainingDays: number;
  trainingCost: number; // gold
  buildingsRequired?: string[];
  toolsRequired?: ResourceType[];
  wages: number; // gold per day
  foodConsumption: number; // units per day
  waterConsumption: number; // units per day
  effects: ClassEffect[];
  synergyTags: string[];
  vulnerabilityTags: string[];
  terrainBonuses?: Partial<Record<BiomeType, number>>;
  upgradePaths?: string[];
  combatStats?: {
    attack: number;
    defense: number;
    hp: number;
    range: number;
  };
  isMilitary: boolean;
  isSupport: boolean;
}

// --- Kingdom ---
export type GovernmentType = 'monarchy' | 'oligarchy' | 'theocracy' | 'republic';

export interface KingdomDef {
  id: string;
  name: string;
  government: GovernmentType;
  color: string;
  colorLight: string;
  colorDark: string;
  territoryColor: string;
  capital: string;
  description: string;
  startingResources: ResourceStock;
  startingPopulation: number;
  traits: KingdomTrait[];
  rulerName: string;
  isPlayer: boolean;
}

export interface KingdomTrait {
  id: string;
  name: string;
  description: string;
  effect: {
    type: string;
    value: number;
    target?: string;
  };
}

export interface KingdomState {
  def: KingdomDef;
  resources: ResourceStock;
  population: number;
  workforce: Record<string, number>; // classId -> count
  buildings: BuildingState[];
  armies: ArmyState[];
  treasury: number;
  /** Legacy book balance; physical vaults are authoritative for spending. */
  physicalWealth: Record<string, number>;
  accessibleWealth: number;
  loyalty: number; // 0-100
  stability: number; // 0-100
  corruption: number; // 0-100
  dailyIncome: number;
  dailyExpense: number;
}

// --- Buildings ---
export type BuildingType =
  | 'farm'
  | 'fishery'
  | 'mine'
  | 'lumber_mill'
  | 'quarry'
  | 'mill'
  | 'bakery'
  | 'blacksmith'
  | 'armory'
  | 'barracks'
  | 'stable'
  | 'market'
  | 'port'
  | 'warehouse'
  | 'well'
  | 'bridge'
  | 'castle_wall'
  | 'castle_tower'
  | 'castle_gate'
  | 'castle_keep'
  | 'castle_courtyard'
  | 'castle_granary'
  | 'castle_barracks'
  | 'castle_stables'
  | 'castle_well'
  | 'castle_inner_wall'
  | 'signal_tower'
  | 'road';

export interface BuildingSection {
  id: string;
  name: string;
  integrity: number; // 0-100
  maxIntegrity: number;
  type: string;
  canRepair: boolean;
}

export interface BuildingState {
  id: string;
  type: BuildingType;
  name: string;
  kingdomId: string;
  position: Position;
  level: number;
  productionRate: Partial<Record<ResourceType, number>>;
  workers: number;
  sections?: BuildingSection[]; // for complex structures
  overallCondition: number; // 0-100
  underConstruction: boolean;
  constructionProgress: number; // 0-100
}

// --- Army ---
export interface ArmyComposition {
  classId: string;
  count: number;
}

export interface ArmyState {
  id: string;
  name: string;
  kingdomId: string;
  position: Position;
  destination?: Position;
  path: Position[];
  pathIndex: number;
  composition: ArmyComposition[];
  supplies: {
    food: number;
    water: number;
    medicine: number;
    repairMaterials: number;
    siegeAmmo: number;
  };
  supplyDaysRemaining: number;
  wagons: number;
  horses: number;
  morale: number; // 0-100
  fatigue: number; // 0-100
  combatReadiness: number; // 0-100
  movementSpeed: number; // map units per tick
  currentOrder: 'idle' | 'moving' | 'siege' | 'defending' | 'foraging';
  ordersReceivedAt: number; // tick when last order was received
  equipmentCondition: number; // 0-100
  intelligenceQuality: number; // 0-100
  communicationStatus: 'connected' | 'delayed' | 'lost';
  dailyConsumption: {
    food: number;
    water: number;
  };
  flags: string[];
}

// --- Communications ---
export type CommunicationMethod =
  | 'foot_messenger'
  | 'crow'
  | 'pigeon'
  | 'pony_courier'
  | 'mounted_courier'
  | 'ship'
  | 'signal_tower'
  | 'scrying_mirror';

export interface CommunicationDef {
  id: CommunicationMethod;
  name: string;
  icon: string;
  speed: number; // map units per tick
  maxDistance: number; // 0 = unlimited
  cost: number; // gold
  reliability: number; // 0-100
  interceptionRisk: number; // 0-100
  weatherSensitive: boolean;
  requiredBuilding?: BuildingType;
  requiredProfession?: string;
  manaCost?: number;
}

export interface Message {
  id: string;
  fromKingdomId: string;
  toKingdomId: string;
  fromPosition: Position;
  toPosition: Position;
  method: CommunicationMethod;
  content: string;
  priority: 'critical' | 'important' | 'routine' | 'digest';
  sentAt: number; // tick
  deliveredAt?: number; // tick
  travelProgress: number; // 0-100
  intercepted: boolean;
  read: boolean;
}

export interface Alert {
  id: string;
  kingdomId: string;
  type: string;
  title: string;
  description: string;
  priority: 'critical' | 'important' | 'routine';
  tick: number;
  read: boolean;
  category: 'military' | 'economic' | 'diplomatic' | 'infrastructure' | 'health' | 'territorial';
}

// --- Diplomacy ---
export type PactType =
  | 'alliance'
  | 'non_aggression'
  | 'trade_agreement'
  | 'food_contract'
  | 'resource_contract'
  | 'military_protection'
  | 'passage_rights'
  | 'port_access'
  | 'shared_intelligence'
  | 'loan'
  | 'tribute'
  | 'vassal'
  | 'embargo';

export interface TradeDeal {
  id: string;
  kingdomA: string;
  kingdomB: string;
  type: PactType;
  terms: {
    [key: string]: number | string;
  };
  startedAt: number; // tick
  expiresAt?: number; // tick
  active: boolean;
  trustImpact: number; // per tick
}

export interface DiplomaticRelation {
  kingdomA: string;
  kingdomB: string;
  trust: number; // 0-100
  fear: number; // 0-100
  dependence: number; // 0-100
  grievance: number; // 0-100
  tradeValue: number; // gold per tick
  militaryValue: number; // 0-100
  culturalCompatibility: number; // 0-100
  territorialConflict: number; // 0-100
  reliability: number; // 0-100
  pacts: TradeDeal[];
  lastInteraction: number; // tick
}

// --- Weather ---
export type WeatherType =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'rain'
  | 'storm'
  | 'snow'
  | 'fog'
  | 'heatwave'
  | 'drought'
  | 'blizzard';

export interface WeatherState {
  type: WeatherType;
  intensity: number; // 0-100
  duration: number; // ticks remaining
  movementModifier: number;
  supplyModifier: number;
  combatModifier: number;
  productionModifier: number;
}

export interface Season {
  name: string;
  months: string[];
  weatherWeights: Partial<Record<WeatherType, number>>;
  productionModifier: Partial<Record<ResourceType, number>>;
  movementModifier: number;
}

// --- Map Features ---
export type FeatureType =
  | 'city'
  | 'castle'
  | 'village'
  | 'fort'
  | 'port'
  | 'bridge'
  | 'road'
  | 'river'
  | 'lake'
  | 'well'
  | 'farm'
  | 'mine'
  | 'quarry'
  | 'forest'
  | 'mountain'
  | 'mountain_pass'
  | 'marsh'
  | 'desert'
  | 'coastal'
  | 'island'
  | 'trade_route'
  | 'fishery'
  | 'lumber_mill'
  | 'mill'
  | 'bakery'
  | 'blacksmith'
  | 'armory'
  | 'barracks'
  | 'stable'
  | 'market'
  | 'warehouse'
  | 'castle_wall'
  | 'castle_tower'
  | 'castle_gate'
  | 'castle_keep'
  | 'castle_courtyard'
  | 'castle_granary'
  | 'castle_barracks'
  | 'castle_stables'
  | 'castle_well'
  | 'castle_inner_wall'
  | 'signal_tower';

export interface MapFeature {
  id: string;
  type: FeatureType;
  name: string;
  position: Position;
  kingdomId?: string;
  level: number;
  icon: string;
  description?: string;
  properties?: {
    [key: string]: any;
  };
}

export interface RoadSegment {
  id: string;
  from: string; // featureId
  to: string; // featureId
  quality: number; // 0-100
  kingdomId?: string;
}

// --- Territory ---
export interface Territory {
  kingdomId: string;
  polygon: Position[];
  color: string;
}

// --- Siege ---
export interface SiegeState {
  id: string;
  attackerArmyId: string;
  defenderKingdomId: string;
  targetBuildingId: string;
  startedAt: number; // tick
  status: 'preparing' | 'active' | 'breached' | 'ended';
  attackerDamage: {
    [sectionId: string]: number;
  };
  defenderDamage: {
    [sectionId: string]: number;
  };
  siegeEquipment: {
    type: string;
    count: number;
    condition: number;
  }[];
}

// --- Simulation ---
export interface SimulationConfig {
  tickRate: number; // ms per tick
  ticksPerDay: number;
  ticksPerHour: number;
  speed: 'paused' | 'normal' | 'fast' | 'very_fast';
  seed: number;
}

export interface SimulationState {
  tick: number;
  day: number;
  hour: number;
  season: number;
  year: number;
  speed: 'paused' | 'normal' | 'fast' | 'very_fast';
  kingdoms: Record<string, KingdomState>;
  armies: Record<string, ArmyState>;
  messages: Record<string, Message>;
  alerts: Alert[];
  diplomaticRelations: Record<string, DiplomaticRelation>;
  marketPrices: Record<string, MarketPrice>;
  weather: WeatherState;
  mapFeatures: Record<string, MapFeature>;
  roads: Record<string, RoadSegment>;
  territories: Territory[];
  sieges: Record<string, SiegeState>;
  config: SimulationConfig;
  vaults: Record<string, Vault>;
  convoys: Record<string, Convoy>;
  education: Record<string, Record<string, EducationField>>;
  populationIndexes: Record<string, PopulationIndexes>;
  nationalPolicies: Record<string, NationalPolicies>;
  kingReputation: Record<string, KingReputation>;
  logisticsPolicies: Record<string, LogisticsPolicy>;
  reportingAccuracy: Record<string, ReportingAccuracy>;
}

// --- Camera ---
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

// --- UI State ---
export interface UIState {
  selectedKingdom: string;
  selectedFeature: string | null;
  selectedArmy: string | null;
  activePanel: 'kingdom' | 'army' | 'diplomacy' | 'communications' | 'alerts' | 'buildings' | 'treasury' | 'budget' | 'telemetry' | 'kingdom_status' | 'convoy' | null;
  hoveredFeature: string | null;
  showMinimap: boolean;
  showTooltip: boolean;
  tooltipContent: string | null;
}