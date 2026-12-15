// ============================================================
// Empire Quest — Tier 2 Animated Report Cards
// ============================================================
// Medium-detail animated cards for important events.
// Slides in as a modal overlay with layered visuals, particles,
// and clear strategic consequences.
// ============================================================

import { useEffect, useState, useRef, useCallback } from 'react';
import type { EmpireEvent, ResourceChange, CasualtyReport, StructuralDamage } from '../../events/types';

interface Tier2ReportProps {
  event: EmpireEvent;
  onDismiss: () => void;
  onSkip: () => void;
}

const CATEGORY_ICONS: Record<string, string> = {
  raided: '⚔️',
  scout: '👁️',
  shortage: '⚠️',
  reinforcement: '🛡️',
  port_blocked: '⚓',
  storm_damage: '⛈️',
  trade: '💰',
  weather: '🌤️',
  construction: '🏗️',
  training: '📜',
  market: '📊',
  production: '⚙️',
  castle_fallen: '🏰',
  army_defeated: '💀',
  alliance_betrayed: '🗡️',
  plague: '☠️',
  bridge_destroyed: '🌉',
  rebellion: '🔥',
};

const WEATHER_ICONS: Record<string, string> = {
  clear: '☀️',
  partly_cloudy: '⛅',
  cloudy: '☁️',
  rain: '🌧️',
  storm: '⛈️',
  snow: '❄️',
  fog: '🌫️',
  heatwave: '🔥',
  drought: '🏜️',
  blizzard: '🌨️',
};

const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];

