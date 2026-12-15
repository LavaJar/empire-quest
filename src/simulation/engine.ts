import { SimulationState, KingdomState, ArmyState, Message, Alert, MarketPrice, WeatherState, ResourceStock, BuildingState, DiplomaticRelation, SiegeState, SimulationConfig, Position } from '../types';
import kingdoms, { kingdomMap } from '../../data/kingdoms';
import { resourceDefs } from '../../data/resources';
import { classMap } from '../../data/classes';
import { communicationDefs } from '../../data/communications';
import { simplexNoise } from '../utils/noise';
import { eventEngine } from '../events/engine';
import {
  createFoodShortage,
  createWeatherChange,
  createCastleFallen,
  createProductionComplete,
  createCaravanRaided,
  createStormDamage,
} from '../events/factory';
import type { StructuralDamage, CasualtyReport, ResourceChange, TerritoryChange, DiplomaticConsequence } from '../events/types';
import {
  createArmyFactory,
  moveArmy as moveArmyAction,
  cancelArmyOrder,
  applyWeatherEffects,
  applyEquipmentEffects,
  applyFatigueEffects,
  applyMoraleEffects,
  updateArmyCommunication,
  calculateArmyConsumption,
  getArmyLogisticsReport,
} from './army';
import { processBuildings } from './buildings';
import { processTrade } from './trade';
import { processEncounters } from './encounters';
import { processPhysicalEconomy, createVault } from './physicalEconomy';

// --- Seeded RNG (Mulberry32) ---
export function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// --- Pure time advancement (exported for unit testing) ---
// 1 tick = 1 in-game hour. 90 days per season, 4 seasons (360 days) per year.
export function computeTime(tick: number, ticksPerDay: number = 24): {
  hour: number; day: number; season: number; year: number;
} {
  const totalHours = tick;
  const hoursPerDay = ticksPerDay;
  const hour = totalHours % hoursPerDay;
  const totalDays = Math.floor(totalHours / hoursPerDay) + 1;
  const dayInSeason = totalDays % 90;
  const seasonIndex = Math.floor((totalDays - 1) / 90) % 4;
  const yearIndex = Math.floor((totalDays - 1) / 360) + 1;
  return { hour, day: dayInSeason || 90, season: seasonIndex, year: yearIndex };
}

// --- Simulation Config ---
export const DEFAULT_CONFIG: SimulationConfig = {
  tickRate: 1000, // ms per tick at normal speed (1 tick = 1 in-game hour, slower deliberate pace)
  ticksPerDay: 24, // 1 tick = 1 hour
  ticksPerHour: 1,
  speed: 'paused', // Start paused so the player can see the world
  seed: 42,
};

export const SPEED_MULTIPLIERS: Record<string, number> = {
  paused: 0,
  normal: 1,
  fast: 2,
  very_fast: 4,
};

