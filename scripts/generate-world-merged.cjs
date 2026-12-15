// ============================================================================
// Empire Quest — World Data Generator
// ============================================================================
// Generates terrain, rivers, mountains, lakes, climate zones, kingdoms,
// settlements, roads, resources, chokepoints, logistics graph, and regions.
//
// Usage: node scripts/generate-world.cjs
// Output: data/world/*.json
// ============================================================================

const fs = require('fs');
const path = require('path');
const { createNoise2D } = require('simplex-noise');

// ============================================================================
// Constants
// ============================================================================

const WORLD_WIDTH_KM = 4800;
const WORLD_HEIGHT_KM = 3200;
const TILE_SIZE_KM = 10;
const WORLD_WIDTH_TILES = 480;
const WORLD_HEIGHT_TILES = 320;
const REGION_TILES = 16;
const REGION_SIZE_KM = 160;
const REGIONS_COLS = 30;
const REGIONS_ROWS = 20;

function mkdirp(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function saveJSON(filePath, data) {
  mkdirp(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

// ============================================================================
// Continent Generator — Heightmap + Moisture
// ============================================================================

class ContinentGenerator {
  constructor(seed) {
    this.seed = seed;
    this.noiseHeight = createNoise2D(() => seed++);
    this.noiseMoisture = createNoise2D(() => seed++);
    this.noiseDetail = createNoise2D(() => seed++);
  }

  generateHeightmap() {
    const width = WORLD_WIDTH_TILES;
    const height = WORLD_HEIGHT_TILES;
    const tiles = [];

    const cx = width / 2;
    const cy = height / 2;
    const rx = width * 0.42;
    const ry = height * 0.42;

    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const nx = (col - cx) / rx;
        const ny = (row - cy) / ry;
        const dist = Math.sqrt(nx * nx + ny * ny);

        if (dist > 1.1) {
          tiles.push({ type: 'deep_ocean', elevation: -200, biome: 'ocean', fertility: 0, defensibility: 0, movementCost: Infinity, climateZone: 'temperate', resourceIds: [], waterLevel: 100, forestDensity: 0 });
          continue;
        }

        // Multi-octave noise for terrain
        let h = 0;
        h += this.noiseHeight(col * 0.003, row * 0.003) * 0.5;
        h += this.noiseHeight(col * 0.006, row * 0.006) * 0.25;
        h += this.noiseHeight(col * 0.012, row * 0.012) * 0.125;
        h += this.noiseDetail(col * 0.02, row * 0.02) * 0.0625;

        // Continent shape falloff
        const falloff = Math.max(0, 1 - (dist - 0.7) * 3);
        h *= falloff;

        // Mountain ranges (specific regions)
        const inIronpeak = col > 300 && col < 420 && row < 100;
        const inHighlands = col > 350 && col < 440 && row > 100 && row < 160;
        if (inIronpeak) h += 0.3 + this.noiseDetail(col * 0.015, row * 0.015) * 0.2;
        if (inHighlands) h += 0.2 + this.noiseDetail(col * 0.015, row * 0.015) * 0.15;

        // Desert region
        const inDesert = col > 350 && col < 460 && row > 220 && row < 300;
        if (inDesert) h -= 0.1;

        // Volcanic region
        const inVolcanic = col > 400 && col < 460 && row > 260 && row < 310;
        if (inVolcanic) h += 0.15 + this.noiseDetail(col * 0.02, row * 0.02) * 0.2;

        const elevation = Math.max(-50, Math.round(h * 8000 + 400));

        tiles.push({ elevation });
      }
    }

    return { width, height, tiles };
  }

  generateMoistureMap() {
    const width = WORLD_WIDTH_TILES;
    const height = WORLD_HEIGHT_TILES;
    const moisture = [];

    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        let m = 0;
        m += this.noiseMoisture(col * 0.004, row * 0.004) * 0.5;
        m += this.noiseMoisture(col * 0.008, row * 0.008) * 0.25;
        m += this.noiseMoisture(col * 0.016, row * 0.016) * 0.125;

        // Coastal moisture
        const nx = (col - width / 2) / (width * 0.42);
        const ny = (row - height / 2) / (height * 0.42);
        const dist = Math.sqrt(nx * nx + ny * ny);
        if (dist > 0.8 && dist < 1.0) m += 0.3;

        // Western coast moisture
        if (col < 80) m += 0.2;

        // Desert dryness
        if (col > 350 && col < 460 && row > 220 && row < 300) m -= 0.4;

        moisture.push(Math.max(0, Math.min(1, m + 0.5)));
      }
    }

    return { width, height, moisture };
  }
}

// ============================================================================
// Terrain Classifier
// ============================================================================

