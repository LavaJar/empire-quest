// ============================================================
// Empire Quest — Tier 3 Vignette: Castle Fall
// ============================================================
// Reusable prototype for major castle-fall events. Renders a
// layered 2.5D scene with camera movement, structural damage,
// banner exchange, particle effects, and a strategic report.
// Driven entirely by EmpireEvent data — no hard-coded sequences.
// ============================================================

import { useEffect, useRef, useState, useCallback } from 'react';
import type { EmpireEvent, StructuralDamage, CasualtyReport, ResourceChange, TerritoryChange, DiplomaticConsequence } from '../../events/types';

interface Tier3VignetteProps {
  event: EmpireEvent;
  onDismiss: () => void;
  onSkip: () => void;
}

const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];
const WEATHER_ICONS: Record<string, string> = {
  clear: '☀️', partly_cloudy: '⛅', cloudy: '☁️', rain: '🌧️',
  storm: '⛈️', snow: '❄️', fog: '🌫️', heatwave: '🔥',
  drought: '🏜️', blizzard: '🌨️',
};

interface Particle {
  x: number; y: number; vx: number; vy: number;
  size: number; life: number; maxLife: number;
  color: string; type: 'dust' | 'spark' | 'smoke' | 'debris';
}

// --- Castle Drawing Helpers ---

function drawCastleSection(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  integrity: number,
  wallColor: string,
  roofColor: string,
  shakeOffset: { x: number; y: number },
): void {
  const sx = x + shakeOffset.x;
  const sy = y + shakeOffset.y;

  // Wall
  ctx.fillStyle = wallColor;
  ctx.fillRect(sx, sy, w, h);

  // Damage cracks based on integrity
  if (integrity < 80) {
    ctx.strokeStyle = '#1a1410';
    ctx.lineWidth = 2;
    const crackCount = Math.floor((1 - integrity / 100) * 8);
    for (let i = 0; i < crackCount; i++) {
      ctx.beginPath();
      const cx = sx + (w * (i + 0.5)) / crackCount;
      const cy = sy + h * 0.3;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + (Math.random() - 0.5) * 10, cy + h * 0.4);
      ctx.stroke();
    }
  }

  // Battlements
  ctx.fillStyle = wallColor;
  const battlementW = w / 5;
  for (let i = 0; i < 5; i += 2) {
    ctx.fillRect(sx + i * battlementW, sy - 8, battlementW, 8);
  }

  // Roof (if integrity > 30)
  if (integrity > 30) {
    ctx.fillStyle = roofColor;
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy);
    ctx.lineTo(sx + w / 2, sy - 20);
    ctx.lineTo(sx + w + 5, sy);
    ctx.fill();
  }

  // Rubble at base if heavily damaged
  if (integrity < 40) {
    ctx.fillStyle = '#4a4238';
    for (let i = 0; i < 5; i++) {
      const rx = sx + Math.random() * w;
      const ry = sy + h + Math.random() * 10;
      ctx.fillRect(rx, ry, 4 + Math.random() * 6, 3 + Math.random() * 4);
    }
  }
}

function drawBanner(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  color: string,
  falling: number, // 0 = upright, 1 = fallen
  poleHeight: number = 40,
): void {
  const bx = x;
  const by = y;

  // Pole
  ctx.strokeStyle = '#8B7355';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx, by - poleHeight);
  ctx.stroke();

  // Flag cloth
  const flagY = by - poleHeight + 2;
  const flagH = 15;
  const flagW = 20;
  const fallAngle = falling * Math.PI * 0.4;

  ctx.save();
  ctx.translate(bx, flagY);
  ctx.rotate(fallAngle);

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(flagW, 3);
  ctx.lineTo(flagW - 3, flagH);
  ctx.lineTo(0, flagH - 2);
  ctx.fill();

  ctx.restore();
}