// --- Initialize Simulation ---
export function createInitialState(config: Partial<SimulationConfig> = {}): SimulationState {
  // Reset the module-level alert tracker so a new game starts fresh
  resetAlertTracker();
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const rng = mulberry32(cfg.seed);

  const kingdomsState: Record<string, KingdomState> = {};
  const armies: Record<string, ArmyState> = {};
  const marketPrices: Record<string, MarketPrice> = {};
  const diplomaticRelations: Record<string, DiplomaticRelation> = {};
  const vaults: SimulationState['vaults'] = {};
  const education: SimulationState['education'] = {};
  const populationIndexes: SimulationState['populationIndexes'] = {};
  const nationalPolicies: SimulationState['nationalPolicies'] = {};
  const kingReputation: SimulationState['kingReputation'] = {};
  const logisticsPolicies: SimulationState['logisticsPolicies'] = {};
  const reportingAccuracy: SimulationState['reportingAccuracy'] = {};

  // Initialize kingdoms
  kingdoms.forEach(kDef => {
    kingdomsState[kDef.id] = {
      def: kDef,
      resources: { ...kDef.startingResources },
      population: kDef.startingPopulation,
      workforce: {},
      buildings: [],
      armies: [],
      treasury: kDef.startingResources.gold || 0,
      physicalWealth: {},
      accessibleWealth: kDef.startingResources.gold || 0,
      loyalty: 70 + Math.floor(rng() * 20),
      stability: 60 + Math.floor(rng() * 25),
      corruption: 10 + Math.floor(rng() * 20),
      dailyIncome: 0,
      dailyExpense: 0,
    };
  });

  // Create physical institutions. The capital treasury receives starting stock;
  // a castle vault provides a separately defensible local reserve.
  kingdoms.forEach((kDef, index) => {
    const capitalPosition = { x: 300 + (index % 3) * 600, y: 300 + Math.floor(index / 3) * 500 };
    const capital = createVault(kDef.id, `${kDef.id}_capital`, 'capital_treasury', capitalPosition);
    capital.wealth = { ...capital.wealth, ...kDef.startingResources };
    capital.lastVerifiedAmount = { ...capital.wealth };
    const castle = createVault(kDef.id, `${kDef.id}_castle`, 'castle_vault', { x: capitalPosition.x + 50, y: capitalPosition.y + 50 });
    vaults[capital.id] = capital; vaults[castle.id] = castle;
    kingdomsState[kDef.id].physicalWealth = { [capital.id]: capital.wealth.gold, [castle.id]: 0 };
    education[kDef.id] = Object.fromEntries(['agriculture', 'administration', 'medicine', 'engineering'].map(id => [id, { id, name: id[0].toUpperCase() + id.slice(1), level: 0, knowledge: 0, institutions: 0, scholars: 0, investment: 0, lastInvestmentAt: 0, decayRate: .01 }]));
    populationIndexes[kDef.id] = { literacy:35, health:65, nutrition:70, morale:70, loyalty:kingdomsState[kDef.id].loyalty, fear:20, prosperity:55, inequality:35, corruption:kingdomsState[kDef.id].corruption, publicSafety:60, employment:65, militarySupport:60, confidenceInKing:65, innovation:25, administrativeEfficiency:45 };
    nationalPolicies[kDef.id] = { taxRate:'moderate', taxEnforcement:'moderate', militarySpending:50, educationSpending:30, agriculturalInvestment:50, infrastructureSpending:40, healthcareSpending:35, antiCorruption:40, tradeOpenness:50, borderSecurity:50, noblePrivileges:50, merchantFreedom:50, religiousAuthority:50, governorAutonomy:40, conscriptionLevel:30, militaryWages:50 };
    kingReputation[kDef.id] = { traits: {}, overall:65, lastUpdated:0 };
    logisticsPolicies[kDef.id] = { automationLevel:'manual', rules:[] };
    reportingAccuracy[kDef.id] = { confirmed:50, estimated:40, missing:10, lastVerified:0, delay:24 };
  });

  // Initialize market prices
  Object.entries(resourceDefs).forEach(([id, def]) => {
    marketPrices[id] = {
      resourceId: def.id,
      price: def.baseMarketValue * (0.8 + rng() * 0.4),
      trend: 'stable' as const,
      lastUpdated: 0,
    };
  });

  // Initialize diplomatic relations (all pairs)
  for (let i = 0; i < kingdoms.length; i++) {
    for (let j = i + 1; j < kingdoms.length; j++) {
      const key = `${kingdoms[i].id}_${kingdoms[j].id}`;
      diplomaticRelations[key] = {
        kingdomA: kingdoms[i].id,
        kingdomB: kingdoms[j].id,
        trust: 30 + Math.floor(rng() * 40),
        fear: 10 + Math.floor(rng() * 20),
        dependence: 5 + Math.floor(rng() * 15),
        grievance: 0,
        tradeValue: 0,
        militaryValue: 20 + Math.floor(rng() * 30),
        culturalCompatibility: 30 + Math.floor(rng() * 40),
        territorialConflict: 5 + Math.floor(rng() * 15),
        reliability: 50 + Math.floor(rng() * 30),
        pacts: [],
        lastInteraction: 0,
      };
    }
  }

  // Weather
  const weather: WeatherState = {
    type: 'clear',
    intensity: 0,
    duration: 24,
    movementModifier: 1.0,
    supplyModifier: 1.0,
    combatModifier: 1.0,
    productionModifier: 1.0,
  };

  return {
    tick: 0,
    day: 1,
    hour: 6,
    season: 0,
    year: 1,
    speed: cfg.speed,
    kingdoms: kingdomsState,
    armies,
    messages: {},
    alerts: [],
    diplomaticRelations,
    marketPrices,
    weather,
    mapFeatures: {},
    roads: {},
    territories: [],
    sieges: {},
    config: cfg,
    vaults, convoys: {}, education, populationIndexes, nationalPolicies, kingReputation, logisticsPolicies, reportingAccuracy,
  };
}

