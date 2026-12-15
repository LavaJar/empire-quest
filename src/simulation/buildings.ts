// ============================================================
// Empire Quest - Building Construction Module
// ============================================================
// Building construction, workforce assignment, and production.
// ============================================================

import type {
  SimulationState,
  KingdomState,
  BuildingState,
  BuildingType,
  Position,
} from '../types';
import { classMap } from '../../data/classes';
import { resourceDefs } from '../../data/resources';

// --- Building Definitions ---

export interface BuildingDef {
  type: BuildingType;
  name: string;
  description: string;
  icon: string;
  constructionCost: {
    [resourceId: string]: number;
  };
  constructionTime: number; // ticks
  requiredWorkers: number;
  requiredClasses: string[]; // class IDs that can work on this
  productionRate: {
    [resourceId: string]: number;
  };
  maxLevel: number;
  upgradeCost: {
    [resourceId: string]: number;
  };
  effects: {
    type: string;
    value: number;
    target?: string;
  }[];
}

export const buildingDefs: Record<BuildingType, BuildingDef> = {
  farm: {
    type: 'farm',
    name: 'Farm',
    description: 'Produces grain for feeding the population.',
    icon: '🌾',
    constructionCost: { timber: 100, tools: 10, stone: 50 },
    constructionTime: 240, // 10 days
    requiredWorkers: 5,
    requiredClasses: ['farmer', 'mason', 'carpenter'],
    productionRate: { grain: 5 },
    maxLevel: 5,
    upgradeCost: { timber: 50, tools: 5 },
    effects: [
      { type: 'production', value: 0.1, target: 'grain' },
      { type: 'food', value: 10, target: 'population' },
    ],
  },
  fishery: {
    type: 'fishery',
    name: 'Fishery',
    description: 'Produces fresh and preserved fish.',
    icon: '🐟',
    constructionCost: { timber: 80, tools: 8 },
    constructionTime: 180, // 7.5 days
    requiredWorkers: 3,
    requiredClasses: ['fisher'],
    productionRate: { fish: 3, preserved_fish: 1 },
    maxLevel: 4,
    upgradeCost: { timber: 40, tools: 4 },
    effects: [
      { type: 'production', value: 0.1, target: 'fish' },
    ],
  },
  mine: {
    type: 'mine',
    name: 'Mine',
    description: 'Extracts iron ore and stone.',
    icon: '⛏️',
    constructionCost: { timber: 150, tools: 20, iron_bars: 10 },
    constructionTime: 360, // 15 days
    requiredWorkers: 8,
    requiredClasses: ['miner', 'mason'],
    productionRate: { iron_ore: 3, stone: 1 },
    maxLevel: 4,
    upgradeCost: { timber: 75, tools: 10, iron_bars: 5 },
    effects: [
      { type: 'production', value: 0.15, target: 'iron_ore' },
    ],
  },
  lumber_mill: {
    type: 'lumber_mill',
    name: 'Lumber Mill',
    description: 'Harvests timber and produces charcoal.',
    icon: '🪓',
    constructionCost: { timber: 50, tools: 15, stone: 30 },
    constructionTime: 200, // ~8 days
    requiredWorkers: 4,
    requiredClasses: ['lumber_worker', 'carpenter'],
    productionRate: { timber: 4, charcoal: 1 },
    maxLevel: 4,
    upgradeCost: { timber: 25, tools: 8 },
    effects: [
      { type: 'production', value: 0.1, target: 'timber' },
    ],
  },
  quarry: {
    type: 'quarry',
    name: 'Quarry',
    description: 'Extracts stone for construction.',
    icon: '🪨',
    constructionCost: { timber: 80, tools: 15, stone: 20 },
    constructionTime: 240,
    requiredWorkers: 5,
    requiredClasses: ['miner', 'mason'],
    productionRate: { stone: 4 },
    maxLevel: 3,
    upgradeCost: { timber: 40, tools: 8 },
    effects: [
      { type: 'production', value: 0.1, target: 'stone' },
    ],
  },
  mill: {
    type: 'mill',
    name: 'Mill',
    description: 'Grinds grain into flour for baking.',
    icon: '⚙️',
    constructionCost: { timber: 100, stone: 80, tools: 12 },
    constructionTime: 280,
    requiredWorkers: 3,
    requiredClasses: ['miller', 'mason'],
    productionRate: { bread: 2 },
    maxLevel: 3,
    upgradeCost: { timber: 50, stone: 40 },
    effects: [
      { type: 'production', value: 0.15, target: 'bread' },
    ],
  },
  bakery: {
    type: 'bakery',
    name: 'Bakery',
    description: 'Bakes bread from flour. Essential for army rations.',
    icon: '🍞',
    constructionCost: { timber: 80, stone: 60, tools: 8 },
    constructionTime: 240,
    requiredWorkers: 3,
    requiredClasses: ['baker'],
    productionRate: { bread: 3 },
    maxLevel: 3,
    upgradeCost: { timber: 40, stone: 30 },
    effects: [
      { type: 'production', value: 0.2, target: 'bread' },
    ],
  },
  blacksmith: {
    type: 'blacksmith',
    name: 'Blacksmith',
    description: 'Forges iron bars into weapons, tools, and wagon parts.',
    icon: '🔨',
    constructionCost: { timber: 120, stone: 100, iron_bars: 20, tools: 15 },
    constructionTime: 320,
    requiredWorkers: 4,
    requiredClasses: ['blacksmith'],
    productionRate: { iron_bars: 2, weapons: 1, tools: 0.5 },
    maxLevel: 4,
    upgradeCost: { timber: 60, stone: 50, iron_bars: 10 },
    effects: [
      { type: 'production', value: 0.2, target: 'weapons' },
      { type: 'production', value: 0.15, target: 'tools' },
    ],
  },
  armory: {
    type: 'armory',
    name: 'Armory',
    description: 'Crafts and repairs armor for soldiers.',
    icon: '🛡️',
    constructionCost: { timber: 100, stone: 80, iron_bars: 30, tools: 20 },
    constructionTime: 360,
    requiredWorkers: 4,
    requiredClasses: ['armorer'],
    productionRate: { armor: 1 },
    maxLevel: 4,
    upgradeCost: { timber: 50, stone: 40, iron_bars: 15 },
    effects: [
      { type: 'production', value: 0.2, target: 'armor' },
    ],
  },
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    description: 'Houses and trains soldiers.',
    icon: '⚔️',
    constructionCost: { timber: 200, stone: 150, tools: 25 },
    constructionTime: 480, // 20 days
    requiredWorkers: 6,
    requiredClasses: ['carpenter', 'mason'],
    productionRate: {},
    maxLevel: 5,
    upgradeCost: { timber: 100, stone: 75 },
    effects: [
      { type: 'military', value: 0.15, target: 'morale' },
      { type: 'military', value: 0.1, target: 'training_speed' },
    ],
  },
  stable: {
    type: 'stable',
    name: 'Stable',
    description: 'Maintains horses for cavalry and transport.',
    icon: '🐴',
    constructionCost: { timber: 150, tools: 15 },
    constructionTime: 300,
    requiredWorkers: 3,
    requiredClasses: ['stable_master', 'carpenter'],
    productionRate: { horses: 0.5 },
    maxLevel: 4,
    upgradeCost: { timber: 75, tools: 8 },
    effects: [
      { type: 'production', value: 0.2, target: 'horses' },
    ],
  },
  market: {
    type: 'market',
    name: 'Market',
    description: 'Facilitates trade between kingdoms.',
    icon: '💰',
    constructionCost: { timber: 120, stone: 80, tools: 10 },
    constructionTime: 360,
    requiredWorkers: 4,
    requiredClasses: ['merchant', 'carpenter'],
    productionRate: { gold: 2 },
    maxLevel: 5,
    upgradeCost: { timber: 60, stone: 40 },
    effects: [
      { type: 'market', value: 0.2, target: 'trade_volume' },
    ],
  },
  port: {
    type: 'port',
    name: 'Port',
    description: 'Enables sea trade and naval operations.',
    icon: '⚓',
    constructionCost: { timber: 300, stone: 200, tools: 30 },
    constructionTime: 600, // 25 days
    requiredWorkers: 8,
    requiredClasses: ['carpenter', 'mason'],
    productionRate: { gold: 3 },
    maxLevel: 4,
    upgradeCost: { timber: 150, stone: 100 },
    effects: [
      { type: 'market', value: 0.3, target: 'trade_volume' },
      { type: 'naval', value: 0.2, target: 'ship_capacity' },
    ],
  },
  warehouse: {
    type: 'warehouse',
    name: 'Warehouse',
    description: 'Stores resources and reduces spoilage.',
    icon: '🏚️',
    constructionCost: { timber: 150, stone: 100, tools: 15 },
    constructionTime: 360,
    requiredWorkers: 5,
    requiredClasses: ['carpenter', 'mason'],
    productionRate: {},
    maxLevel: 4,
    upgradeCost: { timber: 75, stone: 50 },
    effects: [
      { type: 'storage', value: 0.3, target: 'spoilage_reduction' },
    ],
  },
  well: {
    type: 'well',
    name: 'Well',
    description: 'Provides fresh water for the population.',
    icon: '💧',
    constructionCost: { stone: 100, tools: 10 },
    constructionTime: 180,
    requiredWorkers: 3,
    requiredClasses: ['mason'],
    productionRate: { fresh_water: 5 },
    maxLevel: 3,
    upgradeCost: { stone: 50, tools: 5 },
    effects: [
      { type: 'production', value: 0.2, target: 'fresh_water' },
    ],
  },
  bridge: {
    type: 'bridge',
    name: 'Bridge',
    description: 'Improves movement across rivers.',
    icon: '🌉',
    constructionCost: { timber: 200, stone: 150, tools: 20 },
    constructionTime: 480,
    requiredWorkers: 6,
    requiredClasses: ['carpenter', 'mason'],
    productionRate: {},
    maxLevel: 3,
    upgradeCost: { timber: 100, stone: 75 },
    effects: [
      { type: 'movement', value: 0.3, target: 'movement_speed' },
    ],
  },
  castle_wall: {
    type: 'castle_wall',
    name: 'Castle Wall',
    description: 'Defensive wall section.',
    icon: '🧱',
    constructionCost: { stone: 300, timber: 100, tools: 20 },
    constructionTime: 600,
    requiredWorkers: 8,
    requiredClasses: ['mason'],
    productionRate: {},
    maxLevel: 3,
    upgradeCost: { stone: 150, timber: 50 },
    effects: [
      { type: 'defense', value: 0.2, target: 'wall_integrity' },
    ],
  },
  castle_tower: {
    type: 'castle_tower',
    name: 'Castle Tower',
    description: 'Defensive tower with archer positions.',
    icon: '🏰',
    constructionCost: { stone: 400, timber: 150, tools: 25 },
    constructionTime: 720,
    requiredWorkers: 10,
    requiredClasses: ['mason', 'carpenter'],
    productionRate: {},
    maxLevel: 3,
    upgradeCost: { stone: 200, timber: 75 },
    effects: [
      { type: 'defense', value: 0.3, target: 'archer_positions' },
    ],
  },
  castle_gate: {
    type: 'castle_gate',
    name: 'Castle Gate',
    description: 'Main entrance with portcullis.',
    icon: '🚪',
    constructionCost: { stone: 200, timber: 100, iron_bars: 20 },
    constructionTime: 480,
    requiredWorkers: 6,
    requiredClasses: ['mason', 'carpenter', 'blacksmith'],
    productionRate: {},
    maxLevel: 2,
    upgradeCost: { stone: 100, timber: 50, iron_bars: 10 },
    effects: [
      { type: 'defense', value: 0.15, target: 'gate_strength' },
    ],
  },
  castle_keep: {
    type: 'castle_keep',
    name: 'Castle Keep',
    description: 'Central stronghold and last line of defense.',
    icon: '🏯',
    constructionCost: { stone: 500, timber: 200, iron_bars: 30, tools: 30 },
    constructionTime: 960, // 40 days
    requiredWorkers: 12,
    requiredClasses: ['mason', 'carpenter', 'blacksmith'],
    productionRate: {},
    maxLevel: 2,
    upgradeCost: { stone: 250, timber: 100, iron_bars: 15 },
    effects: [
      { type: 'defense', value: 0.4, target: 'keep_strength' },
    ],
  },
  castle_courtyard: {
    type: 'castle_courtyard',
    name: 'Castle Courtyard',
    description: 'Central area for troop assembly.',
    icon: '🏛️',
    constructionCost: { stone: 150, timber: 80, tools: 10 },
    constructionTime: 360,
    requiredWorkers: 5,
    requiredClasses: ['mason', 'carpenter'],
    productionRate: {},
    maxLevel: 2,
    upgradeCost: { stone: 75, timber: 40 },
    effects: [
      { type: 'military', value: 0.1, target: 'troop_capacity' },
    ],
  },
  castle_granary: {
    type: 'castle_granary',
    name: 'Castle Granary',
    description: 'Stores food for siege defense.',
    icon: '🌾',
    constructionCost: { timber: 150, stone: 80, tools: 12 },
    constructionTime: 360,
    requiredWorkers: 4,
    requiredClasses: ['carpenter', 'mason'],
    productionRate: {},
    maxLevel: 3,
    upgradeCost: { timber: 75, stone: 40 },
    effects: [
      { type: 'storage', value: 0.4, target: 'food_storage' },
    ],
  },
  castle_barracks: {
    type: 'castle_barracks',
    name: 'Castle Barracks',
    description: 'Houses garrison troops.',
    icon: '⚔️',
    constructionCost: { timber: 180, stone: 120, tools: 15 },
    constructionTime: 480,
    requiredWorkers: 6,
    requiredClasses: ['carpenter', 'mason'],
    productionRate: {},
    maxLevel: 3,
    upgradeCost: { timber: 90, stone: 60 },
    effects: [
      { type: 'military', value: 0.2, target: 'garrison_capacity' },
    ],
  },
  castle_stables: {
    type: 'castle_stables',
    name: 'Castle Stables',
    description: 'Houses cavalry horses.',
    icon: '🐴',
    constructionCost: { timber: 120, stone: 60, tools: 10 },
    constructionTime: 300,
    requiredWorkers: 4,
    requiredClasses: ['carpenter'],
    productionRate: {},
    maxLevel: 3,
    upgradeCost: { timber: 60, stone: 30 },
    effects: [
      { type: 'military', value: 0.15, target: 'horse_capacity' },
    ],
  },
  castle_well: {
    type: 'castle_well',
    name: 'Castle Well',
    description: 'Provides water during sieges.',
    icon: '💧',
    constructionCost: { stone: 120, tools: 10 },
    constructionTime: 240,
    requiredWorkers: 3,
    requiredClasses: ['mason'],
    productionRate: { fresh_water: 3 },
    maxLevel: 2,
    upgradeCost: { stone: 60, tools: 5 },
    effects: [
      { type: 'production', value: 0.25, target: 'fresh_water' },
    ],
  },
  castle_inner_wall: {
    type: 'castle_inner_wall',
    name: 'Inner Wall',
    description: 'Second line of defense.',
    icon: '🧱',
    constructionCost: { stone: 350, timber: 120, tools: 25 },
    constructionTime: 720,
    requiredWorkers: 8,
    requiredClasses: ['mason'],
    productionRate: {},
    maxLevel: 2,
    upgradeCost: { stone: 175, timber: 60 },
    effects: [
      { type: 'defense', value: 0.25, target: 'inner_wall_strength' },
    ],
  },
  signal_tower: {
    type: 'signal_tower',
    name: 'Signal Tower',
    description: 'Enables rapid communication across distances.',
    icon: '🗼',
    constructionCost: { timber: 100, stone: 80, tools: 12 },
    constructionTime: 300,
    requiredWorkers: 4,
    requiredClasses: ['carpenter', 'mason'],
    productionRate: {},
    maxLevel: 2,
    upgradeCost: { timber: 50, stone: 40 },
    effects: [
      { type: 'communication', value: 0.3, target: 'message_speed' },
    ],
  },
  road: {
    type: 'road',
    name: 'Road',
    description: 'Improves movement speed between settlements.',
    icon: '🛤️',
    constructionCost: { stone: 50, timber: 30, tools: 5 },
    constructionTime: 120,
    requiredWorkers: 3,
    requiredClasses: ['mason', 'carpenter'],
    productionRate: {},
    maxLevel: 3,
    upgradeCost: { stone: 25, timber: 15 },
    effects: [
      { type: 'movement', value: 0.4, target: 'movement_speed' },
    ],
  },
};

