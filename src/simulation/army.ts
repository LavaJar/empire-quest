// ============================================================
// Empire Quest - Army Creation & Logistics Module
// ============================================================
// Logistics-first army system: support staff, supplies, equipment
// degradation, fatigue, disease, weather effects.
// ============================================================

import { classMap } from '../../data/classes';
import type {
  SimulationState,
  ArmyState,
  ArmyComposition,
  Position,
  KingdomState,
  WeatherState,
} from '../types';
import { findPath, distance, calculateTravelTime } from '../utils/pathfinding';
import { MAP_WIDTH, MAP_HEIGHT } from '../renderer/MapRenderer';

// --- Constants ---

/** Minimum support staff ratios per 100 combat personnel */
const SUPPORT_RATIOS = {
  cooks: 2,             // 2 cooks per 100 soldiers
  medics: 2,            // 2 medics per 100 soldiers
  nurses: 1,            // 1 nurse per 100 soldiers
  wagonDrivers: 3,      // 3 wagon drivers per 100 soldiers
  waterCarriers: 2,     // 2 water carriers per 100 soldiers
  scouts: 2,            // 2 scouts per 100 soldiers
  messengers: 1,        // 1 messenger per 100 soldiers
  quartermasters: 1,    // 1 quartermaster per 100 soldiers
  stableMasters: 2,     // 2 stable masters per 100 cavalry
  siegeEngineers: 3,    // 3 siege engineers per 100 siege troops
  blacksmiths: 1,       // 1 blacksmith per 100 soldiers (field repair)
};

/** Equipment degradation per tick while moving (base rate) */
const EQUIPMENT_DEGRADATION_PER_TICK = {
  moving: 0.02,
  idle: -0.05,           // recovery when idle
  combat: 0.1,
  siege: 0.05,
};

/** Fatigue accumulation per tick while moving (base rate) */
const FATIGUE_PER_TICK = 0.08;
const FATIGUE_RECOVERY_PER_TICK = 0.3;

/** Disease risk factors */
const DISEASE_BASE_RISK = 0.001; // per tick
const DISEASE_MORALE_PENALTY = 15;
const DISEASE_CASUALTY_RATE = 0.5; // per day per infected soldier

/** Morale factors */
const MORALE_LOW_FOOD = 0.3;    // morale loss per tick when food < 20%
const MORALE_LOW_WATER = 0.5;   // morale loss per tick when water < 20%
const MORALE_HIGH_FATIGUE = 0.2; // morale loss per tick when fatigue > 70
const MORALE_COMBAT_READINESS_GAIN = 0.1; // gain when idle and well-supplied

// --- Army Creation ---

export interface ArmyCreationResult {
  army: ArmyState;
  resourcesCost: {
    gold: number;
    weapons: number;
    armor: number;
    horses: number;
    wagons: number;
    food: number;
    water: number;
    medicine: number;
  };
  warnings: string[];
}

export interface ArmyLogisticsReport {
  id: string;
  name: string;
  kingdomId: string;
  position: Position;
  totalPersonnel: number;
  soldiers: number;
  supportStaff: number;
  composition: ArmyComposition[];
  supplies: {
    food: number;
    water: number;
    medicine: number;
    repairMaterials: number;
    siegeAmmo: number;
  };
  supplyDaysRemaining: number;
  dailyConsumption: {
    food: number;
    water: number;
  };
  morale: number;
  fatigue: number;
  combatReadiness: number;
  equipmentCondition: number;
  horses: number;
  wagons: number;
  movementSpeed: number;
  communicationStatus: 'connected' | 'delayed' | 'lost';
  intelligenceQuality: number;
  currentOrder: string;
  flags: string[];
  weather: WeatherState;
  supportStaffNeeds: SupportStaffNeeds;
  estimatedArrival?: number; // ticks until destination
}

export interface SupportStaffNeeds {
  cooks: number;
  medics: number;
  nurses: number;
  wagonDrivers: number;
  waterCarriers: number;
  scouts: number;
  messengers: number;
  quartermasters: number;
  stableMasters: number;
  siegeEngineers: number;
  blacksmiths: number;
  totalNeeded: number;
  totalPresent: number;
  deficit: number;
}

/**
 * Calculate daily food and water consumption for an army composition.
 * Support staff (cooks, quartermasters) can reduce effective consumption.
 */
