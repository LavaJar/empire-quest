// ============================================================
// Empire Quest - Encounter & Siege Resolution Module
// ============================================================
// Logistics-first combat: outcomes emerge from supply, fatigue,
// equipment, weather, terrain, intelligence, and support staff.
// ============================================================

import type {
  SimulationState,
  ArmyState,
  Position,
  WeatherState,
  BuildingState,
  SiegeState,
  KingdomState,
} from '../types';
import { classMap } from '../../data/classes';
import { distance } from '../utils/pathfinding';
import { getArmyLogisticsReport } from './army';

// --- Encounter Types ---

export type EncounterType =
  | 'skirmish'
  | 'battle'
  | 'siege'
  | 'raid'
  | 'ambush'
  | 'pursuit'
  | 'reinforcement'
  | 'withdrawal';

export interface EncounterReport {
  id: string;
  type: EncounterType;
  tick: number;
  position: Position;
  weather: WeatherState;
  season: number;

  attacker: {
    armyId: string;
    name: string;
    kingdomId: string;
    position: Position;
    totalPersonnel: number;
    soldiers: number;
    supportStaff: number;
    morale: number;
    fatigue: number;
    combatReadiness: number;
    equipmentCondition: number;
    supplyDaysRemaining: number;
    food: number;
    water: number;
    intelligenceQuality: number;
  };

  defender: {
    armyId?: string;
    name?: string;
    kingdomId: string;
    position: Position;
    totalPersonnel: number;
    soldiers: number;
    supportStaff: number;
    morale: number;
    fatigue: number;
    combatReadiness: number;
    equipmentCondition: number;
    supplyDaysRemaining: number;
    food: number;
    water: number;
    defensiveStructures: number; // 0-100
    siegePreparation: number; // 0-100
  };

  outcome: {
    winner: string; // kingdomId or 'draw'
    attackerCasualties: number;
    defenderCasualties: number;
    attackerFatigueGain: number;
    defenderFatigueGain: number;
    attackerEquipmentLoss: number;
    defenderEquipmentLoss: number;
    territoryChanged: boolean;
    structureDamaged: boolean;
    loot: { resourceId: string; amount: number }[];
    description: string;
  };

  factors: {
    supplyAdvantage: number; // -1 to 1 (negative favors defender)
    moraleAdvantage: number;
    fatigueAdvantage: number;
    equipmentAdvantage: number;
    terrainAdvantage: number;
    weatherAdvantage: number;
    intelligenceAdvantage: number;
    supportStaffAdvantage: number;
    defensiveStructureAdvantage: number;
  };
}

// --- Encounter Resolution ---

/**
 * Check if two armies are close enough to encounter each other.
 */
export function armiesCanEncounter(
  armyA: ArmyState,
  armyB: ArmyState,
  encounterRange: number = 50
): boolean {
  return distance(armyA.position, armyB.position) < encounterRange;
}

/**
 * Resolve an encounter between two armies using logistics-first resolution.
 */