// --- Construction System ---

export interface ConstructionOrder {
  id: string;
  buildingType: BuildingType;
  kingdomId: string;
  position: Position;
  progress: number; // 0-100
  startedAt: number; // tick
  completedAt?: number; // tick
  workers: number;
  status: 'queued' | 'building' | 'completed' | 'cancelled';
}

/**
 * Start construction of a new building.
 */
export function startConstruction(
  state: SimulationState,
  kingdomId: string,
  buildingType: BuildingType,
  position: Position,
  workerCount?: number
): { success: boolean; reason?: string; constructionId?: string } {
  const kingdom = state.kingdoms[kingdomId];
  if (!kingdom) {
    return { success: false, reason: 'Kingdom not found' };
  }

  const def = buildingDefs[buildingType];
  if (!def) {
    return { success: false, reason: 'Unknown building type' };
  }

  // Check if kingdom can afford construction
  for (const [resource, cost] of Object.entries(def.constructionCost)) {
    if ((kingdom.resources[resource] || 0) < cost) {
      return {
        success: false,
        reason: `Insufficient ${resource}: need ${cost}, have ${Math.round(kingdom.resources[resource] || 0)}`,
      };
    }
  }

  // Check if kingdom has enough workers
  const availableWorkers = workerCount || def.requiredWorkers;
  if (availableWorkers < def.requiredWorkers) {
    return {
      success: false,
      reason: `Insufficient workers: need ${def.requiredWorkers}, have ${availableWorkers}`,
    };
  }

  // Deduct construction costs
  for (const [resource, cost] of Object.entries(def.constructionCost)) {
    kingdom.resources[resource] = (kingdom.resources[resource] || 0) - cost;
  }

  // Create building
  const buildingId = `${kingdomId}_${buildingType}_${state.tick}`;
  const building: BuildingState = {
    id: buildingId,
    type: buildingType,
    name: def.name,
    kingdomId,
    position: { ...position },
    level: 1,
    productionRate: { ...def.productionRate },
    workers: availableWorkers,
    overallCondition: 100,
    underConstruction: true,
    constructionProgress: 0,
  };

  kingdom.buildings.push(building);

  // Add to map features
  state.mapFeatures[buildingId] = {
    id: buildingId,
    type: buildingType as any,
    name: def.name,
    position: { ...position },
    kingdomId,
    level: 1,
    icon: def.icon,
    description: def.description,
  };

  return { success: true, constructionId: buildingId };
}