export function calculateArmyConsumption(composition: ArmyComposition[]): {
  food: number;
  water: number;
} {
  let totalFood = 0;
  let totalWater = 0;

  for (const unit of composition) {
    const cls = classMap[unit.classId];
    if (!cls) continue;

    totalFood += cls.foodConsumption * unit.count;
    totalWater += cls.waterConsumption * unit.count;
  }

  // Cooks improve food efficiency (better rationing, less waste)
  const cooks = composition.find(c => c.classId === 'cook')?.count ?? 0;
  const foodEfficiency = Math.min(0.2, cooks * 0.02); // max 20% reduction
  totalFood *= (1 - foodEfficiency);

  // Quartermasters improve supply management
  const quartermasters = composition.find(c => c.classId === 'quartermaster')?.count ?? 0;
  const supplyEfficiency = Math.min(0.15, quartermasters * 0.03);
  totalFood *= (1 - supplyEfficiency);
  totalWater *= (1 - supplyEfficiency);

  return { food: totalFood, water: totalWater };
}

/**
 * Calculate recommended support staff for a given army composition.
 */
export function calculateSupportStaffNeeds(composition: ArmyComposition[]): SupportStaffNeeds {
  const soldiers = composition
    .filter(c => classMap[c.classId]?.isMilitary)
    .reduce((sum, c) => sum + c.count, 0);

  const cavalry = composition
    .filter(c => classMap[c.classId]?.category === 'cavalry')
    .reduce((sum, c) => sum + c.count, 0);

  const siege = composition
    .filter(c => classMap[c.classId]?.category === 'siege')
    .reduce((sum, c) => sum + c.count, 0);

  const ratio = soldiers / 100;

  const needs: SupportStaffNeeds = {
    cooks: Math.max(1, Math.ceil(SUPPORT_RATIOS.cooks * ratio)),
    medics: Math.max(1, Math.ceil(SUPPORT_RATIOS.medics * ratio)),
    nurses: Math.max(1, Math.ceil(SUPPORT_RATIOS.nurses * ratio)),
    wagonDrivers: Math.max(1, Math.ceil(SUPPORT_RATIOS.wagonDrivers * ratio)),
    waterCarriers: Math.max(1, Math.ceil(SUPPORT_RATIOS.waterCarriers * ratio)),
    scouts: Math.max(1, Math.ceil(SUPPORT_RATIOS.scouts * ratio)),
    messengers: Math.max(1, Math.ceil(SUPPORT_RATIOS.messengers * ratio)),
    quartermasters: Math.max(1, Math.ceil(SUPPORT_RATIOS.quartermasters * ratio)),
    stableMasters: cavalry > 0 ? Math.max(1, Math.ceil(SUPPORT_RATIOS.stableMasters * (cavalry / 100))) : 0,
    siegeEngineers: siege > 0 ? Math.max(1, Math.ceil(SUPPORT_RATIOS.siegeEngineers * (siege / 100))) : 0,
    blacksmiths: Math.max(1, Math.ceil(SUPPORT_RATIOS.blacksmiths * ratio)),
    totalNeeded: 0,
    totalPresent: 0,
    deficit: 0,
  };

  needs.totalNeeded = Object.values(needs)
    .filter((v, i, arr) => i < arr.length - 3) // exclude totalNeeded, totalPresent, deficit
    .reduce((sum, v) => sum + v, 0);

  // Count what's actually present
  needs.totalPresent = composition
    .filter(c => classMap[c.classId]?.isSupport)
    .reduce((sum, c) => sum + c.count, 0);

  needs.deficit = Math.max(0, needs.totalNeeded - needs.totalPresent);

  return needs;
}

/**
 * Calculate the supply capacity of an army based on wagons and horses.
 */
export function calculateSupplyCapacity(wagons: number, horses: number): {
  foodCapacity: number;
  waterCapacity: number;
  totalCapacity: number;
} {
  // Each wagon can carry ~500 units of food or ~300 units of water
  const wagonFoodCapacity = wagons * 500;
  const wagonWaterCapacity = wagons * 300;

  // Horses can carry additional supplies (~50 units each)
  const horseCarryCapacity = horses * 50;

  return {
    foodCapacity: wagonFoodCapacity + horseCarryCapacity * 0.6,
    waterCapacity: wagonWaterCapacity + horseCarryCapacity * 0.4,
    totalCapacity: wagonFoodCapacity + wagonWaterCapacity + horseCarryCapacity,
  };
}