class TerrainClassifier {
  classify(heightmap, moistureMap) {
    const width = heightmap.width;
    const height = heightmap.height;
    const tiles = [];

    for (let i = 0; i < height * width; i++) {
      const elev = heightmap.tiles[i].elevation;
      const moist = moistureMap.moisture[i];
      const row = Math.floor(i / width);
      const col = i % width;

      let type, biome, fertility, defensibility, movementCost, waterLevel, forestDensity;

      if (elev < -10) {
        type = 'deep_ocean'; biome = 'ocean'; fertility = 0; defensibility = 0; movementCost = Infinity;
      } else if (elev < 0) {
        type = 'ocean'; biome = 'ocean'; fertility = 0; defensibility = 0; movementCost = Infinity;
      } else if (elev < 20) {
        type = 'coast'; biome = moist > 0.6 ? 'maritime' : 'temperate'; fertility = 40; defensibility = 20; movementCost = 1.0;
      } else if (elev < 300) {
        if (moist < 0.2 && col > 300) { type = 'desert'; biome = 'arid'; fertility = 5; defensibility = 30; movementCost = 1.8; }
        else if (moist > 0.7) { type = 'marsh'; biome = 'wetland'; fertility = 20; defensibility = 50; movementCost = 2.5; }
        else if (moist > 0.55) { type = 'forest'; biome = 'temperate'; fertility = 25; defensibility = 45; movementCost = 1.5; }
        else { type = 'lowland'; biome = 'temperate'; fertility = 70; defensibility = 10; movementCost = 1.0; }
      } else if (elev < 800) {
        if (moist > 0.6) { type = 'forest'; biome = 'temperate'; fertility = 30; defensibility = 45; movementCost = 1.5; }
        else if (moist < 0.3) { type = 'steppe'; biome = 'steppe'; fertility = 45; defensibility = 10; movementCost = 0.9; }
        else { type = 'highland'; biome = 'continental'; fertility = 30; defensibility = 40; movementCost = 1.5; }
      } else if (elev < 2000) {
        type = 'mountain'; biome = 'highland'; fertility = 5; defensibility = 70; movementCost = 3.0;
      } else if (elev < 4000) {
        type = 'peak'; biome = 'highland'; fertility = 0; defensibility = 100; movementCost = Infinity;
      } else {
        type = 'snow_cap'; biome = 'polar'; fertility = 0; defensibility = 80; movementCost = Infinity;
      }

      // Special regions
      if (col > 350 && col < 460 && row > 220 && row < 300 && elev < 200) { type = 'desert'; biome = 'arid'; fertility = 5; defensibility = 30; movementCost = 1.8; }
      if (col > 400 && col < 460 && row > 260 && row < 310 && elev > 100) { type = 'volcanic'; biome = 'volcanic'; fertility = 15; defensibility = 40; movementCost = 2.0; }
      if (row < 60 && elev < 300) { type = 'tundra'; biome = 'polar'; fertility = 10; defensibility = 35; movementCost = 1.3; }
      if (col < 60 && row > 100 && row < 200 && moist > 0.6) { type = 'forest'; biome = 'maritime'; fertility = 25; defensibility = 45; movementCost = 1.5; }
      if (col > 180 && col < 260 && row > 180 && row < 260 && moist > 0.65) { type = 'swamp'; biome = 'wetland'; fertility = 10; defensibility = 60; movementCost = 3.0; }

      waterLevel = type === 'coast' ? 60 : type === 'marsh' ? 70 : type === 'swamp' ? 80 : 0;
      forestDensity = type === 'forest' ? 60 + Math.random() * 30 : 0;

      tiles.push({
        type, elevation: elev, biome, fertility, defensibility, movementCost,
        climateZone: 'temperate', resourceIds: [], waterLevel, forestDensity,
      });
    }

    return { width, height, tiles };
  }
}


// ============================================================================
// Settlement Generator
// ============================================================================

class SettlementGenerator {
  constructor(seed) {
    this.seed = seed;
    this.rng = this._mulberry32(seed);
  }

  _mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
  }

  generate(kingdomTerritories, terrainGrid) {
    const settlements = [];

    for (const kingdom of kingdomTerritories) {
      const cx = kingdom.polygon.reduce((s, p) => s + p.x, 0) / kingdom.polygon.length;
      const cy = kingdom.polygon.reduce((s, p) => s + p.y, 0) / kingdom.polygon.length;

      // Capital
      settlements.push(this._createSettlement(
        `${kingdom.kingdomId}_capital`, kingdom.name.replace(/\s/g, '_') + '_Capital',
        'capital', cx, cy, kingdom.kingdomId, 50000 + Math.floor(this.rng() * 30000), terrainGrid
      ));

      // 2-3 major cities
      const numCities = 2 + Math.floor(this.rng() * 2);
      for (let i = 0; i < numCities; i++) {
        const angle = (i / numCities) * Math.PI * 2 + this.rng() * 0.5;
        const dist = 60 + this.rng() * 80;
        const sx = cx + Math.cos(angle) * dist;
        const sy = cy + Math.sin(angle) * dist;
        const names = ['Harbor', 'Forge', 'Gate', 'Keep', 'Cross', 'Ford', 'Haven', 'Mouth', 'Bridge', 'Stone'];
        settlements.push(this._createSettlement(
          `${kingdom.kingdomId}_city_${i}`,
          kingdom.name.split(' ')[0] + names[i % names.length],
          'city', sx, sy, kingdom.kingdomId,
          15000 + Math.floor(this.rng() * 20000), terrainGrid
        ));
      }

      // 2-4 towns
      const numTowns = 2 + Math.floor(this.rng() * 3);
      for (let i = 0; i < numTowns; i++) {
        const angle = (i / numTowns) * Math.PI * 2 + this.rng() * 0.8 + 1;
        const dist = 100 + this.rng() * 100;
        const sx = cx + Math.cos(angle) * dist;
        const sy = cy + Math.sin(angle) * dist;
        const townNames = ['Mill', 'Well', 'Field', 'Wood', 'Hill', 'Dale', 'Brook', 'Glen'];
        settlements.push(this._createSettlement(
          `${kingdom.kingdomId}_town_${i}`,
          townNames[i % townNames.length] + 'ton',
          'town', sx, sy, kingdom.kingdomId,
          5000 + Math.floor(this.rng() * 10000), terrainGrid
        ));
      }

      // 1-2 forts/outposts
      const numForts = 1 + Math.floor(this.rng() * 2);
      for (let i = 0; i < numForts; i++) {
        const angle = (i / numForts) * Math.PI * 2 + this.rng() * 1.0 + 2;
        const dist = 120 + this.rng() * 80;
        const sx = cx + Math.cos(angle) * dist;
        const sy = cy + Math.sin(angle) * dist;
        settlements.push(this._createSettlement(
          `${kingdom.kingdomId}_fort_${i}`,
          kingdom.name.split(' ')[0] + ' Watch',
          'fort', sx, sy, kingdom.kingdomId,
          2000 + Math.floor(this.rng() * 3000), terrainGrid
        ));
      }
    }

    // Assign region keys and adjacency
    for (const s of settlements) {
      s.regionKey = `${Math.floor(s.x / 160)}_${Math.floor(s.y / 160)}`;
    }

    // Compute adjacency (settlements within 150km)
    for (let i = 0; i < settlements.length; i++) {
      settlements[i].adjacencyIds = [];
      for (let j = i + 1; j < settlements.length; j++) {
        const dist = Math.sqrt(
          (settlements[i].x - settlements[j].x) ** 2 +
          (settlements[i].y - settlements[j].y) ** 2
        );
        if (dist < 150) {
          settlements[i].adjacencyIds.push(settlements[j].id);
          settlements[j].adjacencyIds.push(settlements[i].id);
        }
      }
    }

    return settlements;
  }

  _createSettlement(id, name, type, x, y, kingdomId, population, terrainGrid) {
    const col = Math.floor(x / 10);
    const row = Math.floor(y / 10);
    const tile = terrainGrid.tiles[row * terrainGrid.width + col];
    const terrainType = tile ? tile.type : 'lowland';

    const buildings = [];
    if (type === 'capital') {
      buildings.push({ id: `${id}_castle`, type: 'castle', level: 5 });
      buildings.push({ id: `${id}_market`, type: 'market', level: 4 });
      buildings.push({ id: `${id}_barracks`, type: 'barracks', level: 4 });
      buildings.push({ id: `${id}_granary`, type: 'granary', level: 4 });
    } else if (type === 'city') {
      buildings.push({ id: `${id}_market`, type: 'market', level: 3 });
      buildings.push({ id: `${id}_barracks`, type: 'barracks', level: 2 });
    } else if (type === 'fort') {
      buildings.push({ id: `${id}_fortification`, type: 'fortification', level: 4 });
      buildings.push({ id: `${id}_barracks`, type: 'barracks', level: 3 });
    }

    const hasHarbor = ['coast', 'ocean'].includes(terrainType);
    const hasCastle = type === 'capital' || type === 'fort';
    const hasMarket = type === 'capital' || type === 'city';

    // Production based on terrain
    const production = {
      grain: terrainType === 'lowland' ? 50 : terrainType === 'grassland' ? 30 : 10,
      timber: terrainType === 'forest' ? 40 : terrainType === 'highland' ? 20 : 5,
      stone: terrainType === 'mountain' ? 40 : terrainType === 'highland' ? 25 : 10,
      fresh_water: terrainType === 'coast' ? 30 : 20,
      gold: 5,
      tools: 10,
      cloth: 10,
      fish: hasHarbor ? 30 : 5,
      iron_ore: terrainType === 'mountain' ? 35 : 5,
      horses: terrainType === 'grassland' ? 25 : terrainType === 'steppe' ? 30 : 5,
    };

    // Start score
    const startScore = {
      economy: Math.min(8, Math.floor(3 + (population / 20000) * 2 + (hasMarket ? 1 : 0))),
      food: Math.min(8, Math.floor(3 + (production.grain / 20))),
      defense: Math.min(8, Math.floor(2 + (tile ? tile.defensibility / 15 : 2) + (hasCastle ? 2 : 0))),
      offense: Math.min(8, Math.floor(3 + (population / 25000))),
      diplomacy: Math.min(8, Math.floor(3 + (hasHarbor ? 2 : 0) + (hasMarket ? 1 : 0))),
    };

    return {
      id, name, type, x: Math.round(x), y: Math.round(y),
      kingdomId, population, level: type === 'capital' ? 5 : type === 'city' ? 3 : 2,
      buildings, terrainType, hasHarbor, hasCastle, hasMarket,
      regionKey: '', adjacencyIds: [], production,
      startingPosition: true, startScore,
    };
  }
}

