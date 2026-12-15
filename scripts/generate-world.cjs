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

// See generate-world-part2.cjs for remaining classes and main generation logic