/**
 * Process building construction and production during a tick.
 */
export function processBuildings(state: SimulationState): void {
  Object.values(state.kingdoms).forEach(kingdom => {
    kingdom.buildings.forEach(building => {
      if (building.underConstruction) {
        // Progress construction
        const def = buildingDefs[building.type];
        if (!def) return;

        const workerEfficiency = Math.min(2, building.workers / def.requiredWorkers);
        const weatherMod = state.weather.productionModifier;
        const progressPerTick = (100 / def.constructionTime) * workerEfficiency * weatherMod;

        building.constructionProgress += progressPerTick;

        if (building.constructionProgress >= 100) {
          building.underConstruction = false;
          building.constructionProgress = 100;
          building.overallCondition = 100;
        }
      } else {
        // Production
        const def = buildingDefs[building.type];
        if (!def) return;

        const workerEfficiency = Math.min(1.5, building.workers / Math.max(1, def.requiredWorkers));
        const weatherMod = state.weather.productionModifier;

        for (const [resource, rate] of Object.entries(def.productionRate)) {
          const amount = rate * workerEfficiency * weatherMod * building.level;
          kingdom.resources[resource] = (kingdom.resources[resource] || 0) + amount / state.config.ticksPerDay;
        }
      }
    });
  });
}

/**
 * Assign workers to a building.
 */