export function resolveEncounter(
  state: SimulationState,
  attackerArmyId: string,
  defenderArmyId: string,
  encounterType: EncounterType = 'battle'
): EncounterReport {
  const attacker = state.armies[attackerArmyId];
  const defender = state.armies[defenderArmyId];

  if (!attacker || !defender) {
    throw new Error('One or both armies not found');
  }

  const report = buildEncounterReport(state, attacker, defender, encounterType);

  // Calculate combat power based on logistics
  const attackerPower = calculateCombatPower(attacker, false, state.weather, state.season);
  const defenderPower = calculateCombatPower(defender, true, state.weather, state.season);

  // Determine outcome
  const powerRatio = attackerPower / Math.max(1, defenderPower);

  // Apply randomness (logistics should dominate, but luck plays a role)
  const luckFactor = 0.8 + Math.random() * 0.4; // 0.8 to 1.2
  const adjustedRatio = powerRatio * luckFactor;

  // Calculate casualties
  const attackerCasualties = Math.floor(defenderPower * 0.1 * (1 / Math.max(0.1, adjustedRatio)));
  const defenderCasualties = Math.floor(attackerPower * 0.1 * adjustedRatio);

  // Determine winner
  let winner: string;
  if (adjustedRatio > 1.5) {
    winner = attacker.kingdomId; // Decisive victory
  } else if (adjustedRatio > 1.0) {
    winner = attacker.kingdomId; // Tactical victory
  } else if (adjustedRatio > 0.7) {
    winner = 'draw'; // Pyrrhic or stalemate
  } else {
    winner = defender.kingdomId; // Defender wins
  }

  // Apply consequences
  applyEncounterConsequences(state, attacker, defender, winner, attackerCasualties, defenderCasualties);

  report.outcome = {
    winner,
    attackerCasualties,
    defenderCasualties,
    attackerFatigueGain: 10 + Math.random() * 20,
    defenderFatigueGain: 10 + Math.random() * 20,
    attackerEquipmentLoss: 5 + Math.random() * 15,
    defenderEquipmentLoss: 5 + Math.random() * 15,
    territoryChanged: winner === attacker.kingdomId && adjustedRatio > 2.0,
    structureDamaged: false,
    loot: calculateLoot(state, winner, attacker, defender),
    description: generateEncounterDescription(winner, adjustedRatio, encounterType),
  };

  report.factors = calculateFactors(attacker, defender, state);

  return report;
}

/**
 * Resolve a siege using logistics-first resolution.
 */
export function resolveSiege(
  state: SimulationState,
  attackerArmyId: string,
  targetBuildingId: string,
  defenderKingdomId: string
): EncounterReport {
  const attacker = state.armies[attackerArmyId];
  if (!attacker) {
    throw new Error('Attacker army not found');
  }

  const targetBuilding = findBuilding(state, targetBuildingId);
  const defenderKingdom = state.kingdoms[defenderKingdomId];

  if (!targetBuilding || !defenderKingdom) {
    throw new Error('Target building or defender kingdom not found');
  }

  // Build defender profile from building and garrison
  const defenderArmy = findDefendingArmy(state, defenderKingdomId, targetBuildingId);

  const report = buildEncounterReport(
    state,
    attacker,
    defenderArmy || createVirtualDefender(defenderKingdom, targetBuilding),
    'siege'
  );

  // Siege-specific calculations
  const siegePower = calculateSiegePower(attacker, targetBuilding, state.weather, state.season);
  const defensePower = calculateDefensePower(targetBuilding, defenderArmy, defenderKingdom, state.weather, state.season);

  const powerRatio = siegePower / Math.max(1, defensePower);

  // Sieges take time - calculate duration
  const siegeDuration = Math.max(24, Math.floor(720 / powerRatio)); // 1-30 days

  // Determine outcome
  const luckFactor = 0.85 + Math.random() * 0.3; // Less luck in sieges
  const adjustedRatio = powerRatio * luckFactor;

  let winner: string;
  if (adjustedRatio > 2.0) {
    winner = attacker.kingdomId; // Decisive siege victory
  } else if (adjustedRatio > 1.2) {
    winner = attacker.kingdomId; // Siege successful
  } else if (adjustedRatio > 0.8) {
    winner = 'draw'; // Stalemate
  } else {
    winner = defenderKingdomId; // Siege broken
  }

  // Apply siege consequences
  applySiegeConsequences(state, attacker, targetBuilding, defenderKingdom, winner, adjustedRatio);

  report.outcome = {
    winner,
    attackerCasualties: Math.floor(attacker.composition.reduce((s, c) => s + c.count, 0) * 0.05 * (1 / adjustedRatio)),
    defenderCasualties: Math.floor((defenderArmy?.composition.reduce((s, c) => s + c.count, 0) || 50) * 0.1 * adjustedRatio),
    attackerFatigueGain: 20 + Math.random() * 30,
    defenderFatigueGain: 15 + Math.random() * 25,
    attackerEquipmentLoss: 10 + Math.random() * 20,
    defenderEquipmentLoss: 10 + Math.random() * 20,
    territoryChanged: winner === attacker.kingdomId,
    structureDamaged: true,
    loot: calculateLoot(state, winner, attacker, defenderArmy || createVirtualDefender(defenderKingdom, targetBuilding)),
    description: generateSiegeDescription(winner, adjustedRatio, siegeDuration),
  };

  report.factors = calculateFactors(attacker, defenderArmy || createVirtualDefender(defenderKingdom, targetBuilding), state);

  return report;
}

