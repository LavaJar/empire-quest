# Empire Quest — Large World Map Architecture

> **Version:** 1.0  
> **Date:** 2026-08-06  
> **Status:** Design document for Large World Map Rebuild  
> **Author:** Pokee AI Agent

---

## 1. Executive Summary

Empire Quest currently uses a 2000×1500 Canvas 2D map with 6 hardcoded kingdoms, 4 rivers, and ~15 hand-placed features. This document specifies the architecture for a **large-scale fantasy world** measuring **4800×3200 km** (logical distance) with **128 potential kingdom starts**, a detailed **logistics graph**, and **multi-scale rendering** (World → Realm → Regional → Micro).

The new system replaces the current `MapRenderer.ts` with a layered architecture:
- **World Data Layer**: Precomputed terrain, settlements, roads, climate zones
- **Logistics Graph**: Dijkstra-weighted connectivity between all settlements
- **Region Streaming**: Load/unload regions based on viewport
- **Multi-Scale Renderer**: Four zoom levels with appropriate detail

---

## 2. World Dimensions & Coordinate System

### 2.1 Logical World Space

| Property | Value |
|----------|-------|
| World width | 4800 km |
| World height | 3200 km |
| Tile size | 10 km × 10 km |
| Total tiles | 480 × 320 = 153,600 tiles |
| Grid resolution | 480 columns × 320 rows |

### 2.2 Coordinate Systems

```
Logical coordinates:  (x, y) in km, origin = top-left of continent
Tile coordinates:     (col, row) where col = floor(x/10), row = floor(y/10)
Region coordinates:   (region_col, region_row) where each region = 16×16 tiles (160×160 km)
Screen coordinates:   (px, py) — renderer output, depends on zoom level
```

### 2.3 Region Grid

The world is divided into **30 × 20 = 600 regions** (each 160×160 km):

```
Region (0,0)        Region (0,1)        ...
Region (1,0)        Region (1,1)        ...
...
Region (29,0)       Region (29,1)       ...
```

Each region is independently loadable. Only regions near the viewport are loaded.

### 2.4 Zoom Levels

| Level | Name | Scale | Visible area | Tile detail | Use case |
|-------|------|-------|-------------|-------------|----------|
| 0 | World | 1:4,800,000 | Entire continent | 1 pixel per 100 km tile | Strategic overview, kingdom borders |
| 1 | Realm | 1:600,000 | ~800×800 km | 1 pixel per 10 km tile | Regional strategy, army movement |
| 2 | Regional | 1:100,000 | ~160×160 km (1 region) | 1 pixel per 1 km | Tactical planning, logistics |
| 3 | Micro | 1:10,000 | ~16×16 km | 1 pixel per 100m | Siege view, settlement detail |

---

## 3. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        Game UI Layer                            │
│  ┌──────────┐  ┌──────────────┐  ┌──────────┐  ┌────────────┐ │
│  │ Map Tab  │  │ Battle View  │  │ Minimap  │  │ Sidebar    │ │
│  └────┬─────┘  └──────┬───────┘  └────┬─────┘  └────┬───────┘ │
│       │               │               │              │          │
├───────┼───────────────┼───────────────┼──────────────┼──────────┤
│       ▼               ▼               ▼              ▼          │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              MapRenderer (Multi-Scale)                    │  │
│  │  ┌────────────┐  ┌────────────┐  ┌───────────────────┐  │  │
│  │  │ WorldZoom  │  │ RealmZoom  │  │ RegionalZoom      │  │  │
│  │  │ Renderer   │  │ Renderer   │  │ Renderer + Micro  │  │  │
│  │  └────────────┘  └────────────┘  └───────────────────┘  │  │
│  └──────────────────────────────────────────────────────────┘  │
│       │               │               │                        │
├───────┼───────────────┼───────────────┼────────────────────────┤
│       ▼               ▼               ▼                        │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              RegionManager (Streaming)                    │  │
│  │  ┌────────────┐  ┌────────────┐  ┌───────────────────┐  │  │
│  │  │ Region     │  │ Region     │  │ Region            │  │  │
│  │  │ Cache      │  │ Loader     │  │ Unloader          │  │  │
│  │  └────────────┘  └────────────┘  └───────────────────┘  │  │
│  └──────────────────────────────────────────────────────────┘  │
│       │                                                       │
├───────┼────────────────────────────────────────────────────────┤
│       ▼                                                       │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              WorldDataManager                             │  │
│  │  ┌────────────┐  ┌────────────┐  ┌───────────────────┐  │  │
│  │  │ Terrain    │  │ Settlement │  │ Logistics Graph   │  │  │
│  │  │ Data       │  │ Data       │  │ (Adjacency)       │  │  │
│  │  └────────────┘  └────────────┘  └───────────────────┘  │  │
│  │  ┌────────────┐  ┌────────────┐  ┌───────────────────┐  │  │
│  │  │ Kingdom    │  │ Resource   │  │ Climate &         │  │  │
│  │  │ Data       │  │ Data       │  │ Season Data       │  │  │
│  │  └────────────┘  └────────────┘  └───────────────────┘  │  │
│  └──────────────────────────────────────────────────────────┘  │
│       │                                                       │
├───────┼────────────────────────────────────────────────────────┤
│       ▼                                                       │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Data Files (JSON/CSV)                        │  │
│  │  data/world/terrain.json                                  │  │
│  │  data/world/settlements.json                              │  │
│  │  data/world/roads.json                                    │  │
│  │  data/world/kingdoms.json                                 │  │
│  │  data/world/resources.json                                │  │
│  │  data/world/climate.json                                  │  │
│  │  data/world/regions/ (600 region files)                   │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Data Layer Design

