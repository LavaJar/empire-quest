// ============================================================================
// Empire Quest — Multi-Scale Map Renderer
// ============================================================================
// Renders the world map at four zoom levels: World, Realm, Regional, Micro.
// Uses Canvas 2D with region-based streaming for performance.
// ============================================================================

import type {
  ZoomLevel, CameraState, Viewport, RegionData, Settlement,
  KingdomTerritory, RenderLayer, MapRenderer as MapRendererInterface,
  MapRendererContext,
} from '../types/world';
import {
  WORLD_WIDTH_KM, WORLD_HEIGHT_KM, ZOOM_CONFIGS,
  regionKeyToString,
} from '../types/world';
import type { WorldDataManager } from './WorldDataManager';

// Terrain color palette
const TERRAIN_COLORS: Record<string, string> = {
  deep_ocean: '#1a3a5c',
  ocean: '#2e6b9e',
  coast: '#87CEEB',
  lowland: '#7cb342',
  highland: '#689f38',
  mountain: '#8d6e63',
  peak: '#9e9e9e',
  desert: '#d4a76a',
  marsh: '#8a9a5b',
  forest: '#2e7d32',
  tundra: '#b0bec5',
  grassland: '#9ccc65',
  swamp: '#558b2f',
  volcanic: '#6d4c41',
  steppe: '#c5a55a',
  fjord: '#1565c0',
  river: '#42a5f5',
  lake: '#42a5f5',
  snow_cap: '#f5f5f5',
};

// Settlement icons
const SETTLEMENT_ICONS: Record<string, string> = {
  capital: '👑',
  city: '🏰',
  town: '🏘️',
  village: '🏠',
  fort: '⚔️',
  port: '⚓',
  castle: '🏯',
  outpost: '🔺',
};

// ============================================================================
// MapRenderer
// ============================================================================

export class MapRenderer implements MapRendererInterface {
  private _canvas: HTMLCanvasElement | null = null;
  private _ctx: CanvasRenderingContext2D | null = null;
  private _width = 1920;
  private _height = 1280;

  // Camera state
  private _camera: CameraState = {
    zoomLevel: 'world',
    zoom: 1.0,
    centerX: WORLD_WIDTH_KM / 2,
    centerY: WORLD_HEIGHT_KM / 2,
    targetCenterX: WORLD_WIDTH_KM / 2,
    targetCenterY: WORLD_HEIGHT_KM / 2,
    targetZoom: 1.0,
    targetZoomLevel: 'world',
    isAnimating: false,
  };

  // World data
  private _worldData: WorldDataManager | null = null;

  // Render layers
  private _layers: RenderLayer[] = [];
  private _layerVisibility: Map<string, boolean> = new Map();

  // Animation
  private _animationFrame: number = 0;
  private _lastRenderTime = 0;

  // Minimap cache
  private _minimapCanvas: HTMLCanvasElement | null = null;

  constructor(worldData?: WorldDataManager) {
    if (worldData) {
      this._worldData = worldData;
    }
  }

  setWorldData(worldData: WorldDataManager): void {
    this._worldData = worldData;
  }

  // =========================================================================
  // Initialization
  // =========================================================================

  initialize(canvas: HTMLCanvasElement): void {
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d');
    if (!this._ctx) throw new Error('Failed to get 2D context');

    this._width = canvas.width;
    this._height = canvas.height;

    // Create minimap canvas
    this._minimapCanvas = document.createElement('canvas');
    this._minimapCanvas.width = 200;
    this._minimapCanvas.height = 133;

    // Set up default layer visibility
    for (let i = 0; i <= 10; i++) {
      this._layerVisibility.set(`layer_${i}`, true);
    }
  }

  resize(width: number, height: number): void {
    if (!this._canvas) return;
    this._canvas.width = width;
    this._canvas.height = height;
    this._width = width;
    this._height = height;
  }

  // =========================================================================
  // Rendering
  // =========================================================================

  render(regions: RegionData[]): void {
    if (!this._ctx || !this._canvas) return;

    const ctx = this._ctx;
    const viewport = this.getViewport();

    // Update camera animation
    this._updateCamera();

    // Clear canvas
    ctx.fillStyle = '#0a1628';
    ctx.fillRect(0, 0, this._width, this._height);

    // Draw ocean background
    this._drawOcean(ctx, viewport);

    // Draw terrain
    this._drawTerrain(ctx, regions, viewport);

    // Draw kingdom borders
    this._drawKingdomBorders(ctx, regions, viewport);

    // Draw rivers
    this._drawRivers(ctx, regions, viewport);

    // Draw roads
    this._drawRoads(ctx, regions, viewport);

    // Draw settlements
    this._drawSettlements(ctx, regions, viewport);

    // Draw custom layers
    for (const layer of this._layers) {
      if (this._layerVisibility.get(layer.id)) {
        layer.render(ctx, viewport, regions);
      }
    }

    // Draw UI overlay
    this._drawUIOverlay(ctx, viewport);

    // Update minimap
    this._updateMinimap(regions);
  }