/**
 * Create a new army with full logistics setup.
 */
export function createArmyFactory(
  state: SimulationState,
  id: string,
  name: string,
  kingdomId: string,
  position: Position,
  composition: ArmyComposition[],
  options: {
    initialFoodDays?: number;
    initialWaterDays?: number;
    horses?: number;
    wagons?: number;
  } = {}
): ArmyState {
  const kingdom = state.kingdoms[kingdomId];
  if (!kingdom) {
    throw new Error(`Kingdom ${kingdomId} not found`);
  }

  const {
    initialFoodDays = 30,
    initialWaterDays = 15,
    horses = 0,
    wagons = 0,
  } = options;

  const consumption = calculateArmyConsumption(composition);
  const supplyCapacity = calculateSupplyCapacity(wagons, horses);

  // Calculate resource costs
  const soldiers = composition
    .filter(c => classMap[c.classId]?.isMilitary)
    .reduce((sum, c) => sum + c.count, 0);

  const totalPersonnel = composition.reduce((sum, c) => sum + c.count, 0);

  // Training cost
  let trainingCost = 0;
  for (const unit of composition) {
    const cls = classMap[unit.classId];
    if (cls) {
      trainingCost += cls.trainingCost * unit.count;
    }
  }

  // Equipment cost (weapons and armor per soldier)
  const weaponsNeeded = soldiers;
  const armorNeeded = soldiers;

  // Initial supplies
  const initialFood = Math.min(consumption.food * initialFoodDays, supplyCapacity.foodCapacity || consumption.food * initialFoodDays);
  const initialWater = Math.min(consumption.water * initialWaterDays, supplyCapacity.waterCapacity || consumption.water * initialWaterDays);

  // Calculate movement speed based on composition
  let baseSpeed = 2.0; // map units per tick for infantry
  const cavalryCount = composition
    .filter(c => classMap[c.classId]?.category === 'cavalry')
    .reduce((sum, c) => sum + c.count, 0);

  if (cavalryCount > 0) {
    const cavalryRatio = cavalryCount / soldiers;
    baseSpeed += cavalryRatio * 3.0; // cavalry adds speed
  }

  // Heavy armies (lots of wagons) move slower
  if (wagons > soldiers * 0.1) {
    baseSpeed *= 0.8;
  }

  // Calculate initial equipment condition
  const weaponsAvailable = kingdom.resources.weapons || 0;
  const armorAvailable = kingdom.resources.armor || 0;
  const equipmentRatio = Math.min(1, (weaponsAvailable + armorAvailable) / (soldiers * 2));
  // 0-100 based on how fully the army can be equipped. A kingdom with no
  // weapons/armor produces an under-equipped army (low condition), not a
  // half-equipped one.
  const equipmentCondition = equipmentRatio * 100;

  // Calculate morale based on support staff ratio
  const supportNeeds = calculateSupportStaffNeeds(composition);
  const supportRatio = supportNeeds.totalPresent / Math.max(1, supportNeeds.totalNeeded);
  const morale = 60 + supportRatio * 30; // 60-90 based on support staff

  const army: ArmyState = {
    id,
    name,
    kingdomId,
    position: { ...position },
    path: [],
    pathIndex: 0,
    composition: [...composition],
    supplies: {
      food: initialFood,
      water: initialWater,
      medicine: Math.max(10, soldiers * 0.1),
      repairMaterials: Math.max(10, soldiers * 0.05),
      siegeAmmo: 0,
    },
    supplyDaysRemaining: initialFood / Math.max(1, consumption.food),
    wagons,
    horses,
    morale,
    fatigue: 0,
    combatReadiness: 70,
    movementSpeed: baseSpeed,
    currentOrder: 'idle',
    ordersReceivedAt: state.tick,
    equipmentCondition,
    intelligenceQuality: 30 + (supportNeeds.scouts * 10), // scouts improve intelligence
    communicationStatus: 'connected',
    dailyConsumption: consumption,
    flags: [],
  };

  // Deduct resources from kingdom
  kingdom.resources.gold = (kingdom.resources.gold || 0) - trainingCost;
  kingdom.resources.weapons = (kingdom.resources.weapons || 0) - Math.min(weaponsNeeded, weaponsAvailable);
  kingdom.resources.armor = (kingdom.resources.armor || 0) - Math.min(armorNeeded, armorAvailable);
  kingdom.resources.horses = (kingdom.resources.horses || 0) - horses;
  kingdom.resources.wagons = (kingdom.resources.wagons || 0) - wagons;
  kingdom.resources.grain = (kingdom.resources.grain || 0) - initialFood * 0.5;
  kingdom.resources.fresh_water = (kingdom.resources.fresh_water || 0) - initialWater * 0.3;

  // Clamp resources
  Object.keys(kingdom.resources).forEach(key => {
    kingdom.resources[key] = Math.max(0, kingdom.resources[key]);
  });

  // Add to kingdom's army list
  kingdom.armies.push(army);

  // Add to simulation state
  state.armies[id] = army;

  return army;
}