### 4.1 File Structure

```
data/world/
├── world.json              # World metadata, dimensions, continent outline
├── terrain.json            # 480×320 grid: terrain type, elevation, biome per tile
├── rivers.json             # River paths (waypoint arrays), confluences, deltas
├── mountains.json          # Mountain ranges, peaks, passes
├── lakes.json              # Lake polygons, shore coordinates
├── climate.json            # Climate zone map, seasonal modifiers
├── kingdoms.json           # 16 major kingdoms + 112 minor territories
├── settlements.json        # All cities, towns, villages, forts, ports
├── roads.json              # Road network: segments, quality, ownership
├── resources.json          # Resource deposits, mines, forests, fisheries
├── chokepoints.json        # Strategic chokepoints (passes, bridges, straits)
├── logistics.json          # Precomputed adjacency graph + shortest paths
└── regions/                # 600 pre-baked region files (one per 160×160 km)
    ├── 0_0.json
    ├── 0_1.json
    └── ...
```

### 4.2 Terrain Data

Each tile (10×10 km) stores:

```typescript
interface TerrainTile {
  type: TerrainType;       // ocean, deep_ocean, coast, lowland, highland, mountain, peak, desert, marsh, forest, tundra, grassland, swamp
  elevation: number;       // 0-10000 meters
  biome: BiomeType;        // tropical, temperate, continental, arid, polar, etc.
  fertility: number;       // 0-100 (crop yield potential)
  defensibility: number;   // 0-100 (combat defense bonus)
  movementCost: number;    // base movement cost multiplier (1.0 = normal)
  resources: string[];     // resource IDs available on this tile
}
```

### 4.3 Settlement Data

```typescript
interface Settlement {
  id: string;
  name: string;
  type: 'capital' | 'city' | 'town' | 'village' | 'fort' | 'port' | 'castle';
  x: number;              // km coordinate
  y: number;
  kingdomId: string;
  population: number;
  level: number;          // 1-10
  buildings: Building[];
  terrainType: TerrainType;
  hasHarbor: boolean;
  hasCastle: boolean;
  hasMarket: boolean;
  regionKey: string;      // "col_row" for region loading
  adjacencyIds: string[]; // connected settlement IDs (road/water)
}
```

### 4.4 Logistics Graph

```typescript
interface LogisticsEdge {
  from: string;           // settlement ID
  to: string;             // settlement ID
  distance: number;       // km
  transportMode: 'road' | 'river' | 'coastal' | 'mountain_pass' | 'off_road';
  baseCost: number;       // gold per unit per km
  baseTime: number;       // ticks to traverse
  quality: number;        // 1-10 (road quality, affects speed/cost)
  seasonModifier: {       // seasonal cost multipliers
    spring: number;
    summer: number;
    autumn: number;
    winter: number;
  };
  chokepointId?: string;  // if this edge is a strategic chokepoint
  ownedBy?: string;       // kingdom that owns/maintains this route
}

interface LogisticsGraph {
  nodes: Settlement[];
  edges: LogisticsEdge[];
  adjacency: Record<string, string[]>; // settlementId -> [neighborIds]
}
```

### 4.5 Region Files (Streaming Units)

Each region file contains everything needed to render a 160×160 km area:

```typescript
interface RegionData {
  key: string;            // "col_row"
  col: number;
  row: number;
  x: number;             // world km coordinate (top-left)
  y: number;
  terrain: TerrainTile[]; // 16×16 tiles (flattened array of 256)
  settlements: Settlement[];
  roads: RoadSegment[];
  rivers: RiverSegment[];
  features: MapFeature[];
  kingdomBorders: KingdomBorder[];
  resources: ResourceNode[];
  // Precomputed for fast rendering
  terrainPalette: number[]; // color indices for fast canvas fill
  roadPaths: Path2D[];      // pre-baked canvas paths
}
```

---

## 5. Rendering Architecture

### 5.1 Canvas Strategy

| Zoom Level | Canvas Size | Technique |
|-----------|-------------|-----------|
| World | 1920×1280 | Pre-rendered terrain texture + overlay layers |
| Realm | 1920×1280 | Tile-based rendering with LOD |
| Regional | 1920×1280 | Full tile detail + settlement icons |
| Micro | 1920×1280 | Individual building rendering + terrain detail |

### 5.2 Layer Stack (rendered bottom-to-top)

```
Layer 0: Ocean / water background
Layer 1: Terrain base colors (tile fill)
Layer 2: Elevation shading (gradient overlay)
Layer 3: Climate/biome overlay (forest texture, desert pattern)
Layer 4: Rivers & lakes
Layer 5: Roads & paths
Layer 6: Kingdom borders & territories
Layer 7: Settlements (icons + labels)
Layer 8: Armies & units
Layer 9: Active events (battles, sieges, trade convoys)
Layer 10: UI overlay (selection, tooltips, minimap)
```

### 5.3 Performance Targets

| Metric | Target |
|--------|--------|
| Initial load time | < 2 seconds |
| Region load time | < 100ms |
| Render frame time | < 16ms (60 FPS) |
| Memory usage | < 50MB for full world data |
| Max concurrent regions | 9 (3×3 grid around viewport) |

---

## 6. Kingdom Placement Strategy

### 6.1 16 Major Kingdoms

The world supports 16 major kingdoms with distinct geographic identities:

| # | Kingdom | Region | Terrain | Key Resources | Strategic Position |
|---|---------|--------|---------|---------------|-------------------|
| 1 | Verdant Realm | NW plains | Fertile lowlands | Grain, timber, horses | Breadbasket, central trade hub |
| 2 | Azure Coast | SW coast | Coastal, harbors | Fish, salt, timber | Maritime trade, naval power |
| 3 | Sands of Zahar | SE desert | Desert, oases | Gold, horses, leather | Controls desert trade routes |
| 4 | Ironpeak Hold | NE mountains | Mountains, mines | Iron, stone, weapons | Mountain fortress, weapon producer |
| 5 | Thornwall | W coast | Forests, hills | Timber, game, herbs | Lumber capital, naval shipyards |
| 6 | Sunreach | S coast | Coastal plains | Grain, wine, cloth | Agricultural + trade |
| 7 | Frostgate | N coast | Tundra, fjords | Iron, timber, furs | Northern defense, fjord harbors |
| 8 | Crimson Marches | Central plains | Grasslands, hills | Horses, grain, livestock | Cavalry power, buffer state |
| 9 | Shadowfen | SW marshes | Marsh, rivers | Salt, reeds, fish | Difficult terrain, amphibious forces |
| 10 | Goldcrest | E highlands | Highland, mines | Gold, gems, silver | Wealthy but vulnerable |
| 11 | Stormhold | NW coast | Coastal cliffs | Fish, timber, stone | Naval power, storm-resistant ports |
| 12 | Emberlands | SE volcanic | Volcanic, hot springs | Sulfur, obsidian, iron | Unique resources, harsh terrain |
| 13 | Silvermere | Central lakes | Lakes, lowlands | Fish, pearls, grain | Inland water trade hub |
| 14 | Thornwald | W forests | Dense forest | Timber, game, herbs | Lumber, archer training |
| 15 | Duskreach | SW steppe | Steppe, grassland | Horses, livestock, leather | Nomadic cavalry, fast movement |
| 16 | Brightwater | NE rivers | River valleys | Grain, cloth, tools | River trade, fertile valleys |

### 6.2 128 Potential Starts

Each major kingdom contains 8 potential starting positions (capital + 7 cities/towns):
- **Capital**: Always available, strongest starting position
- **Major cities**: 2-3 per kingdom, good starting positions
- **Border towns**: 2-4 per kingdom, challenging but strategic starts

Total: 16 capitals + ~40 major cities + ~72 border towns = 128 starts.

### 6.3 Starting Position Balance