// ============================================================================
// River Generator
// ============================================================================

class RiverGenerator {
  constructor(seed) {
    this.rng = this._mulberry32(seed);
  }

  _mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
  }

  generate(terrainGrid) {
    const rivers = [
      { id: 'silver_river', name: 'Silver River', source: 'Ironpeak Mountains', mouth: 'Silvermere Lakes', waypoints: this._generatePath(300, 30, 250, 200, 8), navigable: true, navigableSeasons: ['spring', 'summer', 'autumn'], length: 600 },
      { id: 'azure_river', name: 'Azure River', source: 'Central Highlands', mouth: 'Azure Sea', waypoints: this._generatePath(240, 100, 200, 300, 10), navigable: true, navigableSeasons: ['spring', 'summer', 'autumn', 'winter'], length: 800 },
      { id: 'zahar_river', name: 'Zahar River', source: 'Desert Oases', mouth: 'Emerald Sea', waypoints: this._generatePath(380, 200, 400, 290, 6), navigable: true, navigableSeasons: ['spring', 'winter'], length: 500 },
      { id: 'frost_river', name: 'Frost River', source: 'Northern Glaciers', mouth: 'Frost Bay', waypoints: this._generatePath(240, 10, 240, 80, 5), navigable: true, navigableSeasons: ['spring', 'summer'], length: 400 },
      { id: 'thorn_river', name: 'Thorn River', source: 'Thornwall Forest', mouth: 'Azure Sea', waypoints: this._generatePath(40, 160, 80, 260, 6), navigable: true, navigableSeasons: ['spring', 'summer', 'autumn'], length: 350 },
      { id: 'crimson_river', name: 'Crimson River', source: 'Central Plains', mouth: 'Emerald Sea', waypoints: this._generatePath(240, 120, 280, 280, 10), navigable: true, navigableSeasons: ['spring', 'summer', 'autumn', 'winter'], length: 700 },
    ];

    return rivers.map(r => ({
      id: r.id, name: r.name, waypoints: r.waypoints,
      source: r.source, mouth: r.mouth, length: r.length,
      width: 0.5 + this.rng() * 1.5, navigable: r.navigable,
      navigableSeasons: r.navigableSeasons, tributaries: [], kingdomIds: [],
    }));
  }

  _generatePath(x1, y1, x2, y2, segments) {
    const waypoints = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = x1 + (x2 - x1) * t + (this.rng() - 0.5) * 40;
      const y = y1 + (y2 - y1) * t + (this.rng() - 0.5) * 40;
      waypoints.push({ x: Math.round(x * 10), y: Math.round(y * 10) });
    }
    return waypoints;
  }
}

// ============================================================================
// Mountain Generator
// ============================================================================

class MountainGenerator {
  constructor(seed) {
    this.rng = this._mulberry32(seed);
  }