/**
 * Calculate travel time and supply requirements for a route.
 */
export function calculateRouteLogistics(
  start: Position,
  end: Position,
  army: ArmyState,
  weather: WeatherState,
  season: number
): {
  estimatedTicks: number;
  estimatedDays: number;
  foodRequired: number;
  waterRequired: number;
  equipmentDegradation: number;
  fatigueGain: number;
  canComplete: boolean;
  warnings: string[];
} {
  const dist = distance(start, end);
  const effectiveSpeed = army.movementSpeed * weather.movementModifier;

  // Season modifiers
  const seasonMods = [1.0, 1.0, 0.9, 0.7]; // spring, summer, autumn, winter
  const speed = effectiveSpeed * seasonMods[season];

  const estimatedTicks = dist / Math.max(0.1, speed);
  const estimatedDays = estimatedTicks / 24;

  // Supply requirements
  const foodRequired = army.dailyConsumption.food * estimatedDays;
  const waterRequired = army.dailyConsumption.water * estimatedDays;

  // Equipment degradation
  const equipmentDegradation = estimatedTicks * EQUIPMENT_DEGRADATION_PER_TICK.moving * (1 / weather.movementModifier);

  // Fatigue
  const fatigueGain = Math.min(100, estimatedTicks * FATIGUE_PER_TICK);

  // Check feasibility
  const warnings: string[] = [];
  let canComplete = true;

  if (foodRequired > army.supplies.food) {
    warnings.push(`Insufficient food: need ${Math.round(foodRequired)}, have ${Math.round(army.supplies.food)}`);
    canComplete = false;
  }

  if (waterRequired > army.supplies.water) {
    warnings.push(`Insufficient water: need ${Math.round(waterRequired)}, have ${Math.round(army.supplies.water)}`);
    canComplete = false;
  }

  if (fatigueGain > 70) {
    warnings.push(`Army will arrive exhausted (fatigue: ${Math.round(fatigueGain)}%)`);
  }

  if (equipmentDegradation > 30) {
    warnings.push(`Equipment will degrade significantly (${Math.round(equipmentDegradation)}%)`);
  }

  if (weather.type === 'storm' || weather.type === 'blizzard') {
    warnings.push(`Severe weather will slow movement to ${Math.round(weather.movementModifier * 100)}%`);
  }

  if (season === 3) { // winter
    warnings.push('Winter conditions will slow movement and increase supply consumption');
  }

  return {
    estimatedTicks,
    estimatedDays,
    foodRequired,
    waterRequired,
    equipmentDegradation,
    fatigueGain,
    canComplete,
    warnings,
  };
}

/**
 * Generate a logistics report for an army.
 */