// --- Simulation Tick ---
export function simulationTick(state: SimulationState): SimulationState {
  if (state.speed === 'paused') return state;

  // Use structured clone for immutable updates (avoids deep JSON clone)
  const newState = structuredClone(state) as SimulationState;
  newState.tick += 1; // Always advance by 1 — speed is handled in the game loop

  // Update time — track total hours to avoid skipping day boundaries
  const time = computeTime(newState.tick, newState.config.ticksPerDay);
  newState.hour = time.hour;
  newState.day = time.day;
  newState.season = time.season;
  newState.year = time.year;

  // Run simulation systems
  processProduction(newState);
  processConsumption(newState);
  processMarkets(newState);
  processBuildings(newState);
  processArmies(newState);
  processMessages(newState);
  processWeather(newState);
  processTrade(newState);
  processNPCDecisions(newState);
  processDiplomacy(newState);
  processSieges(newState);
  processEncounters(newState);
  processPhysicalEconomy(newState);
  generateAlerts(newState);

  return newState;
}

// --- Production ---
function processProduction(state: SimulationState) {
  Object.values(state.kingdoms).forEach(kingdom => {
    let tickIncome = 0;
    let tickExpense = 0;

    // Base gold income — per-day rate, divided into per-tick amounts
    tickIncome += 50 / state.config.ticksPerDay;

    // Process workforce production
    Object.entries(kingdom.workforce).forEach(([classId, count]) => {
      if (count <= 0) return;
      const cls = classMap[classId];
      if (!cls) return;

      // Pay wages — per-day rate, divided into per-tick amounts
      tickExpense += cls.wages * count / state.config.ticksPerDay;

      // Apply production effects — per-day rates, divided into per-tick amounts
      cls.effects.forEach(effect => {
        if (effect.type === 'production' && effect.target && effect.perPerson) {
          const dailyAmount = effect.value * count;
          const traitBonus = kingdom.def.traits.reduce((bonus, trait) => {
            if (trait.effect.target === effect.target || trait.effect.target === 'all') {
              return bonus + trait.effect.value;
            }
            return bonus;
          }, 0);
          const weatherMod = state.weather.productionModifier;
          const perTickAmount = (dailyAmount * (1 + traitBonus) * weatherMod) / state.config.ticksPerDay;
          kingdom.resources[effect.target] = (kingdom.resources[effect.target] || 0) + perTickAmount;
        }
      });
    });

    // Seasonal production modifiers — applied once per day, not per tick
    if (state.tick % state.config.ticksPerDay === 0) {
      const seasonMods = getSeasonProductionMods(state.season);
      Object.entries(seasonMods).forEach(([resource, mod]) => {
        kingdom.resources[resource] = (kingdom.resources[resource] || 0) * (1 + (mod ?? 0));
      });
    }

    // Reset daily accumulators at day boundary BEFORE adding this tick's
    // amounts, so dailyIncome/dailyExpense always reflect the current day's
    // totals including the current tick.
    if (state.tick % state.config.ticksPerDay === 0 && state.tick > 0) {
      kingdom.dailyIncome = 0;
      kingdom.dailyExpense = 0;
    }

    // Accumulate daily totals from per-tick amounts
    kingdom.dailyIncome += tickIncome;
    kingdom.dailyExpense += tickExpense;

    // Apply to treasury every tick (per-tick amounts, not per-day)
    kingdom.treasury += tickIncome - tickExpense;
    if (kingdom.treasury < 0) kingdom.treasury = 0;
  });
}

// --- Consumption ---
function processConsumption(state: SimulationState) {
  Object.values(state.kingdoms).forEach(kingdom => {
    // Population food consumption — per-tick rate scaled by population
    // Each person needs ~0.3 food/day, divided across ticks
    const foodConsumption = kingdom.population * 0.000125; // per tick → ~0.3/day per person
    kingdom.resources.grain = (kingdom.resources.grain || 0) - foodConsumption * 0.6;
    kingdom.resources.bread = (kingdom.resources.bread || 0) - foodConsumption * 0.3;
    kingdom.resources.fish = (kingdom.resources.fish || 0) - foodConsumption * 0.05;
    kingdom.resources.preserved_fish = (kingdom.resources.preserved_fish || 0) - foodConsumption * 0.05;

    // Water consumption — each person needs ~0.5 water/day
    const waterConsumption = kingdom.population * 0.00002; // per tick → ~0.5/day per person
    kingdom.resources.fresh_water = (kingdom.resources.fresh_water || 0) - waterConsumption;

    // Natural water replenishment — ~0.4/day per person (small deficit → need wells)
    kingdom.resources.fresh_water = (kingdom.resources.fresh_water || 0) + kingdom.population * 0.0000167;

    // Spoilage
    Object.entries(kingdom.resources).forEach(([resourceId, amount]) => {
      const def = resourceDefs[resourceId as keyof typeof resourceDefs];
      if (def && def.spoilageDays > 0 && amount > 0) {
        const spoilRate = 1 / (def.spoilageDays * state.config.ticksPerDay);
        kingdom.resources[resourceId] = Math.max(0, amount - amount * spoilRate);
      }
    });

    // Clamp resources — prevent negative values and runaway accumulation.
    // Storage caps prevent astronomical resource values that break the economy.
    Object.keys(kingdom.resources).forEach(key => {
      let amount = kingdom.resources[key];
      if (amount < 0) amount = 0;
      // Cap based on resource type: perishables cap low, durable goods cap higher.
      const def = resourceDefs[key as keyof typeof resourceDefs];
      if (def) {
        if (def.spoilageDays > 0) {
          // Perishable resources cap at 100 days of consumption for this kingdom
          const dailyUse = kingdom.population * 0.3;
          amount = Math.min(amount, dailyUse * 100);
        } else {
          // Non-perishable resources cap at a high but finite value
          amount = Math.min(amount, 10_000_000);
        }
      }
      kingdom.resources[key] = amount;
    });
  });
}

