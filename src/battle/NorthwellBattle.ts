// Northwell Castle Battle Scene Generator
// Creates the benchmark battle scene with simulation-connected data

import { BattleScene, BattleUnit, CastleSection, BattleTerrain, BattleWeather } from './BattleTypes';

export function generateNorthwellBattle(): BattleScene {
  const castle = generateCastle();
  const attackers = generateAttackerArmy();
  const defenders = generateDefenderArmy();
  const siegeEngines = generateSiegeEngines();

  const terrain: BattleTerrain = {
    type: 'plains',
    elevation: (x: number, z: number) => {
      // Gentle rolling terrain with slight slope toward castle
      const distToCastle = Math.sqrt(x * x + z * z);
      return Math.sin(x * 0.02) * 2 + Math.cos(z * 0.02) * 2 + (distToCastle > 60 ? (distToCastle - 60) * 0.05 : 0);
    },
    slope: (x: number, z: number) => {
      return Math.sqrt(x * x + z * z) > 60 ? 0.05 : 0;
    },
  };

  const weather: BattleWeather = {
    type: 'cloudy',
    intensity: 0.3,
    windDirection: Math.PI * 0.75, // NW wind
    windSpeed: 0.4,
  };

  return {
    id: 'northwell-battle',
    name: 'Siege of Northwell Castle',
    castle,
    attackers,
    defenders,
    siegeEngines,
    terrain,
    weather,
    timeOfDay: 9, // Morning
    season: 'autumn',
    phase: 'assembling',
  };
}

function generateCastle(): CastleSection[] {
  const sections: CastleSection[] = [];

  // North wall
  sections.push({
    id: 'wall-north',
    type: 'wall',
    x: 0,
    z: -40,
    rotation: 0,
    width: 80,
    height: 12,
    depth: 3,
    health: 100,
    damageStage: 'intact',
    breached: false,
  });

  // South wall (with gate)
  sections.push({
    id: 'wall-south',
    type: 'wall',
    x: 0,
    z: 40,
    rotation: 0,
    width: 70,
    height: 12,
    depth: 3,
    health: 100,
    damageStage: 'intact',
    breached: false,
  });

  // Gate
  sections.push({
    id: 'gate-main',
    type: 'gate',
    x: 0,
    z: 40,
    rotation: 0,
    width: 10,
    height: 10,
    depth: 4,
    health: 100,
    damageStage: 'intact',
    breached: false,
  });

  // East wall
  sections.push({
    id: 'wall-east',
    type: 'wall',
    x: 40,
    z: 0,
    rotation: Math.PI / 2,
    width: 80,
    height: 12,
    depth: 3,
    health: 100,
    damageStage: 'intact',
    breached: false,
  });

  // West wall
  sections.push({
    id: 'wall-west',
    type: 'wall',
    x: -40,
    z: 0,
    rotation: Math.PI / 2,
    width: 80,
    height: 12,
    depth: 3,
    health: 100,
    damageStage: 'intact',
    breached: false,
  });

  // Corner towers
  const towerPositions = [
    { x: -40, z: -40, id: 'tower-nw' },
    { x: 40, z: -40, id: 'tower-ne' },
    { x: -40, z: 40, id: 'tower-sw' },
    { x: 40, z: 40, id: 'tower-se' },
  ];

  towerPositions.forEach(pos => {
    sections.push({
      id: pos.id,
      type: 'tower',
      x: pos.x,
      z: pos.z,
      rotation: 0,
      width: 8,
      height: 18,
      depth: 8,
      health: 100,
      damageStage: 'intact',
      breached: false,
    });
  });

  // Keep
  sections.push({
    id: 'keep',
    type: 'keep',
    x: 0,
    z: 0,
    rotation: 0,
    width: 20,
    height: 25,
    depth: 20,
    health: 100,
    damageStage: 'intact',
    breached: false,
  });

  return sections;
}