export function getArmyLogisticsReport(
  state: SimulationState,
  armyId: string
): ArmyLogisticsReport | null {
  const army = state.armies[armyId];
  if (!army) return null;

  const soldiers = army.composition
    .filter(c => classMap[c.classId]?.isMilitary)
    .reduce((sum, c) => sum + c.count, 0);

  const supportStaff = army.composition
    .filter(c => classMap[c.classId]?.isSupport)
    .reduce((sum, c) => sum + c.count, 0);

  const totalPersonnel = army.composition.reduce((sum, c) => sum + c.count, 0);

  const supportNeeds = calculateSupportStaffNeeds(army.composition);

  // Estimate arrival time if moving
  let estimatedArrival: number | undefined;
  if (army.currentOrder === 'moving' && army.path.length > 0) {
    const remaining = army.path.length - 1 - Math.floor(army.pathIndex);
    estimatedArrival = Math.ceil(remaining / army.movementSpeed);
  }

  return {
    id: army.id,
    name: army.name,
    kingdomId: army.kingdomId,
    position: { ...army.position },
    totalPersonnel,
    soldiers,
    supportStaff,
    composition: army.composition.map(c => ({ ...c })),
    supplies: { ...army.supplies },
    supplyDaysRemaining: army.supplyDaysRemaining,
    dailyConsumption: { ...army.dailyConsumption },
    morale: army.morale,
    fatigue: army.fatigue,
    combatReadiness: army.combatReadiness,
    equipmentCondition: army.equipmentCondition,
    horses: army.horses,
    wagons: army.wagons,
    movementSpeed: army.movementSpeed,
    communicationStatus: army.communicationStatus,
    intelligenceQuality: army.intelligenceQuality,
    currentOrder: army.currentOrder,
    flags: [...army.flags],
    weather: { ...state.weather },
    supportStaffNeeds: supportNeeds,
    estimatedArrival,
  };
}

// --- Movement Orders ---

/**
 * Move an army along a computed path.
 * Returns the logistics report for the planned route.
 */
export function moveArmy(
  state: SimulationState,
  armyId: string,
  destination: Position,
  options: {
    orderType?: 'move' | 'march' | 'forced_march';
  } = {}
): {
  path: Position[];
  logistics: ReturnType<typeof calculateRouteLogistics>;
} | null {
  const army = state.armies[armyId];
  if (!army) return null;

  const { orderType = 'move' } = options;

  // Build terrain cost grid for pathfinding
  const gridSize = 40;
  const grid: number[][] = [];

  for (let y = 0; y < gridSize; y++) {
    grid[y] = [];
    for (let x = 0; x < gridSize; x++) {
      const worldX = (x + 0.5) * (MAP_WIDTH / gridSize);
      const worldY = (y + 0.5) * (MAP_HEIGHT / gridSize);

      // Base terrain cost (simplified - would use actual terrain data)
      let cost = 1.0;

      // Mountain passes are harder
      if (worldX > 800 && worldX < 1200 && worldY < 400) {
        cost = 2.5; // mountainous region
      }

      // Deserts are harder
      if (worldX > 1500 && worldY > 700) {
        cost = 1.8;
      }

      // Marshes are slow
      if (worldX > 300 && worldX < 600 && worldY > 400 && worldY < 600) {
        cost = 2.0;
      }

      grid[y][x] = cost;
    }
  }

  const path = findPath(army.position, destination, grid, gridSize, MAP_WIDTH, MAP_HEIGHT);

  // Calculate logistics for the route
  const logistics = calculateRouteLogistics(
    army.position,
    destination,
    army,
    state.weather,
    state.season
  );

  // Apply order type modifiers
  let speedMultiplier = 1.0;
  let fatigueMultiplier = 1.0;

  if (orderType === 'march') {
    speedMultiplier = 1.3;
    fatigueMultiplier = 1.5;
  } else if (orderType === 'forced_march') {
    speedMultiplier = 1.6;
    fatigueMultiplier = 2.5;
  }

  // Set army to moving
  army.currentOrder = 'moving';
  army.path = path;
  army.pathIndex = 0;
  army.destination = { ...destination };
  army.ordersReceivedAt = state.tick;
  army.movementSpeed = army.movementSpeed * speedMultiplier;

  return { path, logistics };
}

/**
 * Cancel an army's current order.
 */
export function cancelArmyOrder(
  state: SimulationState,
  armyId: string
): void {
  const army = state.armies[armyId];
  if (!army) return;

  army.currentOrder = 'idle';
  army.path = [];
  army.pathIndex = 0;
  army.destination = undefined;
}

/**
 * Recalculate army communication status based on distance from capital.
 */