// --- Combat Power Calculation ---

/**
 * Calculate combat power based on logistics-first principles.
 * Unit matchups contribute, but logistics dominate.
 */
function calculateCombatPower(
  army: ArmyState,
  isDefender: boolean,
  weather: WeatherState,
  season: number
): number {
  const report = getArmyLogisticsReport({
    tick: 0, day: 1, hour: 6, season, year: 1,
    speed: 'normal', kingdoms: {}, armies: { [army.id]: army },
    messages: {}, alerts: [], diplomaticRelations: {},
    marketPrices: {}, weather, mapFeatures: {}, roads: {},
    territories: [], sieges: {}, vaults: {}, convoys: {}, education: {}, populationIndexes: {}, nationalPolicies: {}, kingReputation: {}, logisticsPolicies: {}, reportingAccuracy: {}, config: { tickRate: 100, ticksPerDay: 24, ticksPerHour: 1, speed: 'normal', seed: 42 },
  } as SimulationState, army.id);

  if (!report) return 0;

  // Base combat power from unit composition
  let basePower = 0;
  for (const unit of army.composition) {
    const cls = classMap[unit.classId];
    if (cls?.combatStats) {
      basePower += (cls.combatStats.attack + cls.combatStats.defense) * unit.count * 0.5;
    }
  }

  // --- LOGISTICS MULTIPLIERS (these dominate) ---

  // Supply multiplier (0.2 to 1.5)
  const supplyMultiplier = calculateSupplyMultiplier(army);

  // Morale multiplier (0.3 to 1.3)
  const moraleMultiplier = 0.3 + (army.morale / 100) * 1.0;

  // Fatigue penalty (0.4 to 1.0)
  const fatigueMultiplier = 1.0 - (army.fatigue / 100) * 0.6;

  // Equipment condition multiplier (0.3 to 1.2)
  const equipmentMultiplier = 0.3 + (army.equipmentCondition / 100) * 0.9;

  // Weather modifier
  const weatherMultiplier = weather.combatModifier;

  // Season modifier
  const seasonMultiplier = [1.0, 1.0, 0.9, 0.8][season];

  // Support staff bonus (0 to 0.5)
  const supportBonus = calculateSupportStaffBonus(army);

  // Intelligence bonus (0 to 0.3)
  const intelligenceBonus = army.intelligenceQuality / 100 * 0.3;

  // Terrain bonus for defender
  const terrainBonus = isDefender ? 0.2 : 0;

  // Distance from home (communication delay penalty)
  const communicationPenalty = army.communicationStatus === 'lost' ? 0.7 :
                                army.communicationStatus === 'delayed' ? 0.85 : 1.0;

  // Calculate final power
  let power = basePower *
    supplyMultiplier *
    moraleMultiplier *
    fatigueMultiplier *
    equipmentMultiplier *
    weatherMultiplier *
    seasonMultiplier *
    communicationPenalty *
    (1 + supportBonus + intelligenceBonus + terrainBonus);

  // A starving, exhausted, poorly-equipped army should be nearly powerless
  // even if it has lots of soldiers
  if (army.supplies.food < army.dailyConsumption.food) {
    power *= 0.3; // Starving army
  }
  if (army.supplies.water < army.dailyConsumption.water * 0.5) {
    power *= 0.4; // Dehydrated army
  }
  if (army.fatigue > 80) {
    power *= 0.5; // Exhausted army
  }
  if (army.equipmentCondition < 20) {
    power *= 0.4; // Broken equipment
  }

  return Math.max(0, power);
}

/**
 * Calculate supply multiplier based on army's supply status.
 */