  renderLayer(layerId: string, viewport: Viewport, regions: RegionData[]): void {
    if (!this._ctx) return;
    const layer = this._layers.find(l => l.id === layerId);
    if (layer && this._layerVisibility.get(layerId)) {
      layer.render(this._ctx, viewport, regions);
    }
  }

  // =========================================================================
  // Drawing Methods
  // =========================================================================

  private _drawOcean(ctx: CanvasRenderingContext2D, viewport: Viewport): void {
    const scale = this._getScale();

    // Draw ocean tiles
    ctx.fillStyle = '#1a3a5c';
    ctx.fillRect(0, 0, this._width, this._height);

    // Draw lighter ocean for shallow areas
    ctx.fillStyle = '#2e6b9e';
    const oceanPattern = ctx.createPattern(this._createOceanPattern(), 'repeat');
    if (oceanPattern) {
      ctx.fillStyle = oceanPattern;
      ctx.fillRect(0, 0, this._width, this._height);
    }
  }

  private _createOceanPattern(): HTMLCanvasElement {
    const patternCanvas = document.createElement('canvas');
    patternCanvas.width = 64;
    patternCanvas.height = 64;
    const pCtx = patternCanvas.getContext('2d')!;

    pCtx.fillStyle = '#1a3a5c';
    pCtx.fillRect(0, 0, 64, 64);

    // Wave pattern
    pCtx.strokeStyle = 'rgba(46, 107, 158, 0.3)';
    pCtx.lineWidth = 1;
    for (let y = 0; y < 64; y += 8) {
      pCtx.beginPath();
      pCtx.moveTo(0, y);
      for (let x = 0; x < 64; x += 4) {
        pCtx.lineTo(x, y + Math.sin(x * 0.2) * 2);
      }
      pCtx.stroke();
    }

    return patternCanvas;
  }

  private _drawTerrain(ctx: CanvasRenderingContext2D, regions: RegionData[], viewport: Viewport): void {
    const scale = this._getScale();

    for (const region of regions) {
      const regionScreenX = (region.x - viewport.x) * scale;
      const regionScreenY = (region.y - viewport.y) * scale;

      for (let i = 0; i < region.terrain.length; i++) {
        const tile = region.terrain[i];
        const localRow = Math.floor(i / 16);
        const localCol = i % 16;

        const tileScreenX = regionScreenX + localCol * 10 * scale;
        const tileScreenY = regionScreenY + localRow * 10 * scale;
        const tileSize = 10 * scale;

        if (tileSize < 1) continue; // Too small to render

        const color = TERRAIN_COLORS[tile.type] || '#7cb342';
        ctx.fillStyle = color;
        ctx.fillRect(tileScreenX, tileScreenY, tileSize + 0.5, tileSize + 0.5);

        // Elevation shading for higher zoom levels
        if (scale > 0.5 && tile.elevation > 500) {
          const shade = Math.min(0.3, tile.elevation / 10000);
          ctx.fillStyle = `rgba(0, 0, 0, ${shade})`;
          ctx.fillRect(tileScreenX, tileScreenY, tileSize + 0.5, tileSize + 0.5);
        }
      }
    }
  }