// --- Markets ---
function processMarkets(state: SimulationState) {
  const rng = mulberry32(state.tick);

  Object.entries(state.marketPrices).forEach(([resourceId, price]) => {
    // Random price fluctuation
    const fluctuation = (rng() - 0.5) * 0.05;
    let newPrice = price.price * (1 + fluctuation);

    // Supply-demand pressure
    let totalSupply = 0;
    let totalDemand = 0;
    Object.values(state.kingdoms).forEach(kingdom => {
      totalSupply += kingdom.resources[resourceId] || 0;
      const clsCount = Object.values(kingdom.workforce).reduce((a, b) => a + b, 0);
      totalDemand += clsCount * 0.1;
    });

    if (totalSupply > totalDemand * 2) newPrice *= 0.98; // surplus
    else if (totalSupply < totalDemand * 0.5) newPrice *= 1.02; // shortage

    newPrice = Math.max(0.01, Math.min(newPrice, resourceDefs[resourceId as keyof typeof resourceDefs]?.baseMarketValue * 5 || 100));

    price.price = newPrice;
    price.trend = fluctuation > 0.01 ? 'rising' : fluctuation < -0.01 ? 'falling' : 'stable';
    price.lastUpdated = state.tick;
  });
}

// --- Armies ---
function processArmies(state: SimulationState) {
  Object.values(state.armies).forEach(army => {
    if (army.currentOrder === 'moving' && army.path.length > 0) {
      // Move along path. Effective speed (map units/tick) = base speed ×
      // weather × supply/fatigue penalties. This is a per-tick calculation;
      // army.movementSpeed is never mutated.
      const baseSpeed = army.movementSpeed * state.weather.movementModifier;
      let effectiveSpeed = baseSpeed;
      if (army.supplies.food < 50) effectiveSpeed *= 0.98;
      if (army.fatigue > 70) effectiveSpeed *= 0.95;

      if (army.pathIndex >= army.path.length - 1) {
        army.position = army.path[army.path.length - 1];
        army.currentOrder = 'idle';
        army.pathIndex = 0;
        army.path = [];
      } else {
        const idx = Math.floor(army.pathIndex);
        const frac = army.pathIndex - idx;
        const from = army.path[idx];
        const to = army.path[Math.min(idx + 1, army.path.length - 1)];
        army.position = {
          x: from.x + (to.x - from.x) * frac,
          y: from.y + (to.y - from.y) * frac,
        };
        // Advance pathIndex in MAP UNITS, not path points. Each path segment
        // spans one grid cell (~50 map units), so moving at `effectiveSpeed`
        // map units/tick means advancing pathIndex by effectiveSpeed/segDist.
        // (Previously pathIndex advanced by effectiveSpeed directly, making
        // armies cross the entire continent in ~2 ticks.)
        const segDist = Math.hypot(to.x - from.x, to.y - from.y) || 1;
        army.pathIndex += effectiveSpeed / segDist;
      }

      // Supply consumption
      const consumptionMod = state.weather.supplyModifier;
      army.supplies.food -= army.dailyConsumption.food * consumptionMod / state.config.ticksPerDay;
      army.supplies.water -= army.dailyConsumption.water * consumptionMod / state.config.ticksPerDay;

      // Check supply status
      army.supplyDaysRemaining = army.supplies.food / (army.dailyConsumption.food || 1);

      // Apply penalties for low supplies — use temporary modifiers instead of
      // permanently degrading the army's base movementSpeed (which would make
      // long-marching armies permanently crippled with no recovery path).
      if (army.supplies.food < 50) {
        army.morale = Math.max(0, army.morale - 0.5);
        army.combatReadiness = Math.max(0, army.combatReadiness - 0.3);
        // Movement penalty is applied via the speed variable below, not by mutating
        // army.movementSpeed permanently.
      }
      if (army.supplies.water < 20) {
        army.morale = Math.max(0, army.morale - 1.0);
        army.combatReadiness = Math.max(0, army.combatReadiness - 0.5);
      }

      // Fatigue
      army.fatigue = Math.min(100, army.fatigue + 0.1);
      if (army.fatigue > 70) {
        // Fatigue slows effective speed but does not permanently reduce base speed.
        army.morale = Math.max(0, army.morale - 0.2);
      }
    } else if (army.currentOrder === 'idle') {
      // Recovery when idle
      army.fatigue = Math.max(0, army.fatigue - 0.5);
      army.morale = Math.min(100, army.morale + 0.1);
      army.combatReadiness = Math.min(100, army.combatReadiness + 0.2);
    }

    // Apply weather, equipment, fatigue, and morale effects
    applyWeatherEffects(army, state.weather, state.season);
    applyEquipmentEffects(army, state.weather);
    applyFatigueEffects(army, state.weather);
    applyMoraleEffects(army, state.weather);
    updateArmyCommunication(state, army);

    // Clamp values
    army.morale = Math.max(0, Math.min(100, army.morale));
    army.fatigue = Math.max(0, Math.min(100, army.fatigue));
    army.combatReadiness = Math.max(0, Math.min(100, army.combatReadiness));
    army.supplies.food = Math.max(0, army.supplies.food);
    army.supplies.water = Math.max(0, army.supplies.water);
  });
}