function calculateSupplyMultiplier(army: ArmyState): number {
  const foodRatio = army.supplies.food / Math.max(1, army.dailyConsumption.food * 30);
  const waterRatio = army.supplies.water / Math.max(1, army.dailyConsumption.water * 15);

  // Both food and water matter
  const supplyRatio = Math.min(foodRatio, waterRatio);

  if (supplyRatio > 2.0) return 1.3; // Well-supplied
  if (supplyRatio > 1.0) return 1.0; // Adequately supplied
  if (supplyRatio > 0.5) return 0.7; // Low supplies
  if (supplyRatio > 0.2) return 0.4; // Critical supplies
  return 0.2; // Starving
}

/**
 * Calculate support staff bonus.
 */
function calculateSupportStaffBonus(army: ArmyState): number {
  let bonus = 0;

  // Medics reduce casualties
  const medics = army.composition.find(c => c.classId === 'medic')?.count ?? 0;
  bonus += Math.min(0.15, medics * 0.02);

  // Cooks improve morale and efficiency
  const cooks = army.composition.find(c => c.classId === 'cook')?.count ?? 0;
  bonus += Math.min(0.1, cooks * 0.015);

  // Scouts provide intelligence
  const scouts = army.composition.find(c => c.classId === 'scout')?.count ?? 0;
  bonus += Math.min(0.1, scouts * 0.02);

  // Quartermasters improve supply management
  const quartermasters = army.composition.find(c => c.classId === 'quartermaster')?.count ?? 0;
  bonus += Math.min(0.1, quartermasters * 0.02);

  // Engineers improve siege capability
  const engineers = army.composition.find(c => c.classId === 'siege_engineer')?.count ?? 0;
  bonus += Math.min(0.15, engineers * 0.02);

  return bonus;
}

// --- Siege Power Calculation ---

function calculateSiegePower(
  attacker: ArmyState,
  target: BuildingState,
  weather: WeatherState,
  season: number
): number {
  const basePower = calculateCombatPower(attacker, false, weather, season);

  // Siege equipment bonus
  const siegeEngineers = attacker.composition.find(c => c.classId === 'siege_engineer')?.count ?? 0;
  const siegeBonus = 1 + (siegeEngineers * 0.1);

  // Siege ammo availability
  const ammoBonus = attacker.supplies.siegeAmmo > 0 ? 1.2 : 0.8;

  // Supply lines matter more in sieges
  const supplyBonus = attacker.supplyDaysRemaining > 30 ? 1.3 :
                      attacker.supplyDaysRemaining > 15 ? 1.0 :
                      attacker.supplyDaysRemaining > 7 ? 0.7 : 0.4;

  return basePower * siegeBonus * ammoBonus * supplyBonus;
}

function calculateDefensePower(
  building: BuildingState,
  garrison: ArmyState | null,
  kingdom: KingdomState,
  weather: WeatherState,
  season: number
): number {
  // Building integrity
  const integrityPower = building.overallCondition / 100 * 1000;

  // Garrison power
  const garrisonPower = garrison ? calculateCombatPower(garrison, true, weather, season) : 0;

  // Kingdom reserves
  const reservePower = (kingdom.resources.weapons || 0) * 0.5 +
                       (kingdom.resources.armor || 0) * 0.5;

  // Food reserves for siege
  const foodReserves = (kingdom.resources.grain || 0) +
                       (kingdom.resources.bread || 0) +
                       (kingdom.resources.fish || 0);
  const foodBonus = foodReserves > kingdom.population * 30 ? 1.3 :
                    foodReserves > kingdom.population * 15 ? 1.0 :
                    foodReserves > kingdom.population * 7 ? 0.7 : 0.4;

  return (integrityPower + garrisonPower + reservePower) * foodBonus;
}

// --- Consequences ---

