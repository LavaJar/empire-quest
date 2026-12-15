import { useEffect, useRef, useState } from 'react';
import { ThreeMapRenderer } from '../renderer/ThreeMapRenderer';
import { MapFeature, Position } from '../types';
import { useGameStore } from '../store/gameStore';
import Minimap from './Minimap';

export default function MapCanvas({ onHover }: { onHover: (feature: MapFeature | null, position: Position) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const renderer = useRef<ThreeMapRenderer | null>(null);
  const simulation = useGameStore(s => s.simulation);
  const camera = useGameStore(s => s.camera);
  const selectFeature = useGameStore(s => s.selectFeature);
  const setCamera = useGameStore(s => s.setCamera);
  const selectArmy = useGameStore(s => s.selectArmy);

  useEffect(() => {
    if (!ref.current) return;
    // Create a canvas for the Three.js renderer
    const canvas = document.createElement('canvas');
    canvas.className = 'map-canvas';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    ref.current.appendChild(canvas);

    const r = new ThreeMapRenderer(canvas, {
      onFeatureClick: (f) => {
        selectArmy(null);
        selectFeature(f?.id ?? null);
      },
      onHover,
      onCameraChange: (cam) => setCamera(cam),
    });
    renderer.current = r;

    const resize = () => r.setCamera(camera);
    window.addEventListener('resize', resize);

    return () => {
      window.removeEventListener('resize', resize);
      r.destroy();
      if (ref.current && ref.current.contains(canvas)) {
        ref.current.removeChild(canvas);
      }
    };
  }, []);

  useEffect(() => {
    renderer.current?.setSimulationState(simulation);
  }, [simulation]);

  useEffect(() => {
    renderer.current?.setCamera(camera);
  }, [camera]);

  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden">
      <Minimap />
      <div className="absolute left-3 top-3 flex gap-1">
        <button className="empire-button" onClick={() => setCamera({ zoom: camera.zoom * 1.2 })}>+</button>
        <button className="empire-button" onClick={() => setCamera({ zoom: camera.zoom / 1.2 })}>−</button>
      </div>
    </div>
  );
}