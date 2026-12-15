// ============================================================================
// Empire Quest — World Map Data Types
// ============================================================================
// Large-scale fantasy world: 4800×3200 km, 480×320 tiles (10km each)
// 30×20 region grid (160×160 km per region)
// 16 major kingdoms, 128 potential starting positions
// ============================================================================

import { Position } from './index';

// ============================================================================
// 1. World Constants & Enums
// ============================================================================

export const WORLD_WIDTH_KM = 4800;
export const WORLD_HEIGHT_KM = 3200;
export const TILE_SIZE_KM = 10;
export const WORLD_WIDTH_TILES = WORLD_WIDTH_KM / TILE_SIZE_KM;   // 480
export const WORLD_HEIGHT_TILES = WORLD_HEIGHT_KM / TILE_SIZE_KM; // 320
export const TOTAL_TILES = WORLD_WIDTH_TILES * WORLD_HEIGHT_TILES; // 153,600

export const REGION_TILES = 16;           // 16×16 tiles per region
export const REGION_SIZE_KM = REGION_TILES * TILE_SIZE_KM;        // 160 km
export const REGIONS_COLS = Math.ceil(WORLD_WIDTH_TILES / REGION_TILES);   // 30
export const REGIONS_ROWS = Math.ceil(WORLD_HEIGHT_TILES / REGION_TILES);  // 20
export const TOTAL_REGIONS = REGIONS_COLS * REGIONS_ROWS; // 600

export const MAX_CONCURRENT_REGIONS = 9; // 3×3 grid around viewport

// ============================================================================
// 2. Terrain Types
// ============================================================================

export type TerrainType =
  | 'deep_ocean'
  | 'ocean'
  | 'coast'
  | 'lowland'
  | 'highland'
  | 'mountain'
  | 'peak'
  | 'desert'
  | 'marsh'
  | 'forest'
  | 'tundra'
  | 'grassland'
  | 'swamp'
  | 'volcanic'
  | 'steppe'
  | 'fjord'
  | 'river'
  | 'lake'
  | 'snow_cap';

export const TERRAIN_MOVEMENT_COSTS: Record<TerrainType, number> = {
  deep_ocean: Infinity,
  ocean: Infinity,
  coast: 1.0,
  lowland: 1.0,
  highland: 1.5,
  mountain: 3.0,
  peak: Infinity,
  desert: 1.8,
  marsh: 2.5,
  forest: 1.5,
  tundra: 1.3,
  grassland: 1.0,
  swamp: 3.0,
  volcanic: 2.0,
  steppe: 0.9,
  fjord: Infinity,
  river: 1.2,
  lake: Infinity,
  snow_cap: Infinity,
};

export const TERRAIN_DEFENSIBILITY: Record<TerrainType, number> = {
  deep_ocean: 0,
  ocean: 0,
  coast: 20,
  lowland: 10,
  highland: 40,
  mountain: 70,
  peak: 100,
  desert: 30,
  marsh: 50,
  forest: 45,
  tundra: 35,
  grassland: 15,
  swamp: 60,
  volcanic: 40,
  steppe: 10,
  fjord: 60,
  river: 25,
  lake: 0,
  snow_cap: 80,
};

export const TERRAIN_FERTILITY: Record<TerrainType, number> = {
  deep_ocean: 0,
  ocean: 0,
  coast: 40,
  lowland: 70,
  highland: 30,
  mountain: 5,
  peak: 0,
  desert: 5,
  marsh: 20,
  forest: 25,
  tundra: 10,
  grassland: 60,
  swamp: 10,
  volcanic: 15,
  steppe: 45,
  fjord: 0,
  river: 80,
  lake: 0,
  snow_cap: 0,
};

// ============================================================================
// 3. Biome Types
// ============================================================================

export type BiomeType =
  | 'tropical'
  | 'temperate'
  | 'continental'
  | 'arid'
  | 'polar'
  | 'maritime'
  | 'highland'
  | 'volcanic'
  | 'wetland'
  | 'steppe'
  | 'ocean';

// ============================================================================
// 4. Climate Zone Types
// ============================================================================

export type ClimateZone =
  | 'tropical'
  | 'temperate'
  | 'continental'
  | 'arid'
  | 'boreal'
  | 'maritime'
  | 'highland'
  | 'volcanic'
  | 'wetland'
  | 'steppe';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SeasonalModifier {
  spring: number;   // multiplier (1.0 = normal)
  summer: number;
  autumn: number;
  winter: number;
}