function drawTerrain(
  ctx: CanvasRenderingContext2D,
  w: number, h: number,
  weather: EmpireEvent['weather'],
): void {
  // Ground gradient
  const grad = ctx.createLinearGradient(0, h * 0.5, 0, h);
  grad.addColorStop(0, '#3a4a2a');
  grad.addColorStop(0.5, '#2a3520');
  grad.addColorStop(1, '#1a2015');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h * 0.5, w, h * 0.5);

  // Weather overlay
  if (['rain', 'storm'].includes(weather.type)) {
    ctx.strokeStyle = 'rgba(145,195,220,0.3)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 30; i++) {
      const rx = Math.random() * w;
      const ry = Math.random() * h;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 3, ry + 8);
      ctx.stroke();
    }
  } else if (['snow', 'blizzard'].includes(weather.type)) {
    ctx.fillStyle = 'rgba(240,248,255,0.5)';
    for (let i = 0; i < 40; i++) {
      const sx = Math.random() * w;
      const sy = Math.random() * h;
      ctx.beginPath();
      ctx.arc(sx, sy, 1 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawArmies(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  attackerColor: string,
  defenderColor: string,
  attackerSide: 'left' | 'right' = 'right',
): void {
  const soldierW = 4;
  const soldierH = 8;
  const count = 8;

  // Attacker soldiers
  const ax = attackerSide === 'right' ? x + 120 : x - 100;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = attackerColor;
    ctx.fillRect(ax + i * 8, y - 4 + Math.random() * 4, soldierW, soldierH);
    // Tiny helmet
    ctx.fillStyle = '#888';
    ctx.fillRect(ax + i * 8, y - 8 + Math.random() * 4, soldierW, 3);
  }

  // Defender soldiers (fewer, retreating)
  const dx = attackerSide === 'right' ? x - 80 : x + 120;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = defenderColor;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(dx + i * 10, y - 2 + Math.random() * 6, soldierW, soldierH);
    ctx.globalAlpha = 1;
  }
}

export default function Tier3Vignette({ event, onDismiss, onSkip }: Tier3VignetteProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'intro' | 'siege' | 'breach' | 'banner' | 'report'>('intro');
  const [progress, setProgress] = useState(0);
  const [showReport, setShowReport] = useState(false);
  const animRef = useRef<number | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const shakeRef = useRef({ x: 0, y: 0 });
  const bannerFallRef = useRef(0);
  const newBannerRiseRef = useRef(0);

  const attackerColor = event.actorColor || '#c0392b';
  const defenderColor = event.targetColor || '#2980b9';

  // Phase timeline
  const phaseTimeline = [
    { phase: 'intro' as const, start: 0, end: 15 },
    { phase: 'siege' as const, start: 15, end: 40 },
    { phase: 'breach' as const, start: 40, end: 60 },
    { phase: 'banner' as const, start: 60, end: 80 },
    { phase: 'report' as const, start: 80, end: 100 },
  ];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const castleX = W / 2 - 40;
    const castleY = H * 0.35;
    const groundY = H * 0.55;

    // Initialize particles
    particlesRef.current = [];

    const startTime = Date.now();
    const totalDuration = event.presentationDuration || 7000;

    const render = () => {
      const elapsed = Date.now() - startTime;
      const p = Math.min(100, (elapsed / totalDuration) * 100);
      setProgress(p);

      // Determine phase
      const currentPhase = phaseTimeline.find(t => p >= t.start && p < t.end);
      if (currentPhase) setPhase(currentPhase.phase);

      // Shake intensity
      let shakeIntensity = 0;
      if (phase === 'siege') shakeIntensity = 2 + (p - 15) / 25 * 6;
      else if (phase === 'breach') shakeIntensity = 8 + Math.sin(p * 0.5) * 4;
      else if (phase === 'banner') shakeIntensity = Math.max(0, 4 - (p - 60) / 20 * 4);

      shakeRef.current = {
        x: (Math.random() - 0.5) * shakeIntensity,
        y: (Math.random() - 0.5) * shakeIntensity,
      };

      // Banner fall/rise
      if (phase === 'breach' || phase === 'banner') {
        bannerFallRef.current = Math.min(1, (p - 45) / 20);
      }
      if (phase === 'banner') {
        newBannerRiseRef.current = Math.min(1, (p - 65) / 15);
      }

      // Spawn particles during breach
      if (phase === 'breach' && Math.random() < 0.3) {
        for (let i = 0; i < 3; i++) {
          particlesRef.current.push({
            x: castleX + Math.random() * 80,
            y: castleY + Math.random() * 60,
            vx: (Math.random() - 0.5) * 3,
            vy: -Math.random() * 2,
            size: 2 + Math.random() * 4,
            life: 0,
            maxLife: 40 + Math.random() * 40,
            color: Math.random() > 0.5 ? '#8a7a60' : '#5a4a35',
            type: Math.random() > 0.3 ? 'dust' : 'debris',
          });
        }
      }

      // --- Draw ---
      ctx.clearRect(0, 0, W, H);

      // Sky
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.5);
      skyGrad.addColorStop(0, '#1a2030');
      skyGrad.addColorStop(1, '#2a3040');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H * 0.5);

      // Terrain
      drawTerrain(ctx, W, H, event.weather);

      // Armies
      drawArmies(ctx, castleX, groundY, attackerColor, defenderColor, 'right');

      // Castle sections with damage
      const sections = event.structuralDamage || [];
      const sectionWidth = 80 / Math.max(sections.length, 3);

      for (let i = 0; i < Math.max(sections.length, 3); i++) {
        const section = sections[i];
        const integrity = section?.integrityAfter ?? (phase === 'breach' ? Math.max(0, 60 - (p - 40) * 2) : 80);
        const wallColor = integrity > 50 ? '#6a5a45' : integrity > 20 ? '#5a4a35' : '#4a3a28';
        const roofColor = integrity > 30 ? '#8B4513' : '#3a2a18';

        drawCastleSection(
          ctx,
          castleX + i * sectionWidth,
          castleY,
          sectionWidth - 2,
          60,
          integrity,
          wallColor,
          roofColor,
          shakeRef.current,
        );
      }

      // Defending banner (falling)
      drawBanner(ctx, castleX + 20, castleY, defenderColor, bannerFallRef.current);

      // Attacking banner (rising)
      if (newBannerRiseRef.current > 0) {
        ctx.globalAlpha = newBannerRiseRef.current;
        drawBanner(ctx, castleX + 60, castleY, attackerColor, 1 - newBannerRiseRef.current);
        ctx.globalAlpha = 1;
      }

      // Particles
      particlesRef.current = particlesRef.current.filter(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05; // gravity
        p.life++;
        const alpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        ctx.globalAlpha = 1;
        return p.life < p.maxLife;
      });

      // Vignette overlay
      const vigGrad = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.7);
      vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
      vigGrad.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, W, H);

      // Phase label
      if (phase === 'report') {
        setShowReport(true);
      }

      if (p < 100) {
        animRef.current = requestAnimationFrame(render);
      }
    };

    animRef.current = requestAnimationFrame(render);

    // Auto-dismiss
    const timeout = setTimeout(() => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      onDismiss();
    }, totalDuration);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      clearTimeout(timeout);
    };
  }, [event, onDismiss]);

  const handleSkip = useCallback(() => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    onSkip();
  }, [onSkip]);

  // Strategic Report Panel
  if (showReport) {
    return (
      <div className="tier3-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/70">
        <div className="tier3-report w-[600px] max-w-[95vw] max-h-[85vh] overflow-y-auto rounded-lg border-2 border-empire-gold-dark bg-empire-dark shadow-2xl">
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-empire-border bg-black/40 p-4">
            <span className="text-2xl">🏰</span>
            <div className="flex-1">
              <h2 className="empire-heading text-xl text-empire-gold">{event.title}</h2>
              <p className="text-xs text-stone-400">
                {SEASON_NAMES[event.season] ?? 'Spring'}, Day {event.day}, Year {event.year} · {String(event.hour).padStart(2, '0')}:00 · {WEATHER_ICONS[event.weather.type]} {event.weather.type.replace(/_/g, ' ')}
              </p>
            </div>
            <button className="empire-button text-xs" onClick={handleSkip}>Close</button>
          </div>

          {/* Faction Summary */}
          {event.actorColor && event.targetColor && (
            <div className="flex items-center gap-4 border-b border-empire-border bg-black/20 p-4">
              <div className="flex flex-1 flex-col items-center rounded border border-empire-border p-2">
                <div className="h-8 w-2 rounded-t-sm" style={{ backgroundColor: attackerColor }} />
                <span className="mt-1 text-xs text-empire-gold">Conqueror</span>
                <span className="text-sm font-bold text-amber-100">{event.data?.attackerName as string || event.actorKingdomId || ''}</span>
              </div>
              <span className="text-2xl">⚔️→</span>
              <div className="flex flex-1 flex-col items-center rounded border border-empire-border p-2">
                <div className="h-8 w-2 rounded-t-sm" style={{ backgroundColor: defenderColor }} />
                <span className="mt-1 text-xs text-empire-gold">Defender</span>
                <span className="text-sm font-bold text-amber-100">{event.data?.defenderName as string || event.targetKingdomId || ''}</span>
              </div>
            </div>
          )}

          {/* Post-Event State */}
          {event.postEventState && (
            <div className="border-b border-empire-border p-4">
              <h3 className="empire-heading text-sm text-empire-gold">Aftermath</h3>
              <p className="mt-1 text-sm text-stone-200">{event.postEventState}</p>
            </div>
          )}

          {/* Structural Damage */}
          {event.structuralDamage && event.structuralDamage.length > 0 && (
            <div className="border-b border-empire-border p-4">
              <h3 className="empire-heading text-sm text-empire-gold">Structural Damage</h3>
              <div className="mt-2 space-y-2">
                {event.structuralDamage.map((s: StructuralDamage, i: number) => (
                  <div key={i} className="flex items-center gap-3 text-sm">
                    <span className="w-32 truncate text-stone-300">{s.sectionName}</span>
                    <div className="stat-meter flex-1">
                      <span
                        className={`block h-full rounded-full ${s.integrityAfter > 60 ? 'bg-green-600' : s.integrityAfter > 30 ? 'bg-yellow-600' : s.integrityAfter > 0 ? 'bg-red-600' : 'bg-red-900'}`}
                        style={{ width: `${Math.max(0, s.integrityAfter)}%` }}
                      />
                    </div>
                    <span className={`w-12 text-right text-xs font-bold ${s.destroyed ? 'text-red-400' : 'text-stone-400'}`}>
                      {s.destroyed ? 'DESTROYED' : `${Math.round(s.integrityAfter)}%`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Casualties */}
          {event.casualties && event.casualties.length > 0 && (
            <div className="border-b border-empire-border p-4">
              <h3 className="empire-heading text-sm text-empire-gold">Casualties</h3>
              <div className="mt-2 space-y-2">
                {event.casualties.map((c: CasualtyReport, i: number) => (
                  <div key={i} className="rounded border border-empire-border bg-black/20 p-2 text-sm">
                    <b className="text-amber-100">{c.kingdomId}</b>
                    <div className="mt-1 grid grid-cols-2 gap-1 text-xs text-stone-300">
                      <span>🗡️ Killed: {c.militaryLost}</span>
                      <span>💔 Wounded: {c.militaryWounded}</span>
                      <span>⛓️ Prisoners: {c.prisoners}</span>
                      <span>🏃 Escaped: {c.escaped}</span>
                      <span>😤 Morale: {c.moraleChange > 0 ? '+' : ''}{c.moraleChange}</span>
                      <span>👥 Civilian losses: {c.civiliansLost}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Resources */}
          {(event.resourcesCaptured || event.resourcesLost) && (
            <div className="border-b border-empire-border p-4">
              <h3 className="empire-heading text-sm text-empire-gold">Resources</h3>
              <div className="mt-2 grid grid-cols-2 gap-4 text-sm">
                {event.resourcesCaptured && event.resourcesCaptured.length > 0 && (
                  <div>
                    <h4 className="text-xs text-green-400">Captured by Conqueror</h4>
                    {event.resourcesCaptured.map((r: ResourceChange, i: number) => (
                      <p key={i} className="text-stone-300">+{Math.round(r.amount)} {r.resourceId}</p>
                    ))}
                  </div>
                )}
                {event.resourcesLost && event.resourcesLost.length > 0 && (
                  <div>
                    <h4 className="text-xs text-red-400">Destroyed / Lost</h4>
                    {event.resourcesLost.map((r: ResourceChange, i: number) => (
                      <p key={i} className="text-stone-300">−{Math.round(Math.abs(r.amount))} {r.resourceId}</p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Territory Changes */}
          {event.territoryChanges && event.territoryChanges.length > 0 && (
            <div className="border-b border-empire-border p-4">
              <h3 className="empire-heading text-sm text-empire-gold">Territory Changes</h3>
              <div className="mt-2 space-y-1 text-sm">
                {event.territoryChanges.map((tc: TerritoryChange, i: number) => (
                  <p key={i} className="text-stone-300">
                    <b>{tc.featureName}</b>: {tc.previousKingdomId || 'Unclaimed'} → <span className="text-green-300">{tc.newKingdomId}</span>
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Diplomatic Consequences */}
          {event.diplomaticConsequences && event.diplomaticConsequences.length > 0 && (
            <div className="border-b border-empire-border p-4">
              <h3 className="empire-heading text-sm text-empire-gold">Diplomatic Ripple</h3>
              <div className="mt-2 space-y-1 text-sm">
                {event.diplomaticConsequences.map((dc: DiplomaticConsequence, i: number) => (
                  <p key={i} className="text-stone-300">
                    <b>{dc.kingdomA}</b> ↔ <b>{dc.kingdomB}</b>: Trust {dc.trustChange > 0 ? '+' : ''}{dc.trustChange}, Fear {dc.fearChange > 0 ? '+' : ''}{dc.fearChange}
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Economic Impact */}
          {event.economicImpact && (
            <div className="border-b border-empire-border p-4">
              <h3 className="empire-heading text-sm text-empire-gold">Economic Impact</h3>
              <div className="mt-2 text-sm text-stone-300">
                {event.economicImpact.repairCost && <p>🔨 Repair cost: {Math.round(event.economicImpact.repairCost)} gold</p>}
                {event.economicImpact.occupationCost && <p>🏛️ Occupation cost: {Math.round(event.economicImpact.occupationCost)} gold/day</p>}
                {event.economicImpact.tradeRouteChanges && event.economicImpact.tradeRouteChanges.length > 0 && (
                  <p>🛤️ Affected routes: {event.economicImpact.tradeRouteChanges.join(', ')}</p>
                )}
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-empire-border bg-black/20 p-3">
            <button className="empire-button text-xs" onClick={handleSkip}>
              Return to Map
            </button>
            <span className="text-xs text-stone-500">
              Recorded in Campaign History
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Animation canvas
  return (
    <div className="tier3-canvas-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="relative">
        <canvas
          ref={canvasRef}
          width={600}
          height={400}
          className="rounded-lg border-2 border-empire-gold-dark shadow-2xl"
        />
        {/* Skip button */}
        <button
          className="absolute right-3 top-3 empire-button text-xs"
          onClick={handleSkip}
        >
          Skip ▸
        </button>
        {/* Event title overlay */}
        <div className="absolute bottom-3 left-3 right-3">
          <div className="rounded bg-black/70 px-3 py-2">
            <h3 className="empire-heading text-sm text-empire-gold">{event.title}</h3>
            <p className="text-xs text-stone-400">{event.locationName}</p>
          </div>
        </div>
      </div>
    </div>
  );
}