  _mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
  }

  generate(terrainGrid) {
    const ranges = [
      {
        id: 'ironpeak_mountains', name: 'Ironpeak Mountains',
        x1: 3000, y1: 0, x2: 4200, y2: 1000,
        averageElevation: 3500,
        peaks: [
          { id: 'ironpeak_high', name: 'Ironpeak High', x: 3600, y: 400, elevation: 5200, snowCapped: true },
          { id: 'ironpeak_east', name: 'Ironpeak East', x: 3900, y: 300, elevation: 4800, snowCapped: true },
        ],
        passes: [
          { id: 'ironpeak_pass', name: 'Ironpeak Pass', x: 3500, y: 600, elevation: 1800, width: 3, movementCost: 2.5, connects: { from: 'North', to: 'South' }, navigableSeasons: ['spring', 'summer', 'autumn'] },
        ],
        resourceIds: ['iron_mine_1', 'iron_mine_2', 'quarry_1'],
      },
      {
        id: 'goldcrest_highlands', name: 'Goldcrest Highlands',
        x1: 4200, y1: 1000, x2: 4800, y2: 1600,
        averageElevation: 2500,
        peaks: [
          { id: 'goldcrest_summit', name: 'Goldcrest Summit', x: 4500, y: 1200, elevation: 4200, snowCapped: true },
        ],
        passes: [
          { id: 'goldcrest_pass', name: 'Goldcrest Pass', x: 4400, y: 1400, elevation: 1500, width: 4, movementCost: 2.0, connects: { from: 'East', to: 'West' }, navigableSeasons: ['spring', 'summer', 'autumn'] },
        ],
        resourceIds: ['gold_mine_1', 'gem_mine_1'],
      },
      {
        id: 'frostgate_peaks', name: 'Frostgate Peaks',
        x1: 2000, y1: 0, x2: 3000, y2: 400,
        averageElevation: 2800,
        peaks: [
          { id: 'frostgate_summit', name: 'Frostgate Summit', x: 2500, y: 150, elevation: 4500, snowCapped: true },
        ],
        passes: [
          { id: 'frostgate_pass', name: 'Frostgate Pass', x: 2600, y: 300, elevation: 1600, width: 2, movementCost: 3.0, connects: { from: 'North', to: 'South' }, navigableSeasons: ['summer'] },
        ],
        resourceIds: ['iron_mine_3', 'quarry_2'],
      },
    ];

    return ranges.map(r => ({
      ...r,
      boundingBox: { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 },
    }));
  }
}

// ============================================================================
// Lake Generator
// ============================================================================

class LakeGenerator {
  constructor(seed) {
    this.rng = this._mulberry32(seed);
  }

  _mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
  }

  generate(terrainGrid) {
    return [
      {
        id: 'silvermere_lakes', name: 'Silvermere Lakes',
        center: { x: 2600, y: 1800 }, radius: 120,
        area: 45200, depth: 45, freshWater: true, navigable: true,
        resourceIds: ['fish_silvermere', 'pearls_silvermere'],
        kingdomIds: ['silvermere', 'crimson_marches', 'brightwater'],
      },
      {
        id: 'lake_frost', name: 'Lake Frost',
        center: { x: 2400, y: 300 }, radius: 60,
        area: 11300, depth: 30, freshWater: true, navigable: true,
        resourceIds: ['fish_frost'],
        kingdomIds: ['frostgate'],
      },
      {
        id: 'lake_ember', name: 'Lake Ember',
        center: { x: 4200, y: 2600 }, radius: 40,
        area: 5000, depth: 20, freshWater: false, navigable: false,
        resourceIds: ['sulfur_ember'],
        kingdomIds: ['emberlands'],
      },
    ];
  }
}

// ============================================================================
// Resource Generator
// ============================================================================

class ResourceGenerator {
  constructor(seed) {
    this.rng = this._mulberry32(seed);
  }

  _mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
  }

  generate(settlements, terrainGrid) {
    const resources = [];

    for (const settlement of settlements) {
      const terrain = settlement.terrainType;

      if (terrain === 'mountain' || terrain === 'highland') {
        resources.push({
          id: `${settlement.id}_iron`, type: 'iron_ore',
          x: settlement.x + (this.rng() - 0.5) * 30,
          y: settlement.y + (this.rng() - 0.5) * 30,
          quality: 7 + Math.floor(this.rng() * 3), abundance: 80 + Math.floor(this.rng() * 20),
          kingdomId: settlement.kingdomId, regionKey: settlement.regionKey,
          extractable: true, depletionRate: 0.001,
        });
        resources.push({
          id: `${settlement.id}_stone`, type: 'stone',
          x: settlement.x + (this.rng() - 0.5) * 20,
          y: settlement.y + (this.rng() - 0.5) * 20,
          quality: 6 + Math.floor(this.rng() * 4), abundance: 90,
          kingdomId: settlement.kingdomId, regionKey: settlement.regionKey,
          extractable: true, depletionRate: 0.0005,
        });
      }

      if (terrain === 'forest') {
        resources.push({
          id: `${settlement.id}_timber`, type: 'timber',
          x: settlement.x + (this.rng() - 0.5) * 30,
          y: settlement.y + (this.rng() - 0.5) * 30,
          quality: 7 + Math.floor(this.rng() * 3), abundance: 80,
          kingdomId: settlement.kingdomId, regionKey: settlement.regionKey,
          extractable: true, depletionRate: 0.002,
        });
      }

      if (settlement.hasHarbor) {
        resources.push({
          id: `${settlement.id}_fish`, type: 'fish',
          x: settlement.x, y: settlement.y + 15,
          quality: 6 + Math.floor(this.rng() * 4), abundance: 70,
          kingdomId: settlement.kingdomId, regionKey: settlement.regionKey,
          extractable: true, depletionRate: 0.001,
        });
      }

      if (terrain === 'grassland' || terrain === 'steppe') {
        resources.push({
          id: `${settlement.id}_horses`, type: 'horses',
          x: settlement.x + (this.rng() - 0.5) * 30,
          y: settlement.y + (this.rng() - 0.5) * 30,
          quality: 6 + Math.floor(this.rng() * 4), abundance: 60,
          kingdomId: settlement.kingdomId, regionKey: settlement.regionKey,
          extractable: true, depletionRate: 0.001,
        });
      }
    }

    return resources;
  }
}

// ============================================================================
// WorldGenerator — Main Orchestrator
// ============================================================================

class WorldGenerator {
  constructor(seed) {
    this.seed = seed;
    this.idCounter = 0;
    this._nextId = () => `gen_${this.idCounter++}`;
  }