Each start is rated on 5 axes (1-10 scale):

| Axis | Description |
|------|-------------|
| Economy | Starting gold + resource diversity |
| Food Security | Grain production + water access |
| Defense | Terrain defensibility + natural barriers |
| Offense | Army production capacity + mobility |
| Diplomacy | Number of neighbors + trade potential |

No start should exceed 8 on any single axis, and total score should be 25-35.

---

## 7. Climate & Seasons

### 7.1 Climate Zones

| Zone | Regions | Temperature | Precipitation | Effects |
|------|---------|-------------|---------------|---------|
| Tropical | Southern coast | Hot year-round | High | +20% crop yield, no winter |
| Temperate | Central belt | Mild | Moderate | Standard yields |
| Continental | Interior | Cold winters, hot summers | Low | -30% winter yields, +50% summer |
| Arid | SE desert | Hot, dry | Very low | -50% yields, water scarcity |
| Boreal | Northern coast | Cold | Moderate | -20% yields, +furs, -movement winter |
| Maritime | Western coast | Mild, wet | High | +timber, +fishing, fog events |
| Highland | Mountain regions | Cold, variable | Variable | +mining, -farming, +defense |

### 7.2 Seasonal Effects

| Season | Duration | Global Effects |
|--------|----------|---------------|
| Spring | 90 days | +20% movement, +10% yields, rivers flood |
| Summer | 90 days | +30% yields, -10% water, heat events |
| Autumn | 90 days | Standard yields, harvest bonus, storms |
| Winter | 90 days | -30% yields, +50% movement cost in snow, river freeze |

---

## 8. Integration with Simulation Engine

### 8.1 Army Movement

Armies now move between **settlements** using the logistics graph:

```typescript
interface ArmyMovement {
  armyId: string;
  fromSettlement: string;
  toSettlement: string;
  route: string[];        // ordered list of settlement IDs
  distance: number;       // total km
  estimatedTicks: number; // ticks to complete
  cost: number;           // gold cost
  supplyRequired: {       // resources needed for march
    grain: number;
    fresh_water: number;
  };
}
```

The simulation engine queries the logistics graph for shortest paths, movement costs, and supply requirements.

### 8.2 Resource Production

Settlements produce resources based on:
- **Terrain type** (fertility, available resources)
- **Buildings** (mills, mines, farms)
- **Climate zone** (seasonal modifiers)
- **Kingdom traits** (existing trait bonuses)

### 8.3 Trade Routes

Trade routes follow logistics graph edges. Trade convoys move between settlements, consuming time and supplies. Route safety depends on:
- **Terrain** (mountain passes vulnerable to ambush)
- **Ownership** (hostile territory = bandit risk)
- **Chokepoints** (controlled by kingdoms, can be taxed/blocked)

---

## 9. Migration Plan

### Phase 1: Data Foundation (This Cycle)
- [x] Architecture document (this file)
- [ ] World data types (`src/types/world.ts`)
- [ ] World data files (`data/world/*.json`)
- [ ] WorldDataManager class
- [ ] RegionManager class

### Phase 2: Rendering Engine
- [ ] Multi-scale MapRenderer rewrite
- [ ] World zoom level
- [ ] Realm zoom level
- [ ] Regional zoom level
- [ ] Micro zoom level
- [ ] Smooth zoom transitions

### Phase 3: Simulation Integration
- [ ] Army movement on logistics graph
- [ ] Settlement-based resource production
- [ ] Trade route simulation
- [ ] Climate/season effects on production

### Phase 4: Polish & Testing
- [ ] Region streaming tests
- [ ] Performance benchmarks
- [ ] Visual QA of all zoom levels
- [ ] Integration tests with simulation engine

---

## 10. Backward Compatibility

### Preserving Existing Data

The current 6 kingdoms are mapped to the new 16-kingdom system:

| Current Kingdom | New Kingdom | Notes |
|----------------|-------------|-------|
| Verdant Realm | Verdant Realm | Same, expanded territory |
| Azure Coast | Azure Coast | Same, expanded coastline |
| Sands of Zahar | Sands of Zahar | Same, expanded desert |
| Ironpeak Hold | Ironpeak Hold | Same, expanded mountains |
| Thornwall | Thornwall | Same, expanded forests |
| Sunreach | Sunreach | Same, expanded plains |

New kingdoms: Frostgate, Crimson Marches, Shadowfen, Goldcrest, Stormhold, Emberlands, Silvermere, Thornwald, Duskreach, Brightwater.

### Data Migration