export interface ClimateZoneData {
  id: ClimateZone;
  name: string;
  temperature: { min: number; max: number }; // Celsius
  precipitation: 'very_low' | 'low' | 'moderate' | 'high' | 'very_high';
  productionModifier: SeasonalModifier;
  movementModifier: SeasonalModifier;
  description: string;
}

// ============================================================================
// 5. Terrain Tile
// ============================================================================

export interface TerrainTile {
  type: TerrainType;
  elevation: number;       // meters above sea level (0-10000)
  biome: BiomeType;
  fertility: number;       // 0-100
  defensibility: number;   // 0-100
  movementCost: number;    // multiplier (1.0 = normal)
  climateZone: ClimateZone;
  resourceIds: string[];   // IDs of resources on this tile
  waterLevel: number;      // 0-100 (for marshes, swamps, coasts)
  forestDensity: number;   // 0-100 (for forests)
}

// ============================================================================
// 6. Terrain Grid (full world)
// ============================================================================

export interface TerrainGrid {
  width: number;    // columns (480)
  height: number;   // rows (320)
  tiles: TerrainTile[]; // flat array, index = row * width + col
}

export function tileIndex(row: number, col: number, width: number): number {
  return row * width + col;
}

export function getTile(grid: TerrainGrid, row: number, col: number): TerrainTile | undefined {
  if (row < 0 || row >= grid.height || col < 0 || col >= grid.width) return undefined;
  return grid.tiles[tileIndex(row, col, grid.width)];
}

export function kmToTile(km: number): number {
  return Math.floor(km / TILE_SIZE_KM);
}

export function tileToKm(tile: number): number {
  return tile * TILE_SIZE_KM;
}

export function kmToRegion(km: number): number {
  return Math.floor(km / REGION_SIZE_KM);
}

export function regionToKm(region: number): number {
  return region * REGION_SIZE_KM;
}

// ============================================================================
// 7. River Data
// ============================================================================

export interface RiverWaypoint {
  x: number;  // km
  y: number;
}

export interface RiverData {
  id: string;
  name: string;
  waypoints: RiverWaypoint[];
  source: string;       // mountain range or lake name
  mouth: string;        // sea, lake, or river name
  length: number;       // km
  width: number;        // km (average)
  navigable: boolean;
  navigableSeasons: Season[]; // seasons when navigable
  tributaries: string[]; // IDs of tributary rivers
  kingdomIds: string[]; // kingdoms the river flows through
}

// ============================================================================
// 8. Mountain Data
// ============================================================================

export interface MountainPeak {
  id: string;
  name: string;
  x: number;  // km
  y: number;
  elevation: number;  // meters
  snowCapped: boolean;
}

export interface MountainPass {
  id: string;
  name: string;
  x: number;  // km
  y: number;
  elevation: number;  // meters
  width: number;      // km (passable width)
  movementCost: number;
  navigableSeasons: Season[];
  connects: { from: string; to: string }; // region or kingdom names
}

export interface MountainRange {
  id: string;
  name: string;
  peaks: MountainPeak[];
  passes: MountainPass[];
  boundingBox: { x1: number; y1: number; x2: number; y2: number }; // km
  averageElevation: number;
  resourceIds: string[]; // mines, quarries in this range
}

// ============================================================================
// 9. Lake Data
// ============================================================================

export interface LakeData {
  id: string;
  name: string;
  center: { x: number; y: number }; // km
  radius: number; // km (approximate)
  polygon: Position[]; // detailed shoreline
  area: number; // km²
  depth: number; // meters (average)
  freshWater: boolean;
  navigable: boolean;
  resourceIds: string[]; // fish, pearls, etc.
  kingdomIds: string[]; // kingdoms bordering the lake
}

// ============================================================================
// 10. Settlement Data
// ============================================================================

export type SettlementType = 'capital' | 'city' | 'town' | 'village' | 'fort' | 'port' | 'castle' | 'outpost';

export type TransportMode = 'road' | 'river' | 'coastal' | 'mountain_pass' | 'off_road';

export interface SettlementBuilding {
  id: string;
  type: 'harbor' | 'castle' | 'market' | 'barracks' | 'granary' | 'warehouse' | 'dock' | 'bridge' | 'fortification';
  level: number; // 1-10
  capacity?: number;
}