  generate(outputDir) {
    console.log('Generating Empire Quest world data...\n');
    mkdirp(outputDir);
    mkdirp(path.join(outputDir, 'regions'));

    // 1. Terrain
    console.log('1/10 Generating terrain...');
    const continent = new ContinentGenerator(this.seed);
    const heightmap = continent.generateHeightmap();
    const moisture = continent.generateMoistureMap();
    const classifier = new TerrainClassifier();
    const terrainGrid = classifier.classify(heightmap, moisture);
    console.log(`   Generated ${terrainGrid.tiles.length} tiles`);

    // 2. Climate zones
    console.log('2/10 Assigning climate zones...');
    this._assignClimateZones(terrainGrid);
    console.log('   Done');

    // 3. Rivers
    console.log('3/10 Generating rivers...');
    const riverGen = new RiverGenerator(this.seed);
    const rivers = riverGen.generate(terrainGrid);
    console.log(`   Generated ${rivers.length} rivers`);

    // 4. Mountains
    console.log('4/10 Generating mountain ranges...');
    const mtGen = new MountainGenerator(this.seed);
    const mountainRanges = mtGen.generate(terrainGrid);
    const totalPasses = mountainRanges.reduce((s, r) => s + r.passes.length, 0);
    console.log(`   Generated ${mountainRanges.length} ranges with ${totalPasses} passes`);

    // 5. Lakes
    console.log('5/10 Generating lakes...');
    const lakeGen = new LakeGenerator(this.seed);
    const lakes = lakeGen.generate(terrainGrid);
    console.log(`   Generated ${lakes.length} lakes`);

    // 6. Kingdoms
    console.log('6/10 Placing kingdoms...');
    const kingdomTerritories = this._generateKingdomTerritories();
    console.log(`   Generated ${kingdomTerritories.length} kingdoms`);

    // 7. Settlements
    console.log('7/10 Placing settlements...');
    const settGen = new SettlementGenerator(this.seed);
    const settlements = settGen.generate(kingdomTerritories, terrainGrid);
    const startCount = settlements.filter(s => s.startingPosition).length;
    console.log(`   Generated ${settlements.length} settlements (${startCount} starting positions)`);

    // 8. Roads
    console.log('8/10 Building road network...');
    const roads = this._generateRoads(settlements);
    console.log(`   Generated ${roads.length} road segments`);

    // 9. Resources
    console.log('9/10 Placing resources...');
    const resGen = new ResourceGenerator(this.seed);
    const resources = resGen.generate(settlements, terrainGrid);
    console.log(`   Generated ${resources.length} resource nodes`);

    // 10. Logistics graph
    console.log('10/10 Building logistics graph...');
    const logisticsGraph = this._buildLogisticsGraph(settlements, roads);
    console.log(`   Built graph with ${logisticsGraph.nodes.size} nodes, ${logisticsGraph.edges.length} edges`);

    // Chokepoints
    const chokepoints = this._generateChokepoints(mountainRanges, rivers);
    console.log(`   Generated ${chokepoints.length} chokepoints`);

    // Save all data
    console.log('\nSaving data files...');
    const metadata = this._generateMetadata(settlements, rivers, mountainRanges, lakes, chokepoints, kingdomTerritories);
    saveJSON(path.join(outputDir, 'world.json'), metadata);
    console.log('  ✓ world.json');
    // Save compressed terrain data (parallel typed arrays → ~2MB instead of 40MB)
    const terrainTypes = new Uint8Array(terrainGrid.tiles.length);
    const terrainElevations = new Int16Array(terrainGrid.tiles.length);
    const terrainBiomes = new Uint8Array(terrainGrid.tiles.length);
    const terrainFertility = new Uint8Array(terrainGrid.tiles.length);
    const terrainDefensibility = new Uint8Array(terrainGrid.tiles.length);
    const terrainClimate = new Uint8Array(terrainGrid.tiles.length);

    const typeToIdx = { deep_ocean: 0, ocean: 1, coast: 2, lowland: 3, highland: 4, mountain: 5, peak: 6, desert: 7, marsh: 8, forest: 9, tundra: 10, grassland: 11, swamp: 12, volcanic: 13, steppe: 14, fjord: 15, river: 16, lake: 17, snow_cap: 18 };
    const biomeToIdx = { ocean: 0, tropical: 1, temperate: 2, continental: 3, arid: 4, polar: 5, maritime: 6, highland: 7, volcanic: 8, wetland: 9, steppe: 10 };
    const climateToIdx = { tropical: 0, temperate: 1, continental: 2, arid: 3, boreal: 4, maritime: 5, highland: 6, volcanic: 7, wetland: 8, steppe: 9 };

    for (let i = 0; i < terrainGrid.tiles.length; i++) {
      const t = terrainGrid.tiles[i];
      terrainTypes[i] = typeToIdx[t.type] ?? 0;
      terrainElevations[i] = Math.max(-32768, Math.min(32767, t.elevation));
      terrainBiomes[i] = biomeToIdx[t.biome] ?? 1;
      terrainFertility[i] = t.fertility;
      terrainDefensibility[i] = t.defensibility;
      terrainClimate[i] = climateToIdx[t.climateZone] ?? 1;
    }

    saveJSON(path.join(outputDir, 'terrain.json'), {
      width: terrainGrid.width,
      height: terrainGrid.height,
      types: Array.from(terrainTypes),
      elevations: Array.from(terrainElevations),
      biomes: Array.from(terrainBiomes),
      fertility: Array.from(terrainFertility),
      defensibility: Array.from(terrainDefensibility),
      climate: Array.from(terrainClimate),
    });
    console.log('  ✓ terrain.json (compressed)');
    saveJSON(path.join(outputDir, 'rivers.json'), rivers);
    console.log('  ✓ rivers.json');
    saveJSON(path.join(outputDir, 'mountains.json'), mountainRanges);
    console.log('  ✓ mountains.json');
    saveJSON(path.join(outputDir, 'lakes.json'), lakes);
    console.log('  ✓ lakes.json');
    saveJSON(path.join(outputDir, 'kingdoms.json'), kingdomTerritories);
    console.log('  ✓ kingdoms.json');
    saveJSON(path.join(outputDir, 'settlements.json'), settlements);
    console.log('  ✓ settlements.json');
    saveJSON(path.join(outputDir, 'roads.json'), roads);
    console.log('  ✓ roads.json');
    saveJSON(path.join(outputDir, 'resources.json'), resources);
    console.log('  ✓ resources.json');
    saveJSON(path.join(outputDir, 'logistics.json'), {
      edges: logisticsGraph.edges,
      adjacency: Object.fromEntries(logisticsGraph.adjacency),
      shortestPathsCount: logisticsGraph.shortestPaths.size,
    });
    console.log('  ✓ logistics.json');
    saveJSON(path.join(outputDir, 'chokepoints.json'), chokepoints);
    console.log('  ✓ chokepoints.json');

    // Sample regions
    console.log('\nGenerating sample regions...');
    for (const { col, row } of [{ col: 0, row: 0 }, { col: 14, row: 10 }, { col: 29, row: 19 }]) {
      const regionData = this._generateRegionData(col, row, terrainGrid, settlements, roads, rivers, kingdomTerritories, resources);
      saveJSON(path.join(outputDir, 'regions', `${col}_${row}.json`), regionData);
    }
    console.log('  ✓ 3 sample regions');

    // Balance report
    console.log('\n' + this._balanceReport(settlements));
    console.log('\n✅ World generation complete!');
    console.log(`   Output: ${outputDir}`);
  }