function applyEncounterConsequences(
  state: SimulationState,
  attacker: ArmyState,
  defender: ArmyState,
  winner: string,
  attackerCasualties: number,
  defenderCasualties: number
): void {
  // Apply casualties
  applyCasualties(attacker, attackerCasualties);
  applyCasualties(defender, defenderCasualties);

  // Apply fatigue
  attacker.fatigue = Math.min(100, attacker.fatigue + 15 + Math.random() * 20);
  defender.fatigue = Math.min(100, defender.fatigue + 10 + Math.random() * 15);

  // Apply equipment damage
  attacker.equipmentCondition = Math.max(0, attacker.equipmentCondition - 5 - Math.random() * 10);
  defender.equipmentCondition = Math.max(0, defender.equipmentCondition - 5 - Math.random() * 10);

  // Morale effects
  if (winner === attacker.kingdomId) {
    attacker.morale = Math.min(100, attacker.morale + 10);
    defender.morale = Math.max(0, defender.morale - 15);
  } else if (winner === defender.kingdomId) {
    defender.morale = Math.min(100, defender.morale + 10);
    attacker.morale = Math.max(0, attacker.morale - 15);
  }

  // Retreat loser
  if (winner === defender.kingdomId) {
    retreatArmy(state, attacker);
  } else if (winner === attacker.kingdomId) {
    retreatArmy(state, defender);
  }
}

function applySiegeConsequences(
  state: SimulationState,
  attacker: ArmyState,
  target: BuildingState,
  defender: KingdomState,
  winner: string,
  powerRatio: number
): void {
  // Attacker fatigue and equipment damage
  attacker.fatigue = Math.min(100, attacker.fatigue + 25 + Math.random() * 25);
  attacker.equipmentCondition = Math.max(0, attacker.equipmentCondition - 10 - Math.random() * 15);

  if (winner === attacker.kingdomId) {
    // Building damaged
    target.overallCondition = Math.max(0, target.overallCondition - 30 - Math.random() * 40);

    // Transfer control
    target.kingdomId = attacker.kingdomId;

    // Defender morale hit
    defender.loyalty = Math.max(0, defender.loyalty - 10);
    defender.stability = Math.max(0, defender.stability - 15);
  } else {
    // Attacker morale hit
    attacker.morale = Math.max(0, attacker.morale - 20);

    // Retreat
    retreatArmy(state, attacker);
  }
}

function applyCasualties(army: ArmyState, casualties: number): void {
  // Distribute casualties proportionally across military units
  const militaryUnits = army.composition.filter(c => classMap[c.classId]?.isMilitary);
  const totalMilitary = militaryUnits.reduce((sum, c) => sum + c.count, 0);

  if (totalMilitary === 0) return;

  const casualtyRatio = Math.min(0.5, casualties / totalMilitary); // Max 50% casualties

  for (const unit of militaryUnits) {
    const unitCasualties = Math.floor(unit.count * casualtyRatio);
    unit.count = Math.max(0, unit.count - unitCasualties);
  }

  // Remove empty units
  army.composition = army.composition.filter(c => c.count > 0);
}

function retreatArmy(state: SimulationState, army: ArmyState): void {
  army.currentOrder = 'idle';
  army.path = [];
  army.pathIndex = 0;
  army.destination = undefined;
  army.morale = Math.max(0, army.morale - 10);
}

// --- Utility Functions ---