// --- Messages ---
function processMessages(state: SimulationState) {
  Object.values(state.messages).forEach(msg => {
    if (msg.deliveredAt !== undefined) return;

    const commDef = communicationDefs[msg.method];
    const dist = distance(msg.fromPosition, msg.toPosition);
    const speed = commDef.speed * (commDef.weatherSensitive ? state.weather.movementModifier : 1);

    msg.travelProgress += (speed / Math.max(dist, 1)) * 100;

    if (msg.travelProgress >= 100) {
      msg.deliveredAt = state.tick;
      msg.travelProgress = 100;
    }
  });
}

// --- Weather ---
function processWeather(state: SimulationState) {
  state.weather.duration -= 1;
  if (state.weather.duration <= 0) {
    const rng = mulberry32(state.tick + 999);
    const weatherTypes: WeatherState['type'][] = ['clear', 'partly_cloudy', 'cloudy', 'rain', 'storm', 'fog', 'heatwave'];
    const weights = [30, 20, 15, 15, 5, 10, 5];

    let total = weights.reduce((a, b) => a + b, 0);
    let r = rng() * total;
    let newWeather: WeatherState['type'] = 'clear';
    for (let i = 0; i < weatherTypes.length; i++) {
      r -= weights[i];
      if (r <= 0) { newWeather = weatherTypes[i]; break; }
    }

    state.weather = getWeatherState(newWeather, rng);
  }
}

function getWeatherState(type: WeatherState['type'], rng: () => number): WeatherState {
  const configs: Record<string, Partial<WeatherState>> = {
    clear: { intensity: 0, movementModifier: 1.0, supplyModifier: 1.0, combatModifier: 1.0, productionModifier: 1.1 },
    partly_cloudy: { intensity: 20, movementModifier: 1.0, supplyModifier: 1.0, combatModifier: 1.0, productionModifier: 1.0 },
    cloudy: { intensity: 40, movementModifier: 0.95, supplyModifier: 1.0, combatModifier: 1.0, productionModifier: 0.95 },
    rain: { intensity: 60, movementModifier: 0.8, supplyModifier: 0.9, combatModifier: 0.9, productionModifier: 0.9 },
    storm: { intensity: 80, movementModifier: 0.5, supplyModifier: 0.7, combatModifier: 0.7, productionModifier: 0.8 },
    fog: { intensity: 50, movementModifier: 0.7, supplyModifier: 1.0, combatModifier: 0.8, productionModifier: 1.0 },
    heatwave: { intensity: 70, movementModifier: 0.85, supplyModifier: 0.8, combatModifier: 0.9, productionModifier: 0.85 },
    drought: { intensity: 80, movementModifier: 0.9, supplyModifier: 0.7, combatModifier: 1.0, productionModifier: 0.7 },
    snow: { intensity: 60, movementModifier: 0.6, supplyModifier: 0.8, combatModifier: 0.85, productionModifier: 0.8 },
    blizzard: { intensity: 90, movementModifier: 0.3, supplyModifier: 0.5, combatModifier: 0.5, productionModifier: 0.6 },
  };
  const cfg = configs[type] || configs.clear;
  return {
    type,
    intensity: cfg.intensity || 0,
    duration: 6 + Math.floor(rng() * 24),
    movementModifier: cfg.movementModifier || 1.0,
    supplyModifier: cfg.supplyModifier || 1.0,
    combatModifier: cfg.combatModifier || 1.0,
    productionModifier: cfg.productionModifier || 1.0,
  };
}