  _assignClimateZones(terrainGrid) {
    for (let i = 0; i < terrainGrid.tiles.length; i++) {
      const tile = terrainGrid.tiles[i];
      const row = Math.floor(i / terrainGrid.width);
      const col = i % terrainGrid.width;
      const lat = row / terrainGrid.height;
      const lon = col / terrainGrid.width;

      if (tile.type === 'deep_ocean' || tile.type === 'ocean') { tile.climateZone = 'temperate'; continue; }
      if (tile.type === 'desert') tile.climateZone = 'arid';
      else if (tile.type === 'volcanic') tile.climateZone = 'volcanic';
      else if (tile.type === 'marsh' || tile.type === 'swamp') tile.climateZone = 'wetland';
      else if (tile.type === 'mountain' || tile.type === 'peak' || tile.type === 'snow_cap') tile.climateZone = 'highland';
      else if (tile.type === 'steppe') tile.climateZone = 'steppe';
      else if (lat < 0.2) tile.climateZone = 'boreal';
      else if (lat > 0.85 && lon > 0.5) tile.climateZone = 'arid';
      else if (lat > 0.9) tile.climateZone = 'tropical';
      else if (lon < 0.1) tile.climateZone = 'maritime';
      else if (lat > 0.3 && lat < 0.7 && lon > 0.2 && lon < 0.8) tile.climateZone = 'continental';
      else tile.climateZone = 'temperate';
    }
  }

  _generateKingdomTerritories() {
    const defs = [
      { id: 'verdant_realm', name: 'Verdant Realm', cx: 0.15, cy: 0.35, rx: 0.12, ry: 0.12, color: '#2E7D32', colorLight: '#4CAF50', colorDark: '#1B5E20' },
      { id: 'azure_coast', name: 'Azure Coast', cx: 0.35, cy: 0.85, rx: 0.12, ry: 0.10, color: '#1565C0', colorLight: '#42A5F5', colorDark: '#0D47A1' },
      { id: 'sands_of_zahar', name: 'Sands of Zahar', cx: 0.80, cy: 0.75, rx: 0.13, ry: 0.12, color: '#E65100', colorLight: '#FF9800', colorDark: '#BF360C' },
      { id: 'ironpeak_hold', name: 'Ironpeak Hold', cx: 0.75, cy: 0.20, rx: 0.11, ry: 0.10, color: '#424242', colorLight: '#9E9E9E', colorDark: '#212121' },
      { id: 'thornwall', name: 'Thornwall', cx: 0.08, cy: 0.55, rx: 0.10, ry: 0.12, color: '#1B5E20', colorLight: '#388E3C', colorDark: '#0D3B0F' },
      { id: 'sunreach', name: 'Sunreach', cx: 0.50, cy: 0.75, rx: 0.11, ry: 0.10, color: '#F57F17', colorLight: '#FFB300', colorDark: '#C44D00' },
      { id: 'frostgate', name: 'Frostgate', cx: 0.50, cy: 0.10, rx: 0.12, ry: 0.08, color: '#0D47A1', colorLight: '#42A5F5', colorDark: '#002171' },
      { id: 'crimson_marches', name: 'Crimson Marches', cx: 0.50, cy: 0.50, rx: 0.13, ry: 0.12, color: '#B71C1C', colorLight: '#E53935', colorDark: '#7F0000' },
      { id: 'shadowfen', name: 'Shadowfen', cx: 0.20, cy: 0.75, rx: 0.10, ry: 0.09, color: '#33691E', colorLight: '#689F38', colorDark: '#1B5E00' },
      { id: 'goldcrest', name: 'Goldcrest', cx: 0.90, cy: 0.35, rx: 0.10, ry: 0.10, color: '#FF6F00', colorLight: '#FFA726', colorDark: '#C43E00' },
      { id: 'stormhold', name: 'Stormhold', cx: 0.05, cy: 0.25, rx: 0.09, ry: 0.10, color: '#1A237E', colorLight: '#5C6BC0', colorDark: '#000050' },
      { id: 'emberlands', name: 'Emberlands', cx: 0.92, cy: 0.85, rx: 0.09, ry: 0.08, color: '#BF360C', colorLight: '#FF5722', colorDark: '#870000' },
      { id: 'silvermere', name: 'Silvermere', cx: 0.55, cy: 0.55, rx: 0.11, ry: 0.10, color: '#006064', colorLight: '#4DD0E1', colorDark: '#00363A' },
      { id: 'thornwald', name: 'Thornwald', cx: 0.15, cy: 0.70, rx: 0.10, ry: 0.09, color: '#33691E', colorLight: '#558B2F', colorDark: '#1B3B0A' },
      { id: 'duskreach', name: 'Duskreach', cx: 0.35, cy: 0.45, rx: 0.11, ry: 0.10, color: '#4A148C', colorLight: '#9C27B0', colorDark: '#311B92' },
      { id: 'brightwater', name: 'Brightwater', cx: 0.70, cy: 0.45, rx: 0.11, ry: 0.10, color: '#00695C', colorLight: '#26A69A', colorDark: '#004D40' },
    ];

    const territories = defs.map(def => {
      const cx = def.cx * WORLD_WIDTH_KM;
      const cy = def.cy * WORLD_HEIGHT_KM;
      const rx = def.rx * WORLD_WIDTH_KM;
      const ry = def.ry * WORLD_HEIGHT_KM;
      const polygon = [];
      for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * Math.PI * 2;
        const noise = 0.7 + Math.random() * 0.6;
        polygon.push({ x: cx + Math.cos(angle) * rx * noise, y: cy + Math.sin(angle) * ry * noise });
      }
      return {
        kingdomId: def.id, name: def.name, capitalId: `${def.id}_capital`,
        polygon, area: Math.round(Math.PI * rx * ry), settlements: [], resources: [],
        climateZones: [], coastline: 0, neighbors: [],
        color: def.color, colorLight: def.colorLight, colorDark: def.colorDark,
        territoryColor: def.color + '40',
      };
    });

