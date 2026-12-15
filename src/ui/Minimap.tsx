import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore';
import { MAP_WIDTH, MAP_HEIGHT, TERRITORIES, KINGDOM_COLORS } from '../renderer/MapRenderer';
import { Position } from '../types';

export default function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simulation = useGameStore(s => s.simulation);
  const camera = useGameStore(s => s.camera);
  const setCamera = useGameStore(s => s.setCamera);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const scaleX = w / MAP_WIDTH;
    const scaleY = h / MAP_HEIGHT;
    const scale = Math.min(scaleX, scaleY);

    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#0b1110';
    ctx.fillRect(0, 0, w, h);

    // Draw simplified terrain (dark green/brown base)
    ctx.fillStyle = '#1a2a15';
    ctx.fillRect(0, 0, w, h);

    // Territories
    const territories = simulation.territories.length ? simulation.territories : TERRITORIES;
    for (const t of territories) {
      ctx.beginPath();
      t.polygon.forEach((p: Position, i: number) => {
        const sx = p.x * scale;
        const sy = p.y * scale;
        i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
      });
      ctx.closePath();
      ctx.fillStyle = t.color;
      ctx.fill();
      const kColor = KINGDOM_COLORS[t.kingdomId] ?? '#c8a44d';
      ctx.strokeStyle = kColor;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Features
    const features = Object.values(simulation.mapFeatures);
    for (const f of features) {
      const sx = f.position.x * scale;
      const sy = f.position.y * scale;
      const color = f.kingdomId ? KINGDOM_COLORS[f.kingdomId] : '#d7b254';

      if (f.type === 'city' || f.type === 'castle') {
        ctx.fillStyle = color;
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      } else if (f.type === 'village') {
        ctx.fillStyle = '#bc7541';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      } else {
        ctx.fillStyle = '#8a8a7a';
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }

    // Armies
    for (const army of Object.values(simulation.armies)) {
      const sx = army.position.x * scale;
      const sy = army.position.y * scale;
      const color = KINGDOM_COLORS[army.kingdomId] ?? '#d6b260';
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 3);
      ctx.lineTo(sx + 3, sy + 1);
      ctx.lineTo(sx - 3, sy + 1);
      ctx.closePath();
      ctx.fill();
    }

    // Camera viewport rectangle
    const vx = (camera.x - (canvas.width / 2) / camera.zoom) * scale;
    const vy = (camera.y - (canvas.height / 2) / camera.zoom) * scale;
    const vw = (canvas.width / camera.zoom) * scale;
    const vh = (canvas.height / camera.zoom) * scale;

    ctx.strokeStyle = '#C9A84C';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, vy, vw, vh);

    // Click handler for camera movement
    const handleClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const worldX = mx / scale;
      const worldY = my / scale;
      setCamera({ x: worldX, y: worldY });
    };

    canvas.addEventListener('click', handleClick);
    return () => canvas.removeEventListener('click', handleClick);
  }, [simulation, camera, setCamera]);

  return (
    <div className="absolute bottom-3 right-3 z-20 pointer-events-auto">
      <div className="mini-map rounded-sm overflow-hidden">
        <canvas
          ref={canvasRef}
          width={200}
          height={150}
          className="h-28 w-40"
        />
      </div>
    </div>
  );
}