function generateAttackerArmy(): BattleUnit[] {
  const units: BattleUnit[] = [];

  // Main infantry line - 12,000 soldiers represented by 120 models
  units.push({
    id: 'infantry-main',
    type: 'infantry',
    faction: 'attacker',
    count: 12000,
    visibleCount: 120,
    x: 0,
    z: 80,
    formation: 'line',
    morale: 75,
    fatigue: 10,
    health: 100,
    state: 'idle',
    animationOffset: 0,
  });

  // Archer line - 3,000 archers represented by 60 models
  units.push({
    id: 'archers-main',
    type: 'archer',
    faction: 'attacker',
    count: 3000,
    visibleCount: 60,
    x: 0,
    z: 100,
    formation: 'line',
    morale: 70,
    fatigue: 5,
    health: 100,
    state: 'idle',
    animationOffset: 0.5,
  });

  // Cavalry left flank - 2,000 cavalry represented by 40 models
  units.push({
    id: 'cavalry-left',
    type: 'cavalry',
    faction: 'attacker',
    count: 2000,
    visibleCount: 40,
    x: -60,
    z: 70,
    formation: 'wedge',
    morale: 80,
    fatigue: 15,
    health: 100,
    state: 'idle',
    animationOffset: 1.0,
  });

  // Cavalry right flank - 1,500 cavalry represented by 30 models
  units.push({
    id: 'cavalry-right',
    type: 'cavalry',
    faction: 'attacker',
    count: 1500,
    visibleCount: 30,
    x: 60,
    z: 70,
    formation: 'wedge',
    morale: 80,
    fatigue: 15,
    health: 100,
    state: 'idle',
    animationOffset: 1.5,
  });

  // Engineers - 500 represented by 12 models
  units.push({
    id: 'engineers',
    type: 'engineer',
    faction: 'attacker',
    count: 500,
    visibleCount: 12,
    x: -30,
    z: 90,
    formation: 'column',
    morale: 65,
    fatigue: 20,
    health: 100,
    state: 'idle',
    animationOffset: 2.0,
  });

  // General
  units.push({
    id: 'general-attacker',
    type: 'general',
    faction: 'attacker',
    count: 1,
    visibleCount: 1,
    x: 0,
    z: 120,
    formation: 'column',
    morale: 90,
    fatigue: 5,
    health: 100,
    state: 'idle',
    animationOffset: 0,
  });

  return units;
}

function generateDefenderArmy(): BattleUnit[] {
  const units: BattleUnit[] = [];

  // Wall defenders - 4,000 soldiers represented by 80 models
  units.push({
    id: 'defenders-wall',
    type: 'infantry',
    faction: 'defender',
    count: 4000,
    visibleCount: 80,
    x: 0,
    z: 35,
    formation: 'line',
    morale: 85,
    fatigue: 5,
    health: 100,
    state: 'idle',
    animationOffset: 0.3,
  });

  // Tower archers - 1,000 archers represented by 30 models
  units.push({
    id: 'defenders-towers',
    type: 'archer',
    faction: 'defender',
    count: 1000,
    visibleCount: 30,
    x: 0,
    z: 35,
    formation: 'skirmish',
    morale: 80,
    fatigue: 5,
    health: 100,
    state: 'idle',
    animationOffset: 0.8,
  });

  // Gate guards - 500 soldiers represented by 15 models
  units.push({
    id: 'defenders-gate',
    type: 'infantry',
    faction: 'defender',
    count: 500,
    visibleCount: 15,
    x: 0,
    z: 42,
    formation: 'square',
    morale: 90,
    fatigue: 5,
    health: 100,
    state: 'idle',
    animationOffset: 1.2,
  });

  // General
  units.push({
    id: 'general-defender',
    type: 'general',
    faction: 'defender',
    count: 1,
    visibleCount: 1,
    x: 0,
    z: 0,
    formation: 'column',
    morale: 95,
    fatigue: 0,
    health: 100,
    state: 'idle',
    animationOffset: 0,
  });

  return units;
}

function generateSiegeEngines(): BattleUnit[] {
  const engines: BattleUnit[] = [];

  // Trebuchets
  for (let i = 0; i < 3; i++) {
    engines.push({
      id: `trebuchet-${i}`,
      type: 'siege',
      faction: 'attacker',
      count: 1,
      visibleCount: 1,
      x: -20 + i * 20,
      z: 110,
      formation: 'siege_line',
      morale: 0,
      fatigue: 0,
      health: 100,
      state: 'idle',
      animationOffset: i * 0.7,
    });
  }

  // Battering ram
  engines.push({
    id: 'battering-ram',
    type: 'siege',
    faction: 'attacker',
    count: 1,
    visibleCount: 1,
    x: 0,
    z: 60,
    formation: 'column',
    morale: 0,
    fatigue: 0,
    health: 100,
    state: 'idle',
    animationOffset: 0,
  });

  // Supply wagons
  for (let i = 0; i < 4; i++) {
    engines.push({
      id: `wagon-${i}`,
      type: 'wagon',
      faction: 'attacker',
      count: 1,
      visibleCount: 1,
      x: -30 + i * 20,
      z: 130,
      formation: 'column',
      morale: 0,
      fatigue: 0,
      health: 100,
      state: 'idle',
      animationOffset: i * 0.5,
    });
  }

  return engines;
}

export default generateNorthwellBattle;