export interface Settlement {
  id: string;
  name: string;
  type: SettlementType;
  x: number;           // km coordinate
  y: number;
  kingdomId: string;
  population: number;
  level: number;       // 1-10
  buildings: SettlementBuilding[];
  terrainType: TerrainType;
  hasHarbor: boolean;
  hasCastle: boolean;
  hasMarket: boolean;
  regionKey: string;   // "col_row"
  adjacencyIds: string[]; // connected settlement IDs
  production: {
    grain: number;
    timber: number;
    stone: number;
    fresh_water: number;
    gold: number;
    tools: number;
    cloth: number;
    fish: number;
    iron_ore: number;
    horses: number;
  };
  startingPosition: boolean; // can player start here?
  startScore: {
    economy: number;    // 1-10
    food: number;       // 1-10
    defense: number;    // 1-10
    offense: number;    // 1-10
    diplomacy: number;  // 1-10
  };
}

// ============================================================================
// 11. Road Data
// ============================================================================

export interface RoadSegment {
  id: string;
  from: string;        // settlement ID
  to: string;          // settlement ID
  distance: number;    // km
  quality: number;     // 1-10
  ownedBy: string;     // kingdom ID
  maintained: boolean;
  chokepointId?: string;
}

// ============================================================================
// 12. Logistics Graph
// ============================================================================

export interface LogisticsEdge {
  from: string;        // settlement ID
  to: string;          // settlement ID
  distance: number;    // km
  transportMode: TransportMode;
  baseCost: number;    // gold per unit per km
  baseTime: number;    // ticks to traverse
  quality: number;     // 1-10
  seasonModifier: SeasonalModifier;
  chokepointId?: string;
  ownedBy?: string;    // kingdom ID
}

export interface LogisticsPath {
  from: string;
  to: string;
  route: string[];     // ordered settlement IDs
  totalDistance: number;
  totalCost: number;
  totalTicks: number;
  supplyRequired: {
    grain: number;
    fresh_water: number;
  };
  chokepoints: string[]; // chokepoint IDs on this route
}

export interface LogisticsGraph {
  nodes: Map<string, Settlement>;
  edges: LogisticsEdge[];
  adjacency: Map<string, string[]>; // settlementId -> [neighborIds]
  shortestPaths: Map<string, LogisticsPath>; // "from_to" -> path
}

// ============================================================================
// 13. Resource Data
// ============================================================================

export type ResourceType =
  | 'grain'
  | 'timber'
  | 'stone'
  | 'fresh_water'
  | 'gold'
  | 'iron_ore'
  | 'silver'
  | 'copper'
  | 'tin'
  | 'lead'
  | 'coal'
  | 'charcoal'
  | 'salt'
  | 'fish'
  | 'horses'
  | 'leather'
  | 'cloth'
  | 'tools'
  | 'weapons'
  | 'armor'
  | 'wine'
  | 'spices'
  | 'gems'
  | 'sulfur'
  | 'obsidian'
  | 'pearls'
  | 'furs'
  | 'herbs'
  | 'reeds'
  | 'game';

export interface ResourceNode {
  id: string;
  type: ResourceType;
  x: number;    // km
  y: number;
  quality: number;  // 1-10
  abundance: number; // 1-100
  kingdomId: string;
  regionKey: string;
  extractable: boolean;
  depletionRate: number; // per tick (0 = infinite)
}

// ============================================================================
// 14. Chokepoint Data
// ============================================================================

export type ChokepointType = 'mountain_pass' | 'bridge' | 'strait' | 'ford' | 'causeway' | 'gap';

export interface Chokepoint {
  id: string;
  name: string;
  type: ChokepointType;
  x: number;    // km
  y: number;
  width: number; // km (passable width)
  connects: { from: string; to: string }; // region/kingdom names
  strategicValue: number; // 1-10
  defensible: boolean;
  controlledBy?: string; // kingdom ID
  toll?: number; // gold per unit
}

// ============================================================================
// 15. Kingdom Territory Data
// ============================================================================

export interface KingdomBorderSegment {
  from: Position;
  to: Position;
}

export interface KingdomTerritory {
  kingdomId: string;
  name: string;
  capitalId: string; // settlement ID
  polygon: Position[]; // territory outline in km
  area: number; // km²
  settlements: string[]; // settlement IDs
  resources: string[]; // resource IDs
  climateZones: ClimateZone[];
  coastline: number; // km of coastline
  neighbors: string[]; // adjacent kingdom IDs
  color: string;
  colorLight: string;
  colorDark: string;
  territoryColor: string;
}

