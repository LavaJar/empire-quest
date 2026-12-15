// ============================================================
// Empire Quest - Convoy Panel UI
// ============================================================
// Dark-themed panel with gold accents showing active convoys,
// route checkpoints, escort composition, ambush risk, and ETA.
// ============================================================

import { useState, useCallback } from 'react';
import {
  getActiveConvoys,
  getConvoyRoutes,
  getConvoy,
  getConvoyRoute,
  getRemainingETA,
  getConvoyProgress,
  getAmbushRiskColor,
  getConvoyStatusColor,
  formatETA,
  createRoute,
  createConvoy,
  dispatchConvoy,
  removeConvoy,
  getAmbushLog,
} from '../simulation/convoyEngine';
import type { Convoy, ConvoyRoute, AmbushEvent } from '../types/convoy';
import { useGameStore } from '../store/gameStore';

// --- Sub-components ---

/** Color-coded ambush risk indicator badge. */
function AmbushRiskBadge({ risk }: { risk: 'low' | 'medium' | 'high' }) {
  const color = getAmbushRiskColor(risk);
  const label = risk === 'low' ? '🟢 Low' : risk === 'medium' ? '🟡 Medium' : '🔴 High';
  return (
    <span
      className="text-xs px-1.5 py-0.5 rounded font-medium"
      style={{ backgroundColor: `${color}22`, color, border: `1px solid ${color}55` }}
    >
      {label}
    </span>
  );
}

/** Progress bar with status color. */
function ProgressBar({ progress, status }: { progress: number; status: Convoy['status'] }) {
  const color = getConvoyStatusColor(status);
  return (
    <div className="w-full bg-empire-darker rounded-full h-2 overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${progress}%`, backgroundColor: color }}
      />
    </div>
  );
}