export function updateArmyCommunication(
  state: SimulationState,
  army: ArmyState
): void {
  const kingdom = state.kingdoms[army.kingdomId];
  if (!kingdom) return;

  // Find capital position
  const capital = Object.values(state.mapFeatures).find(
    f => f.kingdomId === army.kingdomId && (f.type === 'city' || f.type === 'castle')
  );

  if (!capital) return;

  const distToCapital = distance(army.position, capital.position);

  // Communication degrades with distance
  if (distToCapital < 200) {
    army.communicationStatus = 'connected';
  } else if (distToCapital < 500) {
    army.communicationStatus = 'delayed';
  } else {
    army.communicationStatus = 'lost';
  }

  // Messengers improve communication range
  const messengers = army.composition.find(c => c.classId === 'messenger')?.count ?? 0;
  if (messengers > 0) {
    const bonusRange = messengers * 50;
    if (distToCapital < 200 + bonusRange) {
      army.communicationStatus = 'connected';
    } else if (distToCapital < 500 + bonusRange) {
      army.communicationStatus = 'delayed';
    }
  }
}

// --- Weather Effects on Armies ---

/**
 * Apply weather-specific effects to an army during a tick.
 */
export function applyWeatherEffects(
  army: ArmyState,
  weather: WeatherState,
  season: number
): void {
  // Weather-specific effects
  switch (weather.type) {
    case 'rain':
    case 'storm':
      // Wet conditions degrade equipment faster
      army.equipmentCondition -= 0.05 * (weather.type === 'storm' ? 2 : 1);
      // Morale penalty for uncomfortable conditions
      army.morale -= 0.05 * weather.intensity / 100;
      break;

    case 'heatwave':
      // Increased water consumption
      army.supplies.water -= army.dailyConsumption.water * 0.5 / 24;
      // Fatigue increases faster
      army.fatigue += 0.05;
      break;

    case 'snow':
    case 'blizzard':
      // Movement is severely hampered
      army.movementSpeed *= 0.95;
      // Equipment degrades from cold
      army.equipmentCondition -= 0.03;
      // Morale penalty
      army.morale -= 0.1 * weather.intensity / 100;
      break;

    case 'fog':
      // Reduced intelligence quality
      army.intelligenceQuality = Math.max(0, army.intelligenceQuality - 0.1);
      break;

    case 'drought':
      // Water becomes scarce
      army.supplies.water -= army.dailyConsumption.water * 0.3 / 24;
      break;
  }

  // Season-specific effects
  if (season === 3) { // Winter
    // Cold weather effects
    army.fatigue += 0.02;
    army.equipmentCondition -= 0.01;

    // Disease risk increases in winter
    if (!army.flags.includes('diseased')) {
      const diseaseRisk = DISEASE_BASE_RISK * 2;
      if (Math.random() < diseaseRisk) {
        army.flags.push('diseased');
        army.morale -= DISEASE_MORALE_PENALTY;
      }
    }
  } else if (season === 1) { // Summer
    // Heat effects
    army.fatigue += 0.01;
  }

  // Disease effects
  if (army.flags.includes('diseased')) {
    army.morale -= 0.1;
    army.combatReadiness -= 0.2;

    // Disease spreads if no medics
    const medics = army.composition.find(c => c.classId === 'medic')?.count ?? 0;
    const nurses = army.composition.find(c => c.classId === 'nurse')?.count ?? 0;

    if (medics > 0 || nurses > 0) {
      // Medical staff can cure disease over time
      const cureRate = (medics * 0.01 + nurses * 0.005);
      if (Math.random() < cureRate) {
        army.flags = army.flags.filter(f => f !== 'diseased');
      }
    }
  }

  // Clamp values
  army.morale = Math.max(0, Math.min(100, army.morale));
  army.fatigue = Math.max(0, Math.min(100, army.fatigue));
  army.combatReadiness = Math.max(0, Math.min(100, army.combatReadiness));
  army.equipmentCondition = Math.max(0, Math.min(100, army.equipmentCondition));
  army.supplies.food = Math.max(0, army.supplies.food);
  army.supplies.water = Math.max(0, army.supplies.water);
}

// --- Equipment Degradation ---

/**
 * Apply equipment degradation and repair during a tick.
 */
