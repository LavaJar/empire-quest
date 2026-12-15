import { useEffect, useRef, useState, useCallback } from 'react';
import { WorldDataManager, RegionManager, MapRenderer } from '../world';
import type { ZoomLevel, Settlement, KingdomTerritory, RegionData } from '../types/world';
import { useGameStore } from '../store/gameStore';

/**
 * WorldMapTab — New large-world map component.
 * Replaces the old MapCanvas with the new multi-scale world system.
 *
 * Features:
 * - 4800×3200 km world with 16 kingdoms, 128+ settlements
 * - 4 zoom levels: World, Realm, Regional, Micro
 * - Region-based streaming (only loads visible regions)
 * - Settlement click-to-select
 * - Kingdom territory visualization
 * - Road network overlay
 * - Logistics path display
 */
export default function WorldMapTab() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const worldDataRef = useRef<WorldDataManager | null>(null);
  const regionManagerRef = useRef<RegionManager | null>(null);

  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>('world');
  const [selectedSettlement, setSelectedSettlement] = useState<Settlement | null>(null);
  const [hoveredSettlement, setHoveredSettlement] = useState<Settlement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadedRegions, setLoadedRegions] = useState(0);

  const selectFeature = useGameStore(s => s.selectFeature);
  const setCamera = useGameStore(s => s.setCamera);

  // Initialize world data and renderer
  useEffect(() => {
    async function init() {
      try {
        const worldData = new WorldDataManager('/data/world');
        await worldData.initialize();
        worldDataRef.current = worldData;

        const regionManager = new RegionManager(worldData);
        regionManagerRef.current = regionManager;

        if (canvasRef.current) {
          const renderer = new MapRenderer(worldData);
          renderer.initialize(canvasRef.current);
          rendererRef.current = renderer;

          // Start render loop
          const render = () => {
            if (!rendererRef.current) return;
            const regions = regionManagerRef.current?.getLoadedRegions() || [];
            rendererRef.current.render(regions);
            setLoadedRegions(regionManagerRef.current?.getCacheSize() || 0);
            requestAnimationFrame(render);
          };
          requestAnimationFrame(render);
        }

        setIsLoading(false);
      } catch (e) {
        console.error('[WorldMapTab] Failed to initialize:', e);
        setIsLoading(false);
      }
    }

    init();

    return () => {
      // Cleanup
      if (rendererRef.current) {
        // Stop render loop handled by unmount
      }
    };
  }, []);

  // Handle canvas click
  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!rendererRef.current || isDragging) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const regions = regionManagerRef.current?.getLoadedRegions() || [];
    const settlement = rendererRef.current.getSettlementAt(px, py, regions);

    if (settlement) {
      setSelectedSettlement(settlement);
      // Pan camera to settlement
      rendererRef.current.panTo(settlement.x, settlement.y, true);
    } else {
      setSelectedSettlement(null);
    }
  }, [isDragging]);

  // Handle canvas hover
  const handleCanvasHover = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!rendererRef.current || isDragging) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const regions = regionManagerRef.current?.getLoadedRegions() || [];
    const settlement = rendererRef.current.getSettlementAt(px, py, regions);

    setHoveredSettlement(settlement ?? null);
  }, [isDragging]);

  // Handle drag start
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 0) {
      setIsDragging(false);
      setDragStart({ x: e.clientX, y: e.clientY });
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  }, []);

  // Handle drag move
  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStart || !rendererRef.current) return;

    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;

    // If moved more than 5px, start dragging
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      setIsDragging(true);

      const camera = rendererRef.current.getCamera();
      const scale = 1 / camera.zoom; // Approximate scale
      rendererRef.current.panTo(
        camera.centerX - dx * scale,
        camera.centerY - dy * scale,
        false
      );
      setDragStart({ x: e.clientX, y: e.clientY });
    }
  }, [dragStart]);

  // Handle zoom
  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();

    if (!rendererRef.current) return;

    const camera = rendererRef.current.getCamera();
    const zoomFactor = Math.exp(-e.deltaY * 0.001);
    const newZoom = Math.max(0.5, Math.min(2, camera.zoom * zoomFactor));

    // Zoom towards mouse position
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const world = rendererRef.current.screenToWorld(px, py);

    rendererRef.current.setCamera({
      zoom: newZoom,
      targetCenterX: world.x,
      targetCenterY: world.y,
    });
  }, []);

  // Handle zoom level change
  const handleZoomLevelChange = useCallback((level: ZoomLevel) => {
    setZoomLevel(level);
    if (rendererRef.current) {
      rendererRef.current.zoomTo(level);
    }
  }, []);

  // Handle kingdom click
  const handleKingdomClick = useCallback((kingdomId: string) => {
    if (!worldDataRef.current || !rendererRef.current) return;

    const kingdom = worldDataRef.current.getKingdom(kingdomId);
    if (kingdom) {
      // Pan to kingdom center
      const polygon = kingdom.polygon;
      const cx = polygon.reduce((s, p) => s + p.x, 0) / polygon.length;
      const cy = polygon.reduce((s, p) => s + p.y, 0) / polygon.length;
      rendererRef.current.panTo(cx, cy, true);
      rendererRef.current.zoomTo('realm', cx, cy, true);
    }
  }, []);

  // Loading screen
  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-empire-dark">
        <div className="text-center">
          <div className="mb-4 text-4xl">🗺️</div>
          <div className="empire-heading text-lg text-empire-gold">Loading World...</div>
          <div className="mt-2 text-sm text-stone-400">Generating terrain, kingdoms, and settlements</div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Canvas */}
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        onClick={handleCanvasClick}
        onMouseMove={handleCanvasHover}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => {
          setIsDragging(false);
          setDragStart(null);
        }}
        onWheel={handleWheel}
      />

      {/* Zoom level controls */}
      <div className="absolute left-3 top-3 flex flex-col gap-1">
        {(['world', 'realm', 'regional', 'micro'] as ZoomLevel[]).map(level => (
          <button
            key={level}
            className={`empire-button px-3 py-1 text-xs uppercase ${
              zoomLevel === level ? 'bg-empire-gold/20 text-empire-gold' : ''
            }`}
            onClick={() => handleZoomLevelChange(level)}
          >
            {level}
          </button>
        ))}
      </div>

      {/* Zoom in/out buttons */}
      <div className="absolute right-3 top-3 flex flex-col gap-1">
        <button
          className="empire-button w-10 h-10 flex items-center justify-center text-lg"
          onClick={() => {
            if (rendererRef.current) {
              const camera = rendererRef.current.getCamera();
              rendererRef.current.setCamera({ zoom: Math.min(2, camera.zoom * 1.2) });
            }
          }}
        >
          +
        </button>
        <button
          className="empire-button w-10 h-10 flex items-center justify-center text-lg"
          onClick={() => {
            if (rendererRef.current) {
              const camera = rendererRef.current.getCamera();
              rendererRef.current.setCamera({ zoom: Math.max(0.5, camera.zoom / 1.2) });
            }
          }}
        >
          −
        </button>
      </div>

      {/* Settlement info panel */}
      {selectedSettlement && (
        <div className="absolute bottom-3 left-3 z-20 w-80 empire-panel rounded-lg p-4">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="empire-heading text-lg text-empire-gold">
                {selectedSettlement.name}
              </h3>
              <p className="text-xs text-stone-400">
                {selectedSettlement.type.charAt(0).toUpperCase() + selectedSettlement.type.slice(1)} · {selectedSettlement.kingdomId.replace(/_/g, ' ')}
              </p>
            </div>
            <button
              className="text-stone-500 hover:text-stone-300"
              onClick={() => setSelectedSettlement(null)}
            >
              ✕
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div>
              <span className="text-stone-500">Population:</span>
              <span className="ml-2 text-stone-300">{selectedSettlement.population.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-stone-500">Level:</span>
              <span className="ml-2 text-stone-300">{selectedSettlement.level}</span>
            </div>
            <div>
              <span className="text-stone-500">Terrain:</span>
              <span className="ml-2 text-stone-300 capitalize">{selectedSettlement.terrainType.replace('_', ' ')}</span>
            </div>
            <div>
              <span className="text-stone-500">Position:</span>
              <span className="ml-2 text-stone-300">{selectedSettlement.x}, {selectedSettlement.y}</span>
            </div>
          </div>

          {selectedSettlement.hasHarbor && (
            <div className="mt-2 text-xs text-blue-400">⚓ Harbor</div>
          )}
          {selectedSettlement.hasCastle && (
            <div className="mt-2 text-xs text-stone-400">🏰 Castle</div>
          )}
          {selectedSettlement.hasMarket && (
            <div className="mt-2 text-xs text-amber-400">🏪 Market</div>
          )}

          <div className="mt-3">
            <h4 className="empire-heading text-xs text-empire-gold mb-2">Production</h4>
            <div className="grid grid-cols-3 gap-1 text-xs">
              {Object.entries(selectedSettlement.production)
                .filter(([_, v]) => v > 0)
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-stone-500 capitalize">{k.replace('_', ' ')}</span>
                    <span className="text-stone-300">{v}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Hover tooltip */}
      {hoveredSettlement && !selectedSettlement && (
        <div className="absolute pointer-events-none z-30 bg-empire-dark/90 border border-empire-border rounded px-2 py-1 text-xs text-empire-gold">
          {hoveredSettlement.name}
        </div>
      )}

      {/* Region info */}
      <div className="absolute right-3 bottom-3 text-xs text-stone-500">
        {loadedRegions} regions loaded
      </div>
    </div>
  );
}