  private _drawKingdomBorders(ctx: CanvasRenderingContext2D, regions: RegionData[], viewport: Viewport): void {
    const scale = this._getScale();

    for (const region of regions) {
      for (const border of region.kingdomBorders) {
        if (border.segments.length < 2) continue;

        ctx.strokeStyle = border.color;
        ctx.lineWidth = Math.max(1, 2 * scale);
        ctx.globalAlpha = 0.6;

        ctx.beginPath();
        for (let i = 0; i < border.segments.length; i++) {
          const seg = border.segments[i];
          const x = (region.x + seg.x - viewport.x) * scale;
          const y = (region.y + seg.y - viewport.y) * scale;

          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.globalAlpha = 1.0;
      }
    }
  }

  private _drawRivers(ctx: CanvasRenderingContext2D, regions: RegionData[], viewport: Viewport): void {
    const scale = this._getScale();

    for (const region of regions) {
      for (const river of region.rivers) {
        if (river.waypoints.length < 2) continue;

        ctx.strokeStyle = river.color;
        ctx.lineWidth = Math.max(1, 3 * scale);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        for (let i = 0; i < river.waypoints.length; i++) {
          const wp = river.waypoints[i];
          const x = (region.x + wp.x - viewport.x) * scale;
          const y = (region.y + wp.y - viewport.y) * scale;

          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }

  private _drawRoads(ctx: CanvasRenderingContext2D, regions: RegionData[], viewport: Viewport): void {
    const scale = this._getScale();

    for (const region of regions) {
      for (const road of region.roads) {
        ctx.strokeStyle = road.color || '#8B7355';
        ctx.lineWidth = Math.max(1, road.quality * 0.3 * scale);
        ctx.setLineDash([4 * scale, 4 * scale]);

        const fromX = (region.x + road.from.x - viewport.x) * scale;
        const fromY = (region.y + road.from.y - viewport.y) * scale;
        const toX = (region.x + road.to.x - viewport.x) * scale;
        const toY = (region.y + road.to.y - viewport.y) * scale;

        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  private _drawSettlements(ctx: CanvasRenderingContext2D, regions: RegionData[], viewport: Viewport): void {
    const scale = this._getScale();
    const fontSize = Math.max(8, Math.min(16, 12 * scale));

    ctx.font = `${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const region of regions) {
      for (const settlement of region.settlements) {
        const x = (region.x + settlement.x - viewport.x) * scale;
        const y = (region.y + settlement.y - viewport.y) * scale;

        // Skip if off-screen
        if (x < -50 || x > this._width + 50 || y < -50 || y > this._height + 50) continue;

        const icon = SETTLEMENT_ICONS[settlement.type] || '📍';
        const iconSize = Math.max(10, Math.min(24, 16 * scale));

        // Draw icon
        ctx.font = `${iconSize}px sans-serif`;
        ctx.fillText(icon, x, y);

        // Draw name label
        if (scale > 0.3) {
          ctx.font = `bold ${Math.max(8, fontSize - 2)}px sans-serif`;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2;

          const name = settlement.name;
          ctx.strokeText(name, x, y + iconSize + 4);
          ctx.fillText(name, x, y + iconSize + 4);
        }
      }
    }
  }

  private _drawUIOverlay(ctx: CanvasRenderingContext2D, viewport: Viewport): void {
    // Zoom level indicator
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(10, 10, 150, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Zoom: ${this._camera.zoomLevel.toUpperCase()}`, 20, 25);

    // Coordinates
    const cx = this._camera.centerX;
    const cy = this._camera.centerY;
    ctx.fillText(`Position: ${Math.round(cx)}, ${Math.round(cy)}`, 20, 45);

    // Viewport bounds
    ctx.fillText(`Viewport: ${Math.round(viewport.x)}, ${Math.round(viewport.y)} — ${Math.round(viewport.x + viewport.width)}, ${Math.round(viewport.y + viewport.height)}`, 20, 65);

    // Scale bar
    this._drawScaleBar(ctx);
  }

  private _drawScaleBar(ctx: CanvasRenderingContext2D): void {
    const scale = this._getScale();
    const barKm = this._getScaleBarKm();
    const barPx = barKm * scale;

    const x = this._width - barPx - 20;
    const y = this._height - 30;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(x - 5, y - 20, barPx + 10, 30);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + barPx, y);
    ctx.stroke();

    // End ticks
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x, y + 5);
    ctx.moveTo(x + barPx, y - 5);
    ctx.lineTo(x + barPx, y + 5);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${barKm} km`, x + barPx / 2, y - 8);
  }

  private _getScaleBarKm(): number {
    const scale = this._getScale();
    const targetPx = 100; // Target bar width in pixels
    const km = targetPx / scale;

    // Round to nice number
    const magnitudes = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
    for (const m of magnitudes) {
      if (km <= m) return m;
    }
    return 10000;
  }

  // =========================================================================
  // Camera
  // =========================================================================

  private _updateCamera(): void {
    const lerp = 0.1; // Smooth camera movement

    this._camera.centerX += (this._camera.targetCenterX - this._camera.centerX) * lerp;
    this._camera.centerY += (this._camera.targetCenterY - this._camera.centerY) * lerp;
    this._camera.zoom += (this._camera.targetZoom - this._camera.zoom) * lerp;

    // Check if animation is complete
    const dx = Math.abs(this._camera.centerX - this._camera.targetCenterX);
    const dy = Math.abs(this._camera.centerY - this._camera.targetCenterY);
    const dz = Math.abs(this._camera.zoom - this._camera.targetZoom);

    if (dx < 0.1 && dy < 0.1 && dz < 0.01) {
      this._camera.centerX = this._camera.targetCenterX;
      this._camera.centerY = this._camera.targetCenterY;
      this._camera.zoom = this._camera.targetZoom;
      this._camera.isAnimating = false;
    }
  }

  setCamera(camera: Partial<CameraState>): void {
    Object.assign(this._camera, camera);
    this._camera.isAnimating = true;
  }

  getCamera(): CameraState {
    return { ...this._camera };
  }

  panTo(x: number, y: number, animate = true): void {
    this._camera.targetCenterX = Math.max(0, Math.min(WORLD_WIDTH_KM, x));
    this._camera.targetCenterY = Math.max(0, Math.min(WORLD_HEIGHT_KM, y));
    this._camera.isAnimating = animate;
  }

  zoomTo(level: ZoomLevel, x?: number, y?: number, animate = true): void {
    this._camera.targetZoomLevel = level;
    this._camera.zoomLevel = level;
    if (x !== undefined) this._camera.targetCenterX = x;
    if (y !== undefined) this._camera.targetCenterY = y;
    this._camera.isAnimating = animate;
  }

  // =========================================================================
  // Coordinate Conversion
  // =========================================================================

  getViewport(): Viewport {
    const config = ZOOM_CONFIGS[this._camera.zoomLevel];
    const scale = this._getScale();

    const width = this._width / scale;
    const height = this._height / scale;

    return {
      x: this._camera.centerX - width / 2,
      y: this._camera.centerY - height / 2,
      width,
      height,
      zoomLevel: this._camera.zoomLevel,
      zoom: this._camera.zoom,
    };
  }

  private _getScale(): number {
    const config = ZOOM_CONFIGS[this._camera.zoomLevel];
    return config.scale * this._camera.zoom;
  }

  screenToWorld(px: number, py: number): { x: number; y: number } {
    const viewport = this.getViewport();
    const scale = this._getScale();

    return {
      x: viewport.x + px / scale,
      y: viewport.y + py / scale,
    };
  }

  worldToScreen(x: number, y: number): { x: number; y: number } {
    const viewport = this.getViewport();
    const scale = this._getScale();

    return {
      x: (x - viewport.x) * scale,
      y: (y - viewport.y) * scale,
    };
  }

  getSettlementAt(px: number, py: number, regions: RegionData[]): Settlement | undefined {
    const world = this.screenToWorld(px, py);

    for (const region of regions) {
      for (const settlement of region.settlements) {
        const sx = region.x + settlement.x;
        const sy = region.y + settlement.y;
        const dist = Math.sqrt((sx - world.x) ** 2 + (sy - world.y) ** 2);

        if (dist < 10) { // 10km click radius
          return settlement;
        }
      }
    }
    return undefined;
  }

  getKingdomAt(px: number, py: number): KingdomTerritory | undefined {
    if (!this._worldData) return undefined;
    const world = this.screenToWorld(px, py);
    const kingdoms = this._worldData.getKingdomsAt(world.x, world.y);
    return kingdoms[0];
  }

  // =========================================================================
  // Layer Management
  // =========================================================================

  addLayer(layer: RenderLayer): void {
    this._layers.push(layer);
    this._layerVisibility.set(layer.id, true);
    // Sort by priority
    this._layers.sort((a, b) => a.priority - b.priority);
  }

  removeLayer(layerId: string): void {
    this._layers = this._layers.filter(l => l.id !== layerId);
    this._layerVisibility.delete(layerId);
  }

  setLayerVisible(layerId: string, visible: boolean): void {
    this._layerVisibility.set(layerId, visible);
  }

  // =========================================================================
  // Minimap
  // =========================================================================

  private _updateMinimap(regions: RegionData[]): void {
    if (!this._minimapCanvas) return;

    const mCtx = this._minimapCanvas.getContext('2d');
    if (!mCtx) return;

    const mw = this._minimapCanvas.width;
    const mh = this._minimapCanvas.height;
    const scale = mw / WORLD_WIDTH_KM;

    // Clear
    mCtx.fillStyle = '#1a3a5c';
    mCtx.fillRect(0, 0, mw, mh);

    // Draw terrain
    for (const region of regions) {
      for (let i = 0; i < region.terrain.length; i++) {
        const tile = region.terrain[i];
        const localRow = Math.floor(i / 16);
        const localCol = i % 16;

        const x = (region.x + localCol * 10) * scale;
        const y = (region.y + localRow * 10) * scale;
        const size = 10 * scale;

        mCtx.fillStyle = TERRAIN_COLORS[tile.type] || '#7cb342';
        mCtx.fillRect(x, y, size + 0.5, size + 0.5);
      }
    }

    // Draw viewport rectangle
    const viewport = this.getViewport();
    mCtx.strokeStyle = '#ff0000';
    mCtx.lineWidth = 2;
    mCtx.strokeRect(
      viewport.x * scale,
      viewport.y * scale,
      viewport.width * scale,
      viewport.height * scale
    );
  }

  getMinimapCanvas(): HTMLCanvasElement | null {
    return this._minimapCanvas;
  }
}

export default MapRenderer;