export function applyEquipmentEffects(
  army: ArmyState,
  weather: WeatherState
): void {
  // Base degradation rate depends on activity
  let degradationRate = 0;

  switch (army.currentOrder) {
    case 'moving':
      degradationRate = EQUIPMENT_DEGRADATION_PER_TICK.moving;
      break;
    case 'idle':
      degradationRate = EQUIPMENT_DEGRADATION_PER_TICK.idle; // recovery
      break;
    case 'siege':
      degradationRate = EQUIPMENT_DEGRADATION_PER_TICK.siege;
      break;
    case 'defending':
      degradationRate = EQUIPMENT_DEGRADATION_PER_TICK.combat * 0.5;
      break;
  }

  // Weather accelerates degradation
  if (weather.type === 'rain' || weather.type === 'storm') {
    degradationRate *= 1.5;
  } else if (weather.type === 'snow' || weather.type === 'blizzard') {
    degradationRate *= 1.3;
  }

  // Blacksmiths can repair equipment in the field
  const blacksmiths = army.composition.find(c => c.classId === 'blacksmith')?.count ?? 0;
  if (blacksmiths > 0 && army.currentOrder !== 'moving') {
    const repairRate = blacksmiths * 0.1;
    degradationRate -= repairRate;
  }

  // Repair materials limit repair capacity
  if (blacksmiths > 0 && army.supplies.repairMaterials <= 0) {
    degradationRate *= 1.5; // can't repair without materials
  }

  army.equipmentCondition = Math.max(0, Math.min(100, army.equipmentCondition - degradationRate));

  // Equipment condition affects combat readiness
  if (army.equipmentCondition < 30) {
    army.combatReadiness = Math.max(0, army.combatReadiness - 0.2);
  }
}

// --- Fatigue System ---

/**
 * Apply fatigue effects during a tick.
 */
export function applyFatigueEffects(
  army: ArmyState,
  weather: WeatherState
): void {
  if (army.currentOrder === 'moving') {
    // Fatigue accumulates during movement
    let fatigueRate = FATIGUE_PER_TICK;

    // Terrain and weather affect fatigue
    fatigueRate *= (1 / weather.movementModifier);

    // Scouts reduce fatigue (better route finding)
    const scouts = army.composition.find(c => c.classId === 'scout')?.count ?? 0;
    if (scouts > 0) {
      fatigueRate *= (1 - Math.min(0.3, scouts * 0.05));
    }

    army.fatigue = Math.min(100, army.fatigue + fatigueRate);
  } else if (army.currentOrder === 'idle') {
    // Fatigue recovers when idle
    let recoveryRate = FATIGUE_RECOVERY_PER_TICK;

    // Medics and nurses speed recovery
    const medics = army.composition.find(c => c.classId === 'medic')?.count ?? 0;
    const nurses = army.composition.find(c => c.classId === 'nurse')?.count ?? 0;
    recoveryRate += (medics + nurses) * 0.02;

    // Good food speeds recovery
    if (army.supplies.food > army.dailyConsumption.food * 7) {
      recoveryRate *= 1.2;
    }

    army.fatigue = Math.max(0, army.fatigue - recoveryRate);
  }

  // High fatigue affects movement and combat
  if (army.fatigue > 70) {
    army.movementSpeed *= 0.95;
    army.combatReadiness = Math.max(0, army.combatReadiness - 0.1);
    army.morale = Math.max(0, army.morale - 0.1);
  }
}

// --- Morale System ---

/**
 * Apply morale effects during a tick.
 */
export function applyMoraleEffects(
  army: ArmyState,
  weather: WeatherState
): void {
  // Supply-based morale
  if (army.supplies.food < army.dailyConsumption.food * 2) {
    army.morale -= MORALE_LOW_FOOD;
  }

  if (army.supplies.water < army.dailyConsumption.water * 1) {
    army.morale -= MORALE_LOW_WATER;
  }

  // Fatigue-based morale
  if (army.fatigue > 70) {
    army.morale -= MORALE_HIGH_FATIGUE;
  }

  // Idle recovery
  if (army.currentOrder === 'idle' &&
      army.supplies.food > army.dailyConsumption.food * 7 &&
      army.supplies.water > army.dailyConsumption.water * 3) {
    army.morale += MORALE_COMBAT_READINESS_GAIN;
  }

  // Cooks improve morale
  const cooks = army.composition.find(c => c.classId === 'cook')?.count ?? 0;
  if (cooks > 0 && army.supplies.food > 0) {
    army.morale += cooks * 0.02;
  }

  // Clamp morale
  army.morale = Math.max(0, Math.min(100, army.morale));
}