/** Escort strength display with troop breakdown. */
function EscortDisplay({ escort }: { escort: Convoy['escort'] }) {
  const total = escort.infantry + escort.archers + escort.cavalry;
  const moraleBar = escort.morale;
  return (
    <div className="text-xs space-y-1">
      <div className="flex justify-between">
        <span className="text-stone-400">Strength</span>
        <b style={{ color: escort.strength >= 50 ? '#4ade80' : escort.strength >= 25 ? '#facc15' : '#f87171' }}>
          {escort.strength}
        </b>
      </div>
      <div className="flex gap-2 text-stone-300">
        <span>⚔️ {escort.infantry}</span>
        <span>🏹 {escort.archers}</span>
        <span>🐴 {escort.cavalry}</span>
        <span className="text-stone-500">({total} total)</span>
      </div>
      <div>
        <div className="flex justify-between">
          <span className="text-stone-500">Morale</span>
          <span>{Math.round(moraleBar)}%</span>
        </div>
        <div className="w-full bg-empire-darker rounded-full h-1.5 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${moraleBar}%`,
              backgroundColor: moraleBar >= 70 ? '#4ade80' : moraleBar >= 40 ? '#facc15' : '#f87171',
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** Route checkpoint visualization with ETA. */
function RouteCheckpoints({ convoy }: { convoy: Convoy }) {
  const route = getConvoyRoute(convoy);
  if (!route) return null;

  return (
    <div className="space-y-0.5">
      {route.checkpoints.map((cp, i) => {
        const isActive = i === convoy.currentCheckpointIndex;
        const isPast = i < convoy.currentCheckpointIndex;
        const statusColor = cp.status === 'ambushed'
          ? '#f87171'
          : cp.status === 'completed' || cp.status === 'arrived'
            ? '#4ade80'
            : cp.status === 'in_transit' || cp.status === 'departed'
              ? '#60a5fa'
              : '#4b5563';

        return (
          <div
            key={i}
            className={`flex items-center gap-2 text-xs py-0.5 ${isActive ? 'font-bold text-amber-300' : 'text-stone-400'}`}
          >
            {/* Node indicator */}
            <div
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ backgroundColor: statusColor, boxShadow: isActive ? `0 0 6px ${statusColor}` : 'none' }}
            />

            {/* Connector line */}
            {i < route.checkpoints.length - 1 && (
              <div className="flex-1 h-px" style={{ backgroundColor: isPast ? '#4ade80' : '#374151' }} />
            )}

            {/* Name + ETA */}
            <span className="flex-shrink-0 truncate">
              {cp.name}
              {isActive && convoy.status === 'moving' && (
                <span className="ml-1 text-stone-500 animate-pulse">●</span>
              )}
              {cp.status === 'ambushed' && <span className="ml-1 text-red-400">⚠</span>}
            </span>

            {/* ETA */}
            <span className="text-stone-500 ml-auto flex-shrink-0 tabular-nums">
              {formatETA(cp.etaMinutes)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Single convoy card. */
function ConvoyCard({ convoyId, tick }: { convoyId: string; tick: number }) {
  const convoy = getConvoy(convoyId);
  if (!convoy) return null;

  const route = getConvoyRoute(convoy);
  const progress = getConvoyProgress(convoy);
  const remainingETA = getRemainingETA(convoy);
  const isTerminal = convoy.status === 'delivered' || convoy.status === 'lost';

  return (
    <div
      className="rounded-lg border border-empire-border p-3 space-y-2"
      style={{
        background: isTerminal
          ? convoy.status === 'delivered'
            ? 'rgba(74, 222, 128, 0.05)'
            : 'rgba(239, 68, 68, 0.05)'
          : undefined,
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">{isTerminal ? (convoy.status === 'delivered' ? '📦' : '💀') : '🛒'}</span>
          <div>
            <div className="text-xs font-semibold text-amber-200">
              {route?.name ?? 'Unknown Route'}
            </div>
            <div className="text-xs text-stone-500">
              {route?.origin} → {route?.destination}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {route && <AmbushRiskBadge risk={route.ambushRisk} />}
          <span
            className="text-xs px-1.5 py-0.5 rounded font-medium tabular-nums"
            style={{
              backgroundColor: `${getConvoyStatusColor(convoy.status)}22`,
              color: getConvoyStatusColor(convoy.status),
            }}
          >
            {convoy.status}
          </span>
          {isTerminal && (
            <button
              onClick={() => removeConvoy(convoyId)}
              className="text-xs text-stone-500 hover:text-stone-300 transition-colors"
              title="Remove"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Progress */}
      <div>
        <div className="flex justify-between text-xs text-stone-500 mb-0.5">
          <span>Progress</span>
          <span>{progress}% · ETA: {formatETA(remainingETA)}</span>
        </div>
        <ProgressBar progress={progress} status={convoy.status} />
      </div>

      {/* Cargo */}
      <div className="text-xs text-stone-400">
        📦 Cargo: <b className="text-stone-200">{Math.round(convoy.cargo.amount)}</b> / {convoy.cargo.maxCapacity} {convoy.cargo.resourceId}
      </div>

      {/* Escort */}
      <EscortDisplay escort={convoy.escort} />

      {/* Route Checkpoints */}
      <div className="border-t border-empire-border pt-2">
        <div className="text-xs text-empire-gold-light mb-1">Route</div>
        <RouteCheckpoints convoy={convoy} />
      </div>
    </div>
  );
}

/** Dispatch new convoy form. */
function DispatchForm({ tick }: { tick: number }) {
  const [selectedRoute, setSelectedRoute] = useState('');
  const [resourceId, setResourceId] = useState('grain');
  const [amount, setAmount] = useState(500);
  const [maxCapacity, setMaxCapacity] = useState(1000);
  const [infantry, setInfantry] = useState(20);
  const [archers, setArchers] = useState(10);
  const [cavalry, setCavalry] = useState(5);
  const [morale, setMorale] = useState(75);
  const [dispatched, setDispatched] = useState<string | null>(null);

  const routes = getConvoyRoutes();

  const handleDispatch = useCallback(() => {
    if (!selectedRoute) return;

    const convoy = createConvoy({
      routeId: selectedRoute,
      cargo: { resourceId, amount, maxCapacity },
      escort: { infantry, archers, cavalry, morale },
    });

    if (convoy) {
      dispatchConvoy(convoy.id, tick);
      setDispatched(convoy.id);
      setTimeout(() => setDispatched(null), 2000);
    }
  }, [selectedRoute, resourceId, amount, maxCapacity, infantry, archers, cavalry, morale, tick]);

  const selectedRouteData = routes.find(r => r.id === selectedRoute);

  return (
    <div className="rounded-lg border border-empire-border p-3 space-y-3">
      <h3 className="text-xs text-empire-gold-light">Dispatch New Convoy</h3>

      {/* Route Selection */}
      <div>
        <label className="block text-xs text-stone-400 mb-1">Trade Route</label>
        <select
          value={selectedRoute}
          onChange={e => setSelectedRoute(e.target.value)}
          className="w-full bg-empire-darker border border-empire-border rounded px-2 py-1 text-xs text-stone-200"
        >
          <option value="">Select a route...</option>
          {routes.map(r => (
            <option key={r.id} value={r.id}>
              {r.name} ({r.origin} → {r.destination})
            </option>
          ))}
        </select>
        {selectedRouteData && (
          <div className="mt-1 flex gap-2 text-xs text-stone-500">
            <span>⏱ {formatETA(selectedRouteData.estimatedTimeMinutes)}</span>
            <span>📏 {Math.round(selectedRouteData.totalDistance)} units</span>
            <AmbushRiskBadge risk={selectedRouteData.ambushRisk} />
            <span>👥 {selectedRouteData.enemyPresence} enemies nearby</span>
          </div>
        )}
      </div>

      {/* Cargo */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-xs text-stone-400">Resource</label>
          <select
            value={resourceId}
            onChange={e => setResourceId(e.target.value)}
            className="w-full bg-empire-darker border border-empire-border rounded px-1 py-1 text-xs text-stone-200"
          >
            <option value="grain">🌾 Grain</option>
            <option value="gold">💰 Gold</option>
            <option value="timber">🪵 Timber</option>
            <option value="iron_bars">⚙️ Iron Bars</option>
            <option value="cloth">🧵 Cloth</option>
            <option value="weapons">⚔️ Weapons</option>
            <option value="horses">🐴 Horses</option>
            <option value="fish">🐟 Fish</option>
            <option value="medicine">💊 Medicine</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-stone-400">Amount</label>
          <input
            type="number"
            value={amount}
            onChange={e => setAmount(Math.max(0, Number(e.target.value)))}
            className="w-full bg-empire-darker border border-empire-border rounded px-1 py-1 text-xs text-stone-200"
            min="0"
          />
        </div>
        <div>
          <label className="block text-xs text-stone-400">Capacity</label>
          <input
            type="number"
            value={maxCapacity}
            onChange={e => setMaxCapacity(Math.max(0, Number(e.target.value)))}
            className="w-full bg-empire-darker border border-empire-border rounded px-1 py-1 text-xs text-stone-200"
            min="0"
          />
        </div>
      </div>

      {/* Escort Composition */}
      <div>
        <label className="block text-xs text-stone-400 mb-1">Escort Squad</label>
        <div className="grid grid-cols-4 gap-2">
          <div>
            <span className="text-xs text-stone-500">⚔️ Infantry</span>
            <input
              type="number"
              value={infantry}
              onChange={e => setInfantry(Math.max(0, Number(e.target.value)))}
              className="w-full bg-empire-darker border border-empire-border rounded px-1 py-1 text-xs text-stone-200"
              min="0"
            />
          </div>
          <div>
            <span className="text-xs text-stone-500">🏹 Archers</span>
            <input
              type="number"
              value={archers}
              onChange={e => setArchers(Math.max(0, Number(e.target.value)))}
              className="w-full bg-empire-darker border border-empire-border rounded px-1 py-1 text-xs text-stone-200"
              min="0"
            />
          </div>
          <div>
            <span className="text-xs text-stone-500">🐴 Cavalry</span>
            <input
              type="number"
              value={cavalry}
              onChange={e => setCavalry(Math.max(0, Number(e.target.value)))}
              className="w-full bg-empire-darker border border-empire-border rounded px-1 py-1 text-xs text-stone-200"
              min="0"
            />
          </div>
          <div>
            <span className="text-xs text-stone-500">💪 Morale</span>
            <input
              type="number"
              value={morale}
              onChange={e => setMorale(Math.max(0, Math.min(100, Number(e.target.value))))}
              className="w-full bg-empire-darker border border-empire-border rounded px-1 py-1 text-xs text-stone-200"
              min="0"
              max="100"
            />
          </div>
        </div>
        <div className="mt-1 text-xs text-stone-500">
          Estimated strength:{' '}
          <b style={{ color: (infantry + archers * 1.2 + cavalry * 1.5) >= 50 ? '#4ade80' : '#facc15' }}>
            {Math.round(infantry * 1.0 + archers * 1.2 + cavalry * 1.5)}
          </b>
        </div>
      </div>

      {/* Dispatch Button */}
      <button
        className="empire-button w-full text-xs"
        onClick={handleDispatch}
        disabled={!selectedRoute || amount <= 0}
      >
        {dispatched ? '✓ Dispatched!' : '🛒 Dispatch Convoy'}
      </button>
    </div>
  );
}

/** Ambush event log. */
function AmbushLogPanel() {
  const [expanded, setExpanded] = useState(false);
  const log = getAmbushLog();

  if (log.length === 0) return null;

  return (
    <div className="rounded-lg border border-empire-border overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left px-3 py-2 text-xs text-empire-gold-light hover:bg-empire-darker transition-colors flex justify-between items-center"
      >
        <span>⚠ Ambush Log ({log.length})</span>
        <span className="text-stone-500">{expanded ? '▲' : '▼'}</span>
      </button>
      {expanded && (
        <div className="max-h-40 overflow-y-auto px-3 pb-2 space-y-1">
          {[...log].reverse().map((event: AmbushEvent, i: number) => (
            <div key={i} className="text-xs text-stone-400 border-b border-empire-border/50 pb-1 last:border-0">
              <span className="text-stone-500">Tick {event.tick}</span>{' '}
              <span className="font-medium text-stone-300">{event.checkpointName}</span>{' '}
              <span style={{
                color: event.outcome === 'victory' ? '#4ade80' : event.outcome === 'retreat' ? '#facc15' : '#f87171',
              }}>
                [{event.outcome}]
              </span>
              {' '}— Lost {event.cargoLost} cargo, {event.escortLosses.infantry + event.escortLosses.archers + event.escortLosses.cavalry} troops
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Main Panel ---

export default function ConvoyPanel() {
  const tick = useGameStore(s => s.simulation.tick);
  const activeConvoys = getActiveConvoys();
  const routes = getConvoyRoutes();

  return (
    <section className="empire-panel max-h-full overflow-y-auto p-3 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="empire-heading text-sm text-empire-gold">🛒 Convoy System</h2>
        <div className="flex gap-2 text-xs text-stone-500">
          <span>Routes: {routes.length}</span>
          <span>Active: {activeConvoys.length}</span>
        </div>
      </div>

      <p className="text-xs text-stone-400">
        Transport resources between settlements via trade routes. Assign escorts to protect against ambushes.
        Routes are shown as dotted lines on the map.
      </p>

      {/* Ambush Log */}
      <AmbushLogPanel />

      {/* Active Convoys */}
      <div>
        <h3 className="text-xs text-empire-gold-light mb-2">Active Convoys</h3>
        {activeConvoys.length === 0 ? (
          <p className="text-xs text-stone-500 italic">No active convoys. Dispatch one below.</p>
        ) : (
          <div className="space-y-3">
            {activeConvoys.map(c => (
              <ConvoyCard key={c.id} convoyId={c.id} tick={tick} />
            ))}
          </div>
        )}
      </div>

      {/* Dispatch Form */}
      <DispatchForm tick={tick} />

      {/* Route Overview */}
      {routes.length > 0 && (
        <div>
          <h3 className="text-xs text-empire-gold-light mb-2">Trade Routes</h3>
          <div className="space-y-1">
            {routes.map(route => (
              <div key={route.id} className="flex items-center justify-between text-xs text-stone-400 rounded px-2 py-1 hover:bg-empire-darker transition-colors">
                <div className="flex items-center gap-2">
                  <span>🛤️</span>
                  <span>{route.name}</span>
                  <span className="text-stone-600">
                    {route.origin} → {route.destination}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-stone-500 tabular-nums">{formatETA(route.estimatedTimeMinutes)}</span>
                  <AmbushRiskBadge risk={route.ambushRisk} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}