    // Compute neighbors
    for (let i = 0; i < territories.length; i++) {
      for (let j = i + 1; j < territories.length; j++) {
        const aCx = territories[i].polygon.reduce((s, p) => s + p.x, 0) / 24;
        const aCy = territories[i].polygon.reduce((s, p) => s + p.y, 0) / 24;
        const bCx = territories[j].polygon.reduce((s, p) => s + p.x, 0) / 24;
        const bCy = territories[j].polygon.reduce((s, p) => s + p.y, 0) / 24;
        const dist = Math.sqrt((aCx - bCx) ** 2 + (aCy - bCy) ** 2);
        if (dist < 400) {
          territories[i].neighbors.push(territories[j].kingdomId);
          territories[j].neighbors.push(territories[i].kingdomId);
        }
      }
    }

    return territories;
  }

  _generateRoads(settlements) {
    const roads = [];
    let id = 0;

    // MST within each kingdom
    for (const kingdom of [...new Set(settlements.map(s => s.kingdomId))]) {
      const kSettlements = settlements.filter(s => s.kingdomId === kingdom);
      const capital = kSettlements.find(s => s.type === 'capital') || kSettlements[0];
      if (!capital) continue;

      const connected = new Set([capital.id]);
      const unconnected = new Set(kSettlements.map(s => s.id));
      unconnected.delete(capital.id);

      while (unconnected.size > 0) {
        let bestDist = Infinity, bestFrom = null, bestTo = null;
        for (const fid of connected) {
          for (const tid of unconnected) {
            const f = settlements.find(s => s.id === fid);
            const t = settlements.find(s => s.id === tid);
            const d = Math.sqrt((f.x - t.x) ** 2 + (f.y - t.y) ** 2);
            if (d < bestDist) { bestDist = d; bestFrom = f; bestTo = t; }
          }
        }
        if (!bestFrom) break;
        roads.push({ id: `road_${id++}`, from: bestFrom.id, to: bestTo.id, distance: Math.round(bestDist), quality: 5 + Math.floor(Math.random() * 5), ownedBy: bestFrom.kingdomId, maintained: true });
        connected.add(bestTo.id);
        unconnected.delete(bestTo.id);
      }
    }

    // Inter-kingdom roads
    const capitals = settlements.filter(s => s.type === 'capital');
    for (let i = 0; i < capitals.length; i++) {
      for (let j = i + 1; j < capitals.length; j++) {
        const a = capitals[i], b = capitals[j];
        const dist = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
        if (dist < 350) {
          const aBorder = settlements.filter(s => s.kingdomId === a.kingdomId).sort((x, y) => Math.sqrt((x.x - b.x) ** 2 + (x.y - b.y) ** 2) - Math.sqrt((y.x - b.x) ** 2 + (y.y - b.y) ** 2))[0];
          const bBorder = settlements.filter(s => s.kingdomId === b.kingdomId).sort((x, y) => Math.sqrt((x.x - a.x) ** 2 + (x.y - a.y) ** 2) - Math.sqrt((y.x - a.x) ** 2 + (y.y - a.y) ** 2))[0];
          if (aBorder && bBorder) {
            roads.push({ id: `road_${id++}`, from: aBorder.id, to: bBorder.id, distance: Math.round(Math.sqrt((aBorder.x - bBorder.x) ** 2 + (aBorder.y - bBorder.y) ** 2)), quality: 3 + Math.floor(Math.random() * 4), ownedBy: null, maintained: Math.random() > 0.3 });
          }
        }
      }
    }

    return roads;
  }

  _buildLogisticsGraph(settlements, roads) {
    const nodes = new Map();
    const edges = [];
    const adjacency = new Map();

    for (const s of settlements) {
      nodes.set(s.id, s);
      adjacency.set(s.id, []);
    }

    for (const road of roads) {
      edges.push({
        from: road.from, to: road.to, distance: road.distance,
        transportMode: 'road', baseCost: Math.max(0.01, 0.05 * (11 - road.quality) / 10),
        baseTime: Math.ceil((road.distance / (20 + road.quality * 5)) * 10),
        quality: road.quality,
        seasonModifier: { spring: 1.0, summer: 1.0, autumn: 1.0, winter: 1.2 },
        ownedBy: road.ownedBy || undefined,
      });
      adjacency.get(road.from).push(road.to);
      adjacency.get(road.to).push(road.from);
    }

    // Dijkstra shortest paths
    const shortestPaths = new Map();
    for (const source of settlements) {
      const dist = new Map();
      const prev = new Map();
      const route = new Map();
      for (const [id] of nodes) { dist.set(id, Infinity); prev.set(id, null); route.set(id, []); }
      dist.set(source.id, 0);
      route.set(source.id, [source.id]);

      const unvisited = new Set(nodes.keys());
      while (unvisited.size > 0) {
        let cur = null, minD = Infinity;
        for (const id of unvisited) if (dist.get(id) < minD) { minD = dist.get(id); cur = id; }
        if (!cur || minD === Infinity) break;
        unvisited.delete(cur);

        for (const nid of (adjacency.get(cur) || [])) {
          if (!unvisited.has(nid)) continue;
          const e = edges.find(e => (e.from === cur && e.to === nid) || (e.from === nid && e.to === cur));
          if (!e) continue;
          const alt = dist.get(cur) + e.distance;
          if (alt < dist.get(nid)) {
            dist.set(nid, alt); prev.set(nid, cur);
            route.set(nid, [...route.get(cur), nid]);
          }
        }
      }

      for (const [targetId, r] of route) {
        if (targetId === source.id || r.length <= 1) continue;
        let totalDist = 0, totalCost = 0, totalTicks = 0;
        for (let i = 0; i < r.length - 1; i++) {
          const e = edges.find(e => (e.from === r[i] && e.to === r[i + 1]) || (e.from === r[i + 1] && e.to === r[i]));
          if (e) { totalDist += e.distance; totalCost += e.baseCost * e.distance; totalTicks += e.baseTime; }
        }
        shortestPaths.set(`${source.id}_${targetId}`, {
          from: source.id, to: targetId, route: r, totalDistance: totalDist,
          totalCost: Math.round(totalCost * 100) / 100, totalTicks,
          supplyRequired: { grain: Math.ceil(totalDist * 0.5), fresh_water: Math.ceil(totalDist * 0.3) },
          chokepoints: [],
        });
      }
    }

    return { nodes, edges, adjacency, shortestPaths };
  }

  _generateChokepoints(mountainRanges, rivers) {
    const chokepoints = [];
    for (const range of mountainRanges) {
      for (const pass of range.passes) {
        chokepoints.push({
          id: pass.id, name: pass.name, type: 'mountain_pass',
          x: pass.x, y: pass.y, width: pass.width,
          connects: pass.connects, strategicValue: 7 + Math.floor(Math.random() * 3), defensible: true,
        });
      }
    }
    for (const river of rivers) {
      if (river.length > 300) {
        const mid = river.waypoints[Math.floor(river.waypoints.length / 2)];
        chokepoints.push({
          id: `${river.id}_ford`, name: `${river.name} Ford`, type: 'ford',
          x: mid.x, y: mid.y, width: 2,
          connects: { from: 'North', to: 'South' },
          strategicValue: 5 + Math.floor(Math.random() * 3), defensible: true,
        });
      }
    }
    return chokepoints;
  }

  _generateRegionData(col, row, terrainGrid, settlements, roads, rivers, kingdomTerritories, resources) {
    const rSettlements = settlements.filter(s => s.regionKey === `${col}_${row}`);
    const rResources = resources.filter(r => r.regionKey === `${col}_${row}`);

    const terrain = [];
    const terrainColors = [];
    for (let lr = 0; lr < 16; lr++) {
      for (let lc = 0; lc < 16; lc++) {
        const idx = ((row * 16 + lr) * terrainGrid.width + (col * 16 + lc));
        const tile = terrainGrid.tiles[idx] || { type: 'ocean', elevation: 0, biome: 'tropical', fertility: 0, defensibility: 0, movementCost: 1, climateZone: 'temperate', resourceIds: [], waterLevel: 0, forestDensity: 0 };
        terrain.push(tile);
        terrainColors.push(this._terrainColor(tile.type));
      }
    }

    const localRoads = roads.filter(r => {
      const f = settlements.find(s => s.id === r.from);
      const t = settlements.find(s => s.id === r.to);
      return f && t && (f.regionKey === `${col}_${row}` || t.regionKey === `${col}_${row}`);
    }).map(r => {
      const f = settlements.find(s => s.id === r.from);
      const t = settlements.find(s => s.id === r.to);
      return { roadId: r.id, from: { x: f.x - col * 160, y: f.y - row * 160 }, to: { x: t.x - col * 160, y: t.y - row * 160 }, quality: r.quality, color: '#8B7355' };
    });

    const kingdomBorders = kingdomTerritories.filter(kt =>
      kt.polygon.some(p => p.x >= col * 160 && p.x < (col + 1) * 160 && p.y >= row * 160 && p.y < (row + 1) * 160)
    ).map(kt => ({
      kingdomId: kt.kingdomId, color: kt.color,
      segments: kt.polygon.map(p => ({ x: p.x - col * 160, y: p.y - row * 160 })),
    }));

    return {
      key: `${col}_${row}`, col, row, x: col * 160, y: row * 160,
      terrain, settlements: rSettlements, roads: localRoads, rivers: [],
      features: [], kingdomBorders, resources: rResources, terrainColors,
      hasWater: terrain.some(t => ['ocean', 'coast', 'river', 'lake'].includes(t.type)),
      hasMountains: terrain.some(t => ['mountain', 'peak', 'snow_cap'].includes(t.type)),
      hasSettlements: rSettlements.length > 0,
    };
  }

  _terrainColor(type) {
    const c = { deep_ocean: 0x1a3a5c, ocean: 0x2e6b9e, coast: 0x87CEEB, lowland: 0x7cb342, highland: 0x689f38, mountain: 0x8d6e63, peak: 0x9e9e9e, desert: 0xd4a76a, marsh: 0x8a9a5b, forest: 0x2e7d32, tundra: 0xb0bec5, grassland: 0x9ccc65, swamp: 0x558b2f, volcanic: 0x6d4c41, steppe: 0xc5a55a, fjord: 0x1565c0, river: 0x42a5f5, lake: 0x42a5f5, snow_cap: 0xf5f5f5 };
    return c[type] || 0x7cb342;
  }

  _generateMetadata(settlements, rivers, mountainRanges, lakes, chokepoints, kingdomTerritories) {
    return {
      name: 'Empire Quest World', version: '1.0.0',
      widthKm: WORLD_WIDTH_KM, heightKm: WORLD_HEIGHT_KM,
      tileCount: { width: WORLD_WIDTH_TILES, height: WORLD_HEIGHT_TILES },
      regionCount: { cols: 30, rows: 20 },
      kingdoms: kingdomTerritories.map(k => k.kingdomId),
      settlements: settlements.length, rivers: rivers.length,
      mountainRanges: mountainRanges.length, lakes: lakes.length,
      chokepoints: chokepoints.length,
      startingPositions: settlements.filter(s => s.startingPosition).length,
    };
  }

  _balanceReport(settlements) {
    const starts = settlements.filter(s => s.startingPosition);
    const lines = [
      '\n' + '='.repeat(80), 'STARTING POSITION BALANCE REPORT', '='.repeat(80), '',
      `${'Kingdom'.padEnd(25)} ${'Name'.padEnd(20)} ${'Eco'.padEnd(5)} ${'Food'.padEnd(5)} ${'Def'.padEnd(5)} ${'Off'.padEnd(5)} ${'Dip'.padEnd(5)} ${'Total'.padEnd(6)}`,
      '-'.repeat(80),
    ];
    for (const s of starts.sort((a, b) => a.kingdomId.localeCompare(b.kingdomId))) {
      const sc = s.startScore;
      const total = sc.economy + sc.food + sc.defense + sc.offense + sc.diplomacy;
      lines.push(`${s.kingdomId.padEnd(25)} ${s.name.padEnd(20)} ${String(sc.economy).padEnd(5)} ${String(sc.food).padEnd(5)} ${String(sc.defense).padEnd(5)} ${String(sc.offense).padEnd(5)} ${String(sc.diplomacy).padEnd(5)} ${String(total).padEnd(6)}`);
    }
    lines.push('-'.repeat(80), '='.repeat(80));
    return lines.join('\n');
  }
}

// ============================================================================
// Run
// ============================================================================

if (require.main === module) {
  const generator = new WorldGenerator(42);
  const outputDir = path.join(__dirname, '..', 'data', 'world');
  generator.generate(outputDir);
}

module.exports = { WorldGenerator, ContinentGenerator, TerrainClassifier, SettlementGenerator, RiverGenerator, MountainGenerator, LakeGenerator, ResourceGenerator };