// --- NPC Decisions ---
function processNPCDecisions(state: SimulationState) {
  // Run every 12 ticks (half day)
  if (state.tick % 12 !== 0) return;

  const rng = mulberry32(state.tick + 12345);

  Object.values(state.kingdoms).forEach(kingdom => {
    if (kingdom.def.isPlayer) return;

    // Check for critical shortages
    const foodTotal = (kingdom.resources.grain || 0) + (kingdom.resources.bread || 0) +
      (kingdom.resources.fish || 0) + (kingdom.resources.preserved_fish || 0);

    if (foodTotal < kingdom.population * 0.5) {
      // NPC needs food - may seek trade
      seekTradePartners(state, kingdom, 'food', rng);
    }

    // Check for military shortages
    const weaponsTotal = (kingdom.resources.weapons || 0) + (kingdom.resources.armor || 0);
    if (weaponsTotal < 50) {
      seekTradePartners(state, kingdom, 'military', rng);
    }

    // Random diplomatic actions
    if (rng() < 0.05) {
      proposeRandomPact(state, kingdom, rng);
    }
  });
}

function seekTradePartners(state: SimulationState, kingdom: KingdomState, need: string, rng: () => number) {
  const otherKingdoms = Object.values(state.kingdoms).filter(k => k.def.id !== kingdom.def.id);
  const partner = otherKingdoms[Math.floor(rng() * otherKingdoms.length)];
  if (!partner) return;

  const relKey = getRelKey(kingdom.def.id, partner.def.id);
  const rel = state.diplomaticRelations[relKey];
  if (!rel) return;

  // Check if partner has surplus
  let hasSurplus = false;
  if (need === 'food') {
    hasSurplus = (partner.resources.grain || 0) > partner.population * 2;
  } else if (need === 'military') {
    hasSurplus = (partner.resources.weapons || 0) > 200;
  }

  if (hasSurplus && rel.trust > 20) {
    // Use tryFireAlert for deduplication instead of pushing directly
    tryFireAlert(state, 'trade_proposal', kingdom.def.id, partner.def.id, () => ({
      kingdomId: kingdom.def.id,
      type: 'trade_proposal',
      title: `${partner.def.name} Proposes Trade`,
      description: `${partner.def.name} would like to trade ${need === 'food' ? 'military supplies' : 'food'} with ${kingdom.def.name}.`,
      priority: 'important',
      tick: state.tick,
      read: false,
      category: 'diplomatic',
    }));
  }
}

function proposeRandomPact(state: SimulationState, kingdom: KingdomState, rng: () => number) {
  const otherKingdoms = Object.values(state.kingdoms).filter(k => k.def.id !== kingdom.def.id);
  const partner = otherKingdoms[Math.floor(rng() * otherKingdoms.length)];
  if (!partner) return;

  const relKey = getRelKey(kingdom.def.id, partner.def.id);
  const rel = state.diplomaticRelations[relKey];
  if (!rel || rel.trust < 40) return;

  const pactTypes = ['non_aggression', 'trade_agreement', 'shared_intelligence'];
  const pactType = pactTypes[Math.floor(rng() * pactTypes.length)];

  // Use tryFireAlert for deduplication instead of pushing directly
  tryFireAlert(state, 'pact_proposal', kingdom.def.id, partner.def.id, () => ({
    kingdomId: kingdom.def.id,
    type: 'pact_proposal',
    title: `${partner.def.name} Proposes ${pactType.replace('_', ' ')}`,
    description: `${partner.def.name} has proposed a ${pactType.replace('_', ' ')} pact.`,
    priority: 'important',
    tick: state.tick,
    read: false,
    category: 'diplomatic',
  }));
}