function buildEncounterReport(
  state: SimulationState,
  attacker: ArmyState,
  defender: ArmyState,
  encounterType: EncounterType
): EncounterReport {
  const attackerReport = getArmyLogisticsReport(state, attacker.id);
  const defenderReport = getArmyLogisticsReport(state, defender.id);

  return {
    id: `encounter_${attacker.id}_${defender.id}_${state.tick}`,
    type: encounterType,
    tick: state.tick,
    position: { ...attacker.position },
    weather: { ...state.weather },
    season: state.season,

    attacker: {
      armyId: attacker.id,
      name: attacker.name,
      kingdomId: attacker.kingdomId,
      position: { ...attacker.position },
      totalPersonnel: attackerReport?.totalPersonnel || 0,
      soldiers: attackerReport?.soldiers || 0,
      supportStaff: attackerReport?.supportStaff || 0,
      morale: attacker.morale,
      fatigue: attacker.fatigue,
      combatReadiness: attacker.combatReadiness,
      equipmentCondition: attacker.equipmentCondition,
      supplyDaysRemaining: attacker.supplyDaysRemaining,
      food: attacker.supplies.food,
      water: attacker.supplies.water,
      intelligenceQuality: attacker.intelligenceQuality,
    },

    defender: {
      armyId: defender.id,
      name: defender.name,
      kingdomId: defender.kingdomId,
      position: { ...defender.position },
      totalPersonnel: defenderReport?.totalPersonnel || 0,
      soldiers: defenderReport?.soldiers || 0,
      supportStaff: defenderReport?.supportStaff || 0,
      morale: defender.morale,
      fatigue: defender.fatigue,
      combatReadiness: defender.combatReadiness,
      equipmentCondition: defender.equipmentCondition,
      supplyDaysRemaining: defender.supplyDaysRemaining,
      food: defender.supplies.food,
      water: defender.supplies.water,
      defensiveStructures: 0,
      siegePreparation: 0,
    },

    outcome: {
      winner: 'draw',
      attackerCasualties: 0,
      defenderCasualties: 0,
      attackerFatigueGain: 0,
      defenderFatigueGain: 0,
      attackerEquipmentLoss: 0,
      defenderEquipmentLoss: 0,
      territoryChanged: false,
      structureDamaged: false,
      loot: [],
      description: '',
    },

    factors: {
      supplyAdvantage: 0,
      moraleAdvantage: 0,
      fatigueAdvantage: 0,
      equipmentAdvantage: 0,
      terrainAdvantage: 0,
      weatherAdvantage: 0,
      intelligenceAdvantage: 0,
      supportStaffAdvantage: 0,
      defensiveStructureAdvantage: 0,
    },
  };
}

function calculateFactors(
  attacker: ArmyState,
  defender: ArmyState,
  state: SimulationState
): EncounterReport['factors'] {
  return {
    supplyAdvantage: (attacker.supplyDaysRemaining - defender.supplyDaysRemaining) / 30,
    moraleAdvantage: (attacker.morale - defender.morale) / 100,
    fatigueAdvantage: (defender.fatigue - attacker.fatigue) / 100,
    equipmentAdvantage: (attacker.equipmentCondition - defender.equipmentCondition) / 100,
    terrainAdvantage: 0, // TODO: based on terrain at encounter location
    weatherAdvantage: 0, // TODO: based on weather effects on each army
    intelligenceAdvantage: (attacker.intelligenceQuality - defender.intelligenceQuality) / 100,
    supportStaffAdvantage: 0, // TODO: based on support staff ratios
    defensiveStructureAdvantage: 0, // TODO: based on defensive structures
  };
}

function calculateLoot(
  state: SimulationState,
  winner: string,
  attacker: ArmyState,
  defender: ArmyState
): { resourceId: string; amount: number }[] {
  const loot: { resourceId: string; amount: number }[] = [];

  if (winner === attacker.kingdomId) {
    // Attacker loots from defender's kingdom
    const defenderKingdom = state.kingdoms[defender.kingdomId];
    if (defenderKingdom) {
      const goldLoot = Math.floor((defenderKingdom.resources.gold || 0) * 0.05);
      if (goldLoot > 0) {
        loot.push({ resourceId: 'gold', amount: goldLoot });
        defenderKingdom.resources.gold -= goldLoot;
      }
    }
  } else if (winner === defender.kingdomId) {
    // Defender loots from attacker's supplies
    const foodLoot = Math.floor(attacker.supplies.food * 0.2);
    if (foodLoot > 0) {
      loot.push({ resourceId: 'grain', amount: foodLoot });
      attacker.supplies.food -= foodLoot;
    }
  }

  return loot;
}

function generateEncounterDescription(
  winner: string,
  powerRatio: number,
  encounterType: EncounterType
): string {
  if (powerRatio > 2.0) {
    return `Decisive ${winner === 'draw' ? 'stalemate' : 'victory'} in ${encounterType}. The winning force dominated through superior logistics and positioning.`;
  } else if (powerRatio > 1.2) {
    return `Tactical ${winner === 'draw' ? 'stalemate' : 'victory'} in ${encounterType}. Supply lines and morale proved decisive.`;
  } else if (powerRatio > 0.8) {
    return `Hard-fought ${encounterType} ending in ${winner === 'draw' ? 'stalemate' : 'narrow victory'}. Both sides suffered from logistical strain.`;
  } else {
    return `The ${encounterType} ended poorly due to supply failures and exhausted troops. Logistics determined the outcome.`;
  }
}