export default function Tier2Report({ event, onDismiss, onSkip }: Tier2ReportProps) {
  const [phase, setPhase] = useState<'entering' | 'showing' | 'exiting'>('entering');
  const [progress, setProgress] = useState(0);
  const [showDetails, setShowDetails] = useState(false);
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    // Phase 1: Enter animation (500ms)
    const enterTimer = setTimeout(() => setPhase('showing'), 500);

    // Phase 2: Progress bar during showing
    const duration = Math.min(event.presentationDuration, 5000);
    const startTime = Date.now();
    const tick = () => {
      const elapsed = Date.now() - startTime;
      const p = Math.min(100, (elapsed / duration) * 100);
      setProgress(p);
      if (p < 100) {
        animRef.current = requestAnimationFrame(tick);
      }
    };
    animRef.current = requestAnimationFrame(tick);

    // Phase 3: Auto-dismiss
    const dismissTimer = setTimeout(() => {
      setPhase('exiting');
      setTimeout(onDismiss, 400);
    }, duration);

    return () => {
      clearTimeout(enterTimer);
      clearTimeout(dismissTimer);
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [event.presentationDuration, onDismiss]);

  const handleSkip = useCallback(() => {
    setPhase('exiting');
    setTimeout(onSkip, 400);
  }, [onSkip]);

  const actorName = event.actorKingdomId ? (event.data?.actorName as string) : '';
  const targetName = event.targetKingdomId ? (event.data?.targetName as string) : '';

  return (
    <div
      className={`tier2-overlay fixed inset-0 z-40 flex items-center justify-center bg-black/50 transition-opacity duration-500 ${phase === 'exiting' ? 'opacity-0' : phase === 'entering' ? 'opacity-0' : 'opacity-100'}`}
      onClick={handleSkip}
    >
      <div
        className={`tier2-card relative w-[480px] max-w-[90vw] overflow-hidden rounded-lg border-2 border-empire-gold-dark bg-empire-dark shadow-2xl transition-all duration-500 ${phase === 'entering' ? 'scale-95 translate-y-4 opacity-0' : phase === 'exiting' ? 'scale-95 translate-y-4 opacity-0' : 'scale-100 translate-y-0 opacity-100'}`}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-empire-border bg-black/30 p-4">
          <span className="text-2xl">{CATEGORY_ICONS[event.category] ?? '📋'}</span>
          <div className="flex-1">
            <h2 className="empire-heading text-lg text-empire-gold">{event.title}</h2>
            <p className="text-xs text-stone-400">
              {SEASON_NAMES[event.season] ?? 'Spring'}, Day {event.day} · {String(event.hour).padStart(2, '0')}:00 · {WEATHER_ICONS[event.weather.type]} {event.weather.type.replace(/_/g, ' ')}
            </p>
          </div>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${event.severity === 'critical' ? 'bg-red-900 text-red-200' : event.severity === 'important' ? 'bg-orange-900 text-orange-200' : 'bg-blue-900 text-blue-200'}`}>
            {event.severity}
          </span>
        </div>

        {/* Visual Scene Area */}
        <div className="relative h-32 overflow-hidden bg-gradient-to-b from-black/40 to-transparent">
          {/* Faction banners */}
          {event.actorColor && event.targetColor && (
            <div className="absolute inset-0 flex items-center justify-center gap-8">
              <div className="flex flex-col items-center">
                <div className="h-12 w-3 rounded-t-sm" style={{ backgroundColor: event.actorColor }} />
                <span className="mt-1 text-xs text-stone-400">{actorName || 'Attacker'}</span>
              </div>
              <span className="text-2xl">⚔️</span>
              <div className="flex flex-col items-center">
                <div className="h-12 w-3 rounded-t-sm" style={{ backgroundColor: event.targetColor }} />
                <span className="mt-1 text-xs text-stone-400">{targetName || 'Defender'}</span>
              </div>
            </div>
          )}

          {/* Weather particles overlay */}
          {['rain', 'storm', 'snow', 'blizzard'].includes(event.weather.type) && (
            <div className="absolute inset-0 weather-particles opacity-30" />
          )}

          {/* Location marker */}
          <div className="absolute bottom-2 right-3 text-xs text-stone-400">
            📍 {event.locationName}
          </div>
        </div>

        {/* Description */}
        <div className="p-4">
          <p className="text-sm text-stone-200">{event.description}</p>

          {/* Consequences */}
          {(event.resourcesLost || event.resourcesCaptured || event.casualties) && (
            <button
              className="mt-3 w-full text-left text-sm text-empire-gold-light hover:underline"
              onClick={() => setShowDetails(!showDetails)}
            >
              {showDetails ? '▲ Hide Details' : '▼ View Consequences'}
            </button>
          )}

          {showDetails && (
            <div className="mt-2 space-y-2 rounded border border-empire-border bg-black/20 p-3 text-sm">
              {event.resourcesLost && event.resourcesLost.length > 0 && (
                <div>
                  <h4 className="text-xs text-red-400">Resources Lost</h4>
                  {event.resourcesLost.map((r: ResourceChange, i: number) => (
                    <p key={i} className="text-stone-300">
                      −{Math.round(Math.abs(r.amount))} {r.resourceId}
                    </p>
                  ))}
                </div>
              )}
              {event.resourcesCaptured && event.resourcesCaptured.length > 0 && (
                <div>
                  <h4 className="text-xs text-green-400">Resources Captured</h4>
                  {event.resourcesCaptured.map((r: ResourceChange, i: number) => (
                    <p key={i} className="text-stone-300">
                      +{Math.round(r.amount)} {r.resourceId}
                    </p>
                  ))}
                </div>
              )}
              {event.casualties && event.casualties.length > 0 && (
                <div>
                  <h4 className="text-xs text-amber-400">Casualties</h4>
                  {event.casualties.map((c: CasualtyReport, i: number) => (
                    <div key={i} className="text-stone-300">
                      <b>{c.kingdomId}:</b> {c.militaryLost} killed, {c.militaryWounded} wounded, {c.prisoners} captured
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Structural damage */}
          {event.structuralDamage && event.structuralDamage.length > 0 && (
            <div className="mt-3 space-y-1">
              <h4 className="text-xs text-empire-gold">Structural Damage</h4>
              {event.structuralDamage.map((s: StructuralDamage, i: number) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <span className="w-24 truncate text-stone-300">{s.sectionName}</span>
                  <div className="stat-meter flex-1">
                    <span
                      className={`block h-full rounded-full ${s.integrityAfter > 50 ? 'bg-green-600' : s.integrityAfter > 20 ? 'bg-yellow-600' : 'bg-red-600'}`}
                      style={{ width: `${s.integrityAfter}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-xs text-stone-400">{Math.round(s.integrityAfter)}%</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer with progress bar */}
        <div className="flex items-center justify-between border-t border-empire-border bg-black/20 px-4 py-2">
          <button className="empire-button text-xs" onClick={handleSkip}>
            Skip
          </button>
          <div className="flex-1 px-3">
            <div className="h-1 overflow-hidden rounded-full bg-black/40">
              <div
                className="h-full rounded-full bg-empire-gold/60 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
          <span className="text-xs text-stone-500">
            {Math.max(0, Math.ceil((1 - progress / 100) * event.presentationDuration / 1000))}s
          </span>
        </div>
      </div>
    </div>
  );
}