// --- Diplomacy ---
function processDiplomacy(state: SimulationState) {
  Object.values(state.diplomaticRelations).forEach(rel => {
    // Trust decays slowly without interaction
    if (state.tick - rel.lastInteraction > 48) {
      rel.trust = Math.max(0, rel.trust - 0.1);
    }

    // Pacts affect trust
    rel.pacts.forEach(pact => {
      if (pact.active) {
        rel.trust = Math.min(100, rel.trust + 0.05);
        rel.tradeValue += 1;
      }
    });
  });
}

// --- Sieges ---
function processSieges(state: SimulationState) {
  Object.values(state.sieges).forEach(siege => {
    if (siege.status !== 'active') return;

    // Attacker deals damage to random sections
    const defender = state.kingdoms[siege.defenderKingdomId];
    if (!defender) return;

    const targetBuilding = defender.buildings.find(b => b.id === siege.targetBuildingId);
    if (!targetBuilding || !targetBuilding.sections) return;

    const rng = mulberry32(state.tick + siege.id.charCodeAt(0));
    const section = targetBuilding.sections[Math.floor(rng() * targetBuilding.sections.length)];
    if (section) {
      const damage = 0.5 + rng() * 1.5;
      section.integrity = Math.max(0, section.integrity - damage);

      if (section.integrity <= 0) {
        siege.status = 'breached';
      }
    }

    // Defender repairs
    const repairRate = 0.2;
    targetBuilding.sections.forEach(s => {
      if (s.integrity < s.maxIntegrity && s.canRepair) {
        s.integrity = Math.min(s.maxIntegrity, s.integrity + repairRate);
      }
    });
  });
}

// --- Alerts & Events (with deduplication, cooldowns, aggregation, and suppression) ---

// Alert tracking for deduplication
interface AlertTrack {
  lastFired: number; // tick
  count: number;
  alertId: string;
  priority: Alert['priority'];
}

// Global alert tracker — reset when a new game starts.
// This is module-level state; call resetAlertTracker() from createInitialState().
const alertTracker: Map<string, AlertTrack> = new Map();

export function resetAlertTracker(): void {
  alertTracker.clear();
}

// Cooldowns per alert type (in ticks)
const ALERT_COOLDOWNS: Record<string, number> = {
  food_shortage: 48, // 2 days
  water_shortage: 48,
  army_supplies_low: 24, // 1 day
  weather_change: 12,
  trade_proposal: 24,
  pact_proposal: 48,
  siege_breach: 24,
  army_morale_low: 24,
};

// Maximum alerts per tick to prevent flooding
const MAX_ALERTS_PER_TICK = 5;
// Maximum critical alerts per tick — even critical alerts are capped to prevent
// a crisis from completely filling the queue and burying older important alerts.
const MAX_CRITICAL_PER_TICK = 8;

function getAlertKey(type: string, kingdomId: string, extra?: string): string {
  return `${type}::${kingdomId}${extra ? `::${extra}` : ''}`;
}

// Priority suppression: if there are critical alerts already this tick,
// suppress routine alerts to keep the queue readable.
function shouldSuppressAlert(state: SimulationState, priority: Alert['priority'], type: string): boolean {
  const totalThisTick = state.alerts.filter(a => a.tick === state.tick).length;
  const criticalThisTick = state.alerts.filter(
    a => a.tick === state.tick && a.priority === 'critical'
  ).length;

  if (priority === 'critical') {
    // Even critical alerts are capped to prevent total queue flooding
    if (criticalThisTick >= MAX_CRITICAL_PER_TICK) return true;
    return false;
  }

  // If 2+ critical alerts this tick, suppress non-critical alerts
  if (criticalThisTick >= 2) return true;

  // If total alerts this tick >= MAX_ALERTS_PER_TICK, suppress anything non-critical
  if (totalThisTick >= MAX_ALERTS_PER_TICK) return true;

  return false;
}