// ============================================================================
// 16. Region Data (Streaming Unit)
// ============================================================================

export interface RegionKey {
  col: number;
  row: number;
}

export function regionKeyToString(key: RegionKey): string {
  return `${key.col}_${key.row}`;
}

export function regionKeyFromString(str: string): RegionKey {
  const [col, row] = str.split('_').map(Number);
  return { col, row };
}

export interface KingdomBorder {
  kingdomId: string;
  color: string;
  segments: Position[]; // polygon points in local region coordinates
}

export interface RiverSegment {
  riverId: string;
  name: string;
  waypoints: Position[]; // local coordinates within region
  color: string;
}

export interface RoadSegmentLocal {
  roadId: string;
  from: Position;
  to: Position;
  quality: number;
  color: string;
}

export interface RegionData {
  key: string;        // "col_row"
  col: number;
  row: number;
  x: number;         // world km (top-left)
  y: number;
  terrain: TerrainTile[]; // 16×16 = 256 tiles
  settlements: Settlement[];
  roads: RoadSegmentLocal[];
  rivers: RiverSegment[];
  features: WorldFeature[]; // world-specific features
  kingdomBorders: KingdomBorder[];
  resources: ResourceNode[];
  // Precomputed for fast rendering
  terrainColors: number[]; // RGBA color for each tile (256 entries)
  hasWater: boolean;
  hasMountains: boolean;
  hasSettlements: boolean;
}

// ============================================================================
// 17. World Metadata
// ============================================================================

export interface WorldMetadata {
  name: string;
  version: string;
  widthKm: number;
  heightKm: number;
  tileCount: { width: number; height: number };
  regionCount: { cols: number; rows: number };
  continentOutline: Position[]; // polygon in km
  kingdoms: string[]; // kingdom IDs
  settlements: number; // total count
  rivers: number;
  mountainRanges: number;
  lakes: number;
  chokepoints: number;
  startingPositions: number;
}

// ============================================================================
// 18. Viewport & Camera
// ============================================================================

export type ZoomLevel = 'world' | 'realm' | 'regional' | 'micro';

export interface ZoomConfig {
  level: ZoomLevel;
  name: string;
  scale: number;          // pixels per km
  visibleAreaKm: number;  // diagonal visible area
  minZoom: number;
  maxZoom: number;
}

export const ZOOM_CONFIGS: Record<ZoomLevel, ZoomConfig> = {
  world: {
    level: 'world',
    name: 'World View',
    scale: 0.000208,       // 1920px / 4800km = 0.4px per km (fits full world in 1920px)
    visibleAreaKm: 4800,
    minZoom: 0.5,
    maxZoom: 2.0,
  },
  realm: {
    level: 'realm',
    name: 'Realm View',
    scale: 0.001667,       // 1920px / 800km
    visibleAreaKm: 800,
    minZoom: 0.5,
    maxZoom: 2.0,
  },
  regional: {
    level: 'regional',
    name: 'Regional View',
    scale: 0.012,          // 1920px / 160km
    visibleAreaKm: 160,
    minZoom: 0.5,
    maxZoom: 2.0,
  },
  micro: {
    level: 'micro',
    name: 'Micro View',
    scale: 0.12,           // 1920px / 16km
    visibleAreaKm: 16,
    minZoom: 0.5,
    maxZoom: 2.0,
  },
};

export interface CameraState {
  zoomLevel: ZoomLevel;
  zoom: number;           // within zoom level (minZoom to maxZoom)
  centerX: number;        // km
  centerY: number;
  targetCenterX: number;
  targetCenterY: number;
  targetZoom: number;
  targetZoomLevel: ZoomLevel;
  isAnimating: boolean;
}

export interface Viewport {
  x: number;    // km (top-left)
  y: number;
  width: number; // km
  height: number;
  zoomLevel: ZoomLevel;
  zoom: number;
}

export function viewportRegions(viewport: Viewport): RegionKey[] {
  const startCol = kmToRegion(viewport.x) - 1;
  const startRow = kmToRegion(viewport.y) - 1;
  const endCol = kmToRegion(viewport.x + viewport.width) + 1;
  const endRow = kmToRegion(viewport.y + viewport.height) + 1;

  const regions: RegionKey[] = [];
  for (let row = Math.max(0, startRow); row <= Math.min(REGIONS_ROWS - 1, endRow); row++) {
    for (let col = Math.max(0, startCol); col <= Math.min(REGIONS_COLS - 1, endCol); col++) {
      regions.push({ col, row });
    }
  }
  return regions;
}