function generateSiegeDescription(
  winner: string,
  powerRatio: number,
  duration: number
): string {
  const days = Math.floor(duration / 24);

  if (powerRatio > 2.0) {
    return `The siege lasted ${days} days before the defenders surrendered. Superior siege engineering and unbroken supply lines overwhelmed the garrison.`;
  } else if (powerRatio > 1.2) {
    return `After ${days} days of siege, the walls fell. The attackers' quartermasters kept the army fed while the defenders starved.`;
  } else if (powerRatio > 0.8) {
    return `The ${days}-day siege ended in stalemate. Both sides exhausted their supplies, and the attackers withdrew.`;
  } else {
    return `The siege was broken after ${days} days. The attackers' supply lines collapsed, and disease spread through their ranks.`;
  }
}

// --- Helper Functions ---

function findBuilding(state: SimulationState, buildingId: string): BuildingState | null {
  for (const kingdom of Object.values(state.kingdoms)) {
    const building = kingdom.buildings.find(b => b.id === buildingId);
    if (building) return building;
  }
  return null;
}

function findDefendingArmy(
  state: SimulationState,
  kingdomId: string,
  buildingId: string
): ArmyState | null {
  // Find armies belonging to the defender kingdom near the building
  const building = findBuilding(state, buildingId);
  if (!building) return null;

  for (const army of Object.values(state.armies)) {
    if (army.kingdomId === kingdomId &&
        distance(army.position, building.position) < 100) {
      return army;
    }
  }
  return null;
}

function createVirtualDefender(
  kingdom: KingdomState,
  building: BuildingState
): ArmyState {
  // Create a virtual army representing the building's garrison
  return {
    id: `virtual_defender_${building.id}`,
    name: `${building.name} Garrison`,
    kingdomId: kingdom.def.id,
    position: { ...building.position },
    path: [],
    pathIndex: 0,
    composition: [
      { classId: 'infantry', count: 50 * building.level },
    ],
    supplies: {
      food: (kingdom.resources.grain || 0) * 0.1,
      water: (kingdom.resources.fresh_water || 0) * 0.1,
      medicine: (kingdom.resources.medicine || 0) * 0.1,
      repairMaterials: (kingdom.resources.tools || 0) * 0.1,
      siegeAmmo: 0,
    },
    supplyDaysRemaining: 30,
    wagons: 0,
    horses: 0,
    morale: 60,
    fatigue: 0,
    combatReadiness: 70,
    movementSpeed: 0,
    currentOrder: 'defending',
    ordersReceivedAt: 0,
    equipmentCondition: building.overallCondition,
    intelligenceQuality: 20,
    communicationStatus: 'connected',
    dailyConsumption: { food: 5, water: 5 },
    flags: ['defending'],
  };
}

// --- Process Encounters ---

/**
 * Check for and process encounters during a tick.
 */
export function processEncounters(state: SimulationState): void {
  const armies = Object.values(state.armies);

  for (let i = 0; i < armies.length; i++) {
    for (let j = i + 1; j < armies.length; j++) {
      const armyA = armies[i];
      const armyB = armies[j];

      // Skip if same kingdom
      if (armyA.kingdomId === armyB.kingdomId) continue;

      // Skip if not both moving/idle near each other
      if (!armiesCanEncounter(armyA, armyB)) continue;

      // Determine attacker and defender
      const attacker = armyA.currentOrder === 'moving' ? armyA : armyB;
      const defender = attacker === armyA ? armyB : armyA;

      // Resolve encounter
      const report = resolveEncounter(state, attacker.id, defender.id, 'battle');

      // Log the encounter
      state.alerts.push({
        id: `encounter_${report.id}`,
        kingdomId: attacker.kingdomId,
        type: 'encounter',
        title: `Battle: ${attacker.name} vs ${defender.name}`,
        description: report.outcome.description,
        priority: 'critical',
        tick: state.tick,
        read: false,
        category: 'military',
      });
    }
  }
}

// Export types and functions already handled by inline exports