Existing game states can be migrated by:
1. Mapping old kingdom IDs to new kingdom IDs (1:1 for existing 6)
2. Placing armies at nearest settlement in new world
3. Converting old feature positions to new coordinate system

---

## 11. Technical Decisions & Rationale

### Why 10 km tiles?
- 10 km provides a good balance: detailed enough for tactical planning, coarse enough for 153,600 tiles to fit in memory.
- Each region (160×160 km) = 16×16 tiles = 256 tiles. Small enough for fast JSON parsing.

### Why region-based streaming?
- Loading all 600 regions at once would be ~600KB-2MB of JSON. Too much for initial load.
- Streaming 9 regions (3×3 around viewport) = ~9-18MB max. Fast enough.
- Regions align with natural geographic boundaries (mountain ranges, river basins).

### Why precomputed logistics graph?
- Runtime Dijkstra on 500+ settlements is too slow for per-tick army movement.
- Precomputed shortest paths between all settlement pairs = O(n²) storage but O(1) lookup.
- 500 settlements × 500 = 250,000 pairs. Each pair stores route + cost + time. ~5MB.

### Why Canvas 2D (not WebGL/Three.js for map)?
- Canvas 2D is sufficient for 2D map rendering at 60 FPS.
- Three.js is reserved for Battle Theater (3D siege).
- Simpler codebase, easier to maintain, better text rendering.

### Why JSON data files (not binary)?
- JSON is human-readable, easy to edit for balance changes.
- Total world data ~10-20MB uncompressed. Acceptable for a browser game.
- Can be pre-compressed with gzip for production deployment.

---

## 12. Appendix: Continent Geography Overview

### 12.1 Major Landforms

| Feature | Type | Location | Size | Strategic Importance |
|---------|------|----------|------|---------------------|
| Ironpeak Mountains | Mountain range | NE quadrant | 800×400 km | Natural barrier, mining, mountain passes |
| Zahar Desert | Desert | SE quadrant | 1000×600 km | Harsh terrain, oasis cities, trade routes |
| Silvermere Lakes | Lake system | Central | 400×300 km | Inland water trade, fishing, pearls |
| Thornwall Forest | Dense forest | W coast | 600×400 km | Timber, game, difficult movement |
| Crimson Plains | Grassland | Central | 800×500 km | Cavalry breeding, open warfare |
| Shadowfen Marshes | Marsh | SW | 400×300 km | Amphibious terrain, salt production |
| Frostgate Fjords | Fjord system | N coast | 600×200 km | Natural harbors, naval bases |
| Emberlands | Volcanic region | SE edge | 300×200 km | Unique resources, harsh terrain |
| Azure Coastline | Coastline | S & W coasts | 2000 km | Maritime trade, fishing, ports |
| Brightwater Rivers | River system | NE | 1000 km | River trade, irrigation, transport |

### 12.2 Major Rivers

| River | Source | Mouth | Length | Tributaries | Strategic Notes |
|-------|--------|-------|--------|-------------|----------------|
| Silver River | Ironpeak Mts | Silvermere Lakes | 600 km | 4 | Trade route, irrigation |
| Azure River | Central highlands | Azure Sea | 800 km | 6 | Major trade artery |
| Zahar River | Desert oases | Emerald Sea | 500 km | 2 | Lifeline for desert kingdoms |
| Frost River | Northern glaciers | Frost Bay | 400 km | 3 | Frozen in winter, navigable summer |
| Thorn River | Thornwall Forest | Azure Sea | 350 km | 5 | Timber transport route |
| Crimson River | Central plains | Emerald Sea | 700 km | 8 | Largest river, major trade route |

### 12.3 Strategic Chokepoints

| Chokepoint | Type | Location | Connects | Strategic Value |
|-----------|------|----------|----------|----------------|
| Ironpeak Pass | Mountain pass | NE mountains | North ↔ South | Controls mountain trade, 3km wide |
| Zahar Strait | Sea strait | SE coast | Azure Sea ↔ Emerald Sea | Naval chokepoint, 20km wide |
| Silvermere Bridge | River crossing | Central lakes | East ↔ West | Only bridge across Silvermere, 1km wide |
| Thornwall Gap | Forest gap | W coast | Coast ↔ Interior | Only road through Thornwall Forest |
| Crimson Ford | River ford | Central plains | North ↔ South | Wide river crossing, easily defensible |
| Shadowfen Causeway | Marsh road | SW marshes | Southwest ↔ Central | Only all-weather road through marshes |

---

*End of Architecture Document*