// ============================================================================
// 19. Map Feature (re-export from existing types for compatibility)
// ============================================================================

// Re-use existing MapFeature from types/index.ts
// The world system adds these additional feature types:
export type WorldFeatureType =
  | 'mountain_range'
  | 'river'
  | 'lake'
  | 'chokepoint'
  | 'trade_route'
  | 'resource_deposit'
  | 'climate_boundary'
  | 'territory_border';

export interface WorldFeature {
  id: string;
  type: WorldFeatureType;
  name: string;
  position: Position;
  boundingBox?: { x1: number; y1: number; x2: number; y2: number };
  polygon?: Position[];
  properties: Record<string, unknown>;
}

// ============================================================================
// 20. World Data Manager Interface
// ============================================================================

export interface WorldDataManager {
  // Initialization
  initialize(): Promise<void>;
  isInitialized(): boolean;

  // World metadata
  getMetadata(): WorldMetadata;

  // Terrain
  getTerrainGrid(): TerrainGrid;
  getTileAt(x: number, y: number): TerrainTile | undefined;
  getTilesInRegion(col: number, row: number): TerrainTile[];

  // Kingdoms
  getKingdoms(): KingdomTerritory[];
  getKingdom(id: string): KingdomTerritory | undefined;
  getKingdomsAt(x: number, y: number): KingdomTerritory[];

  // Settlements
  getSettlements(): Settlement[];
  getSettlement(id: string): Settlement | undefined;
  getSettlementsInRegion(col: number, row: number): Settlement[];
  getNearestSettlement(x: number, y: number, maxDistance?: number): Settlement | undefined;
  getStartingPositions(): Settlement[];

  // Logistics
  getLogisticsGraph(): LogisticsGraph;
  findPath(from: string, to: string): LogisticsPath | undefined;
  getNeighbors(settlementId: string): string[];
  getChokepoints(): Chokepoint[];

  // Resources
  getResources(): ResourceNode[];
  getResourcesInRegion(col: number, row: number): ResourceNode[];
  getResourcesByType(type: ResourceType): ResourceNode[];

  // Rivers & Mountains
  getRivers(): RiverData[];
  getMountainRanges(): MountainRange[];
  getLakes(): LakeData[];

  // Climate
  getClimateZoneAt(x: number, y: number): ClimateZone;
  getSeasonalModifier(zone: ClimateZone, season: Season): number;

  // Regions
  getRegionData(col: number, row: number): RegionData | undefined;
  getRegionsInViewport(viewport: Viewport): RegionData[];
}

// ============================================================================
// 21. Region Manager Interface
// ============================================================================

export interface RegionManager {
  // Loading
  loadRegion(col: number, row: number): Promise<RegionData | null>;
  unloadRegion(col: number, row: number): void;
  isRegionLoaded(col: number, row: number): boolean;

  // Viewport management
  updateViewport(viewport: Viewport): Promise<void>;
  getLoadedRegions(): RegionData[];

  // Cache
  getCacheSize(): number;
  clearCache(): void;
}

// ============================================================================
// 22. Renderer Interface
// ============================================================================

export interface MapRendererContext {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}

export interface RenderLayer {
  id: string;
  name: string;
  priority: number; // lower = drawn first
  render: (ctx: CanvasRenderingContext2D, viewport: Viewport, data: RegionData[]) => void;
}

export interface MapRenderer {
  // Initialization
  initialize(canvas: HTMLCanvasElement): void;
  resize(width: number, height: number): void;

  // Rendering
  render(regions: RegionData[]): void;
  renderLayer(layerId: string, viewport: Viewport, regions: RegionData[]): void;

  // Camera
  setCamera(camera: Partial<CameraState>): void;
  getCamera(): CameraState;
  panTo(x: number, y: number, animate?: boolean): void;
  zoomTo(level: ZoomLevel, x?: number, y?: number, animate?: boolean): void;

  // Interaction
  screenToWorld(px: number, py: number): Position;
  worldToScreen(x: number, y: number): Position;
  getSettlementAt(px: number, py: number, regions?: RegionData[]): Settlement | undefined;
  getKingdomAt(px: number, py: number): KingdomTerritory | undefined;

  // Layers
  addLayer(layer: RenderLayer): void;
  removeLayer(layerId: string): void;
  setLayerVisible(layerId: string, visible: boolean): void;
}