export function assignWorkers(
  state: SimulationState,
  buildingId: string,
  workerCount: number
): { success: boolean; reason?: string } {
  const building = Object.values(state.kingdoms)
    .flatMap(k => k.buildings)
    .find(b => b.id === buildingId);

  if (!building) {
    return { success: false, reason: 'Building not found' };
  }

  const def = buildingDefs[building.type];
  if (!def) {
    return { success: false, reason: 'Unknown building type' };
  }

  if (workerCount < 1) {
    return { success: false, reason: 'Must assign at least 1 worker' };
  }

  if (workerCount > def.requiredWorkers * 2) {
    return {
      success: false,
      reason: `Maximum workers for this building is ${def.requiredWorkers * 2}`,
    };
  }

  building.workers = workerCount;

  return { success: true };
}

/**
 * Upgrade a building to the next level.
 */
export function upgradeBuilding(
  state: SimulationState,
  buildingId: string
): { success: boolean; reason?: string } {
  const building = Object.values(state.kingdoms)
    .flatMap(k => k.buildings)
    .find(b => b.id === buildingId);

  if (!building) {
    return { success: false, reason: 'Building not found' };
  }

  if (building.underConstruction) {
    return { success: false, reason: 'Building is under construction' };
  }

  const def = buildingDefs[building.type];
  if (!def) {
    return { success: false, reason: 'Unknown building type' };
  }

  if (building.level >= def.maxLevel) {
    return { success: false, reason: 'Building is at maximum level' };
  }

  const kingdom = state.kingdoms[building.kingdomId];
  if (!kingdom) {
    return { success: false, reason: 'Kingdom not found' };
  }

  // Check if kingdom can afford upgrade
  for (const [resource, cost] of Object.entries(def.upgradeCost)) {
    if ((kingdom.resources[resource] || 0) < cost) {
      return {
        success: false,
        reason: `Insufficient ${resource} for upgrade: need ${cost}, have ${Math.round(kingdom.resources[resource] || 0)}`,
      };
    }
  }

  // Deduct upgrade costs
  for (const [resource, cost] of Object.entries(def.upgradeCost)) {
    kingdom.resources[resource] = (kingdom.resources[resource] || 0) - cost;
  }

  building.level += 1;
  building.overallCondition = 100;

  return { success: true };
}