function tryFireAlert(
  state: SimulationState,
  type: string,
  kingdomId: string,
  extra: string,
  factory: () => Omit<Alert, 'id'>
): void {
  const key = getAlertKey(type, kingdomId, extra);
  const cooldown = ALERT_COOLDOWNS[type] ?? 24;
  const existing = alertTracker.get(key);
  const alertData = factory();

  // Priority suppression check
  if (shouldSuppressAlert(state, alertData.priority, type)) return;

  if (existing && (state.tick - existing.lastFired) < cooldown) {
    // Update the existing alert's description with escalation info instead of creating a new one
    existing.count++;
    const existingAlert = state.alerts.find(a => a.id === existing.alertId);
    if (existingAlert) {
      const daysRemaining = Math.max(1, Math.ceil((cooldown - (state.tick - existing.lastFired)) / state.config.ticksPerDay));
      // Escalate priority if condition persists
      if (existing.count > 3 && existingAlert.priority !== 'critical') {
        existingAlert.priority = 'critical';
      }
      existingAlert.description = `${alertData.description} (alert ${existing.count} — ${daysRemaining} days until reassessment)`;
    }
    return;
  }

  const alert: Alert = {
    ...alertData,
    id: `${type}_${state.tick}_${kingdomId}${extra ? `_${extra}` : ''}`,
  };

  state.alerts.push(alert);
  alertTracker.set(key, { lastFired: state.tick, count: 1, alertId: alert.id, priority: alert.priority });

  // Expire old trackers (older than 360 ticks = 15 days)
  if (alertTracker.size > 200) {
    for (const [k, v] of alertTracker) {
      if (state.tick - v.lastFired > 360) {
        alertTracker.delete(k);
      }
    }
  }
}

function generateAlerts(state: SimulationState) {
  // Food shortage alert — with ETA
  Object.values(state.kingdoms).forEach(kingdom => {
    const foodTotal = (kingdom.resources.grain || 0) + (kingdom.resources.bread || 0) +
      (kingdom.resources.fish || 0) + (kingdom.resources.preserved_fish || 0);
    const dailyConsumption = kingdom.population * 0.003; // ~0.3/day per person
    const daysRemaining = dailyConsumption > 0 ? Math.round(foodTotal / dailyConsumption) : 999;

    if (foodTotal < kingdom.population * 0.3 && daysRemaining < 14) {
      tryFireAlert(state, 'food_shortage', kingdom.def.id, '', () => ({
        kingdomId: kingdom.def.id,
        type: 'food_shortage',
        title: `Food Shortage in ${kingdom.def.name}`,
        description: `${kingdom.def.name} has ~${daysRemaining} days of food remaining.`,
        priority: daysRemaining < 3 ? 'critical' : 'important',
        tick: state.tick,
        read: false,
        category: 'economic',
      }));
    }
  });

  // Water shortage
  Object.values(state.kingdoms).forEach(kingdom => {
    const water = kingdom.resources.fresh_water || 0;
    if (water < kingdom.population * 0.05) {
      tryFireAlert(state, 'water_shortage', kingdom.def.id, '', () => ({
        kingdomId: kingdom.def.id,
        type: 'water_shortage',
        title: `Water Shortage in ${kingdom.def.name}`,
        description: `${kingdom.def.name} water reserves critically low.`,
        priority: 'critical',
        tick: state.tick,
        read: false,
        category: 'health',
      }));
    }
  });

  // Army supply alerts
  Object.values(state.armies).forEach(army => {
    if (army.supplyDaysRemaining < 3) {
      tryFireAlert(state, 'army_supplies_low', army.kingdomId, army.id, () => ({
        kingdomId: army.kingdomId,
        type: 'army_supplies_low',
        title: `${army.name} Running Low`,
        description: `${army.name} has ${Math.floor(army.supplyDaysRemaining)} days of food remaining.`,
        priority: 'critical',
        tick: state.tick,
        read: false,
        category: 'military',
      }));
    }
  });

  // Limit alerts to 50 most recent
  if (state.alerts.length > 50) {
    state.alerts = state.alerts.slice(-50);
  }
}

// --- Season ---
function getSeasonProductionMods(season: number): Partial<Record<string, number>> {
  const seasons = [
    { grain: 0.2, fresh_water: 0.1 }, // Spring
    { grain: 0.3, timber: 0.1 }, // Summer
    { grain: 0.5, fresh_water: -0.1 }, // Autumn (harvest)
    { grain: -0.3, fresh_water: -0.2, timber: -0.2 }, // Winter
  ];
  return seasons[season] || {};
}

// --- Utility ---
function distance(a: Position, b: Position): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

function getRelKey(a: string, b: string): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

// --- Exports for store and UI ---
export {
  createArmyFactory,
  moveArmy,
  cancelArmyOrder,
  calculateArmyConsumption,
  getArmyLogisticsReport,
} from './army';

export {
  startConstruction,
  assignWorkers,
  upgradeBuilding,
  buildingDefs,
} from './buildings';

export {
  proposeTrade,
  acceptTrade,
  rejectTrade,
  sendTradeDelivery,
  getTradeProposals,
  getActiveDeals,
  getPendingDeliveries,
} from './trade';

export {
  resolveEncounter,
  resolveSiege,
  processEncounters,
} from './encounters';