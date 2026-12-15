// Siege UI Panel
// React component displaying siege status, wall/gate integrity,
// active siege engines, breach points, event log, and command hotkeys.
// Styled dark-themed with gold accents to match Empire Quest's aesthetic.

import { useState, useEffect, useCallback, useRef } from 'react';
import { SiegeEvent, BreachPoint } from './CastleDestructionSystem';
import { SiegeEngineState } from './SiegeEngine';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface SiegeUIPanelProps {
  wallIntegrity: number;
  gateIntegrity: number;
  siegeEngines: SiegeEngineState[];
  breaches: BreachPoint[];
  events: SiegeEvent[];
  defenderSupplies: number;
  attackerSupplies: number;
  reinforcementsTimer: number; // seconds until reinforcements arrive
  onFireTrebuchet?: (engineId: string, targetX: number, targetY: number) => void;
  onMoveSiegeTower?: (engineId: string, wallX: number, wallZ: number) => void;
  onRamGate?: (engineId: string, gateId: string) => void;
  onRepairEngine?: (engineId: string, amount: number) => void;
  onReloadEngine?: (engineId: string, amount: number) => void;
}

// ─── Helper Functions ──────────────────────────────────────────────────────

function getHealthColor(value: number): string {
  if (value > 70) return '#4ade80';
  if (value > 40) return '#fbbf24';
  return '#ef4444';
}

function getHealthColorClass(value: number): string {
  if (value > 70) return 'text-green-400';
  if (value > 40) return 'text-yellow-400';
  return 'text-red-400';
}

function formatTime(seconds: number): string {
  if (seconds <= 0) return 'ARRIVED';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatEventTime(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;
}

function getEventIcon(type: SiegeEvent['type']): string {
  const icons: Record<SiegeEvent['type'], string> = {
    trebuchet_hit: '🎯',
    wall_damage: '💥',
    wall_breach: '⚠️',
    gate_damage: '🚪',
    gate_collapse: '💀',
    siege_engine_repair: '🔧',
    siege_engine_deployed: '⚙️',
    segment_crumble: '🧱',
  };
  return icons[type] || '📋';
}

function getEventSeverityClass(severity: SiegeEvent['severity']): string {
  switch (severity) {
    case 'critical': return 'border-l-red-500 bg-red-950/30';
    case 'warning': return 'border-l-yellow-500 bg-yellow-950/20';
    case 'info': return 'border-l-blue-400 bg-blue-950/15';
    default: return 'border-l-gray-500';
  }
}

function getEngineTypeIcon(type: SiegeEngineState['type']): string {
  switch (type) {
    case 'trebuchet': return '🏹';
    case 'siege_tower': return '🗼';
    case 'battering_ram': return '🐏';
  }
}

function getEngineStateLabel(state: SiegeEngineState['state']): string {
  switch (state) {
    case 'idle': return 'Idle';
    case 'firing': return 'Firing';
    case 'moving': return 'Moving';
    case 'repairing': return 'Repairing';
    case 'destroyed': return 'Destroyed';
    case 'deployed': return 'Deployed';
    default: return state;
  }
}

function getEngineStateColor(state: SiegeEngineState['state']): string {
  switch (state) {
    case 'idle': return 'text-gray-400';
    case 'firing': return 'text-orange-400';
    case 'moving': return 'text-blue-400';
    case 'repairing': return 'text-green-400';
    case 'destroyed': return 'text-red-500';
    case 'deployed': return 'text-yellow-400';
    default: return 'text-gray-400';
  }
}

// ─── Sub-Components ────────────────────────────────────────────────────────

function IntegrityBar({ label, value, icon }: { label: string; value: number; icon: string }) {
  const color = getHealthColor(value);
  const isCritical = value <= 30;

  return (
    <div className="siege-integrity-bar">
      <div className="siege-integrity-header">
        <span className="siege-integrity-icon">{icon}</span>
        <span className="siege-integrity-label">{label}</span>
        <span className={`siege-integrity-value ${isCritical ? 'siege-critical' : ''}`}>
          {Math.round(value)}%
        </span>
      </div>
      <div className="siege-integrity-track">
        <div
          className="siege-integrity-fill"
          style={{
            width: `${value}%`,
            backgroundColor: color,
          }}
        />
      </div>
    </div>
  );
}

function SiegeEngineCard({
  engine,
  onFire,
  onMove,
  onRam,
  onRepair,
  onReload,
}: {
  engine: SiegeEngineState;
  onFire?: (id: string) => void;
  onMove?: (id: string) => void;
  onRam?: (id: string) => void;
  onRepair?: (id: string) => void;
  onReload?: (id: string) => void;
}) {
  const isDestroyed = engine.state === 'destroyed';

  return (
    <div className={`siege-engine-card ${isDestroyed ? 'siege-engine-destroyed' : ''}`}>
      <div className="siege-engine-header">
        <span className="siege-engine-icon">{getEngineTypeIcon(engine.type)}</span>
        <div className="siege-engine-info">
          <span className="siege-engine-name">{engine.squadName}</span>
          <span className={`siege-engine-state ${getEngineStateColor(engine.state)}`}>
            {getEngineStateLabel(engine.state)}
          </span>
        </div>
      </div>

      {/* Health Bar */}
      <div className="siege-engine-bar">
        <span className="siege-engine-bar-label">HP</span>
        <div className="siege-engine-bar-track">
          <div
            className="siege-engine-bar-fill"
            style={{
              width: `${(engine.health / engine.maxHealth) * 100}%`,
              backgroundColor: getHealthColor((engine.health / engine.maxHealth) * 100),
            }}
          />
        </div>
        <span className="siege-engine-bar-value">
          {Math.round(engine.health)}/{engine.maxHealth}
        </span>
      </div>

      {/* Ammo (trebuchets only) */}
      {engine.type === 'trebuchet' && (
        <div className="siege-engine-bar">
          <span className="siege-engine-bar-label">Ammo</span>
          <div className="siege-engine-bar-track">
            <div
              className="siege-engine-bar-fill"
              style={{
                width: `${(engine.ammo / engine.maxAmmo) * 100}%`,
                backgroundColor: engine.ammo > 0 ? '#fbbf24' : '#ef4444',
              }}
            />
          </div>
          <span className="siege-engine-bar-value">{engine.ammo}/{engine.maxAmmo}</span>
        </div>
      )}

      {/* Crew */}
      <div className="siege-engine-bar">
        <span className="siege-engine-bar-label">Crew</span>
        <div className="siege-engine-bar-track">
          <div
            className="siege-engine-bar-fill"
            style={{
              width: `${(engine.crew / engine.maxCrew) * 100}%`,
              backgroundColor: '#60a5fa',
            }}
          />
        </div>
        <span className="siege-engine-bar-value">{engine.crew}/{engine.maxCrew}</span>
      </div>

      {/* Action Buttons */}
      {!isDestroyed && (
        <div className="siege-engine-actions">
          {engine.type === 'trebuchet' && onFire && (
            <button
              className="siege-action-btn siege-action-fire"
              onClick={() => onFire(engine.id)}
              disabled={engine.ammo <= 0 || engine.state === 'firing'}
            >
              🎯 Fire
            </button>
          )}
          {engine.type === 'trebuchet' && onReload && (
            <button
              className="siege-action-btn siege-action-reload"
              onClick={() => onReload(engine.id)}
            >
              📦 Reload
            </button>
          )}
          {engine.type === 'siege_tower' && onMove && (
            <button
              className="siege-action-btn siege-action-move"
              onClick={() => onMove(engine.id)}
              disabled={engine.state === 'moving' || engine.state === 'deployed'}
            >
              🏃 Advance
            </button>
          )}
          {engine.type === 'battering_ram' && onRam && (
            <button
              className="siege-action-btn siege-action-ram"
              onClick={() => onRam(engine.id)}
              disabled={engine.state === 'firing'}
            >
              💥 Ram Gate
            </button>
          )}
          {engine.health < engine.maxHealth && onRepair && (
            <button
              className="siege-action-btn siege-action-repair"
              onClick={() => onRepair(engine.id)}
            >
              🔧 Repair
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function BreachIndicator({ breach }: { breach: BreachPoint }) {
  const ageSeconds = Math.floor((Date.now() - breach.createdAt) / 1000);

  return (
    <div className="siege-breach-indicator">
      <div className="siege-breach-header">
        <span className="siege-breach-icon">⚠️</span>
        <span className="siege-breach-label">BREACH — {breach.wallFace.toUpperCase()} WALL</span>
      </div>
      <div className="siege-breach-details">
        <span className="siege-breach-detail">
          Segments destroyed: {breach.destroyedSegmentIds.length}
        </span>
        <span className="siege-breach-detail">
          Open for: {ageSeconds}s
        </span>
      </div>
    </div>
  );
}

function EventLogEntry({ event }: { event: SiegeEvent }) {
  return (
    <div className={`siege-event-entry ${getEventSeverityClass(event.severity)}`}>
      <span className="siege-event-time">{formatEventTime(event.timestamp)}</span>
      <span className="siege-event-icon">{getEventIcon(event.type)}</span>
      <span className="siege-event-message">{event.message}</span>
    </div>
  );
}

function HotkeyRow({ key, label }: { key: string; label: string }) {
  return (
    <div className="siege-hotkey-row">
      <kbd className="siege-hotkey">{key}</kbd>
      <span className="siege-hotkey-label">{label}</span>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────

export default function SiegeUIPanel({
  wallIntegrity,
  gateIntegrity,
  siegeEngines,
  breaches,
  events,
  defenderSupplies,
  attackerSupplies,
  reinforcementsTimer,
  onFireTrebuchet,
  onMoveSiegeTower,
  onRamGate,
  onRepairEngine,
  onReloadEngine,
}: SiegeUIPanelProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'engines' | 'log'>('overview');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const eventLogRef = useRef<HTMLDivElement>(null);
  const [displayBreaches, setDisplayBreaches] = useState<BreachPoint[]>(breaches);

  // Update breach display when breaches change
  useEffect(() => {
    setDisplayBreaches(breaches);
  }, [breaches]);

  // Auto-scroll event log
  useEffect(() => {
    if (eventLogRef.current) {
      eventLogRef.current.scrollTop = eventLogRef.current.scrollHeight;
    }
  }, [events]);

  // Keyboard shortcuts toggle
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setShowHotkeys((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleFireTrebuchet = useCallback(
    (engineId: string) => {
      if (onFireTrebuchet) {
        onFireTrebuchet(engineId, 0, 40); // Default target at south wall
      }
    },
    [onFireTrebuchet]
  );

  const handleMoveTower = useCallback(
    (engineId: string) => {
      if (onMoveSiegeTower) {
        onMoveSiegeTower(engineId, 0, 40); // Default target at south wall
      }
    },
    [onMoveSiegeTower]
  );

  const handleRamGate = useCallback(
    (engineId: string) => {
      if (onRamGate) {
        onRamGate(engineId, 'gate-main'); // Default target main gate
      }
    },
    [onRamGate]
  );

  const handleRepair = useCallback(
    (engineId: string) => {
      if (onRepairEngine) {
        onRepairEngine(engineId, 15);
      }
    },
    [onRepairEngine]
  );

  const handleReload = useCallback(
    (engineId: string) => {
      if (onReloadEngine) {
        onReloadEngine(engineId, 5);
      }
    },
    [onReloadEngine]
  );

  const trebuchets = siegeEngines.filter((e) => e.type === 'trebuchet');
  const towers = siegeEngines.filter((e) => e.type === 'siege_tower');
  const rams = siegeEngines.filter((e) => e.type === 'battering_ram');

  return (
    <div className="siege-ui-panel">
      {/* ─── Header ─────────────────────────────────────────────────────── */}
      <div className="siege-ui-header">
        <h2 className="siege-ui-title">⚔️ Siege Command</h2>
        <button
          className="siege-hotkey-toggle"
          onClick={() => setShowHotkeys((prev) => !prev)}
          title="Toggle Hotkeys (H)"
        >
          ⌨️
        </button>
      </div>

      {/* ─── Tab Navigation ─────────────────────────────────────────────── */}
      <div className="siege-ui-tabs">
        <button
          className={`siege-tab ${activeTab === 'overview' ? 'siege-tab-active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          🏰 Overview
        </button>
        <button
          className={`siege-tab ${activeTab === 'engines' ? 'siege-tab-active' : ''}`}
          onClick={() => setActiveTab('engines')}
        >
          ⚙️ Engines
        </button>
        <button
          className={`siege-tab ${activeTab === 'log' ? 'siege-tab-active' : ''}`}
          onClick={() => setActiveTab('log')}
        >
          📜 Log
        </button>
      </div>

      {/* ─── Tab Content ────────────────────────────────────────────────── */}
      <div className="siege-ui-content">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="siege-overview">
            {/* Integrity Section */}
            <div className="siege-section">
              <h3 className="siege-section-title">🏰 Fortress Integrity</h3>
              <IntegrityBar label="Wall Integrity" value={wallIntegrity} icon="🧱" />
              <IntegrityBar label="Gate Integrity" value={gateIntegrity} icon="🚪" />
            </div>

            {/* Supplies Section */}
            <div className="siege-section">
              <h3 className="siege-section-title">📦 Supplies</h3>
              <div className="siege-supplies-row">
                <div className="siege-supply-item">
                  <span className="siege-supply-label siege-attacker-color">⚔️ Attacker</span>
                  <div className="siege-supply-bar">
                    <div
                      className="siege-supply-fill"
                      style={{
                        width: `${attackerSupplies}%`,
                        backgroundColor: getHealthColor(attackerSupplies),
                      }}
                    />
                  </div>
                  <span className="siege-supply-value">{Math.round(attackerSupplies)}%</span>
                </div>
                <div className="siege-supply-item">
                  <span className="siege-supply-label siege-defender-color">🛡️ Defender</span>
                  <div className="siege-supply-bar">
                    <div
                      className="siege-supply-fill"
                      style={{
                        width: `${defenderSupplies}%`,
                        backgroundColor: getHealthColor(defenderSupplies),
                      }}
                    />
                  </div>
                  <span className="siege-supply-value">{Math.round(defenderSupplies)}%</span>
                </div>
              </div>
            </div>

            {/* Reinforcements Timer */}
            <div className="siege-section">
              <h3 className="siege-section-title">🕐 Reinforcements</h3>
              <div className="siege-reinforcements-timer">
                <span className="siege-reinforcements-label">ETA</span>
                <span className={`siege-reinforcements-value ${reinforcementsTimer <= 0 ? 'siege-reinforcements-arrived' : ''}`}>
                  {formatTime(reinforcementsTimer)}
                </span>
              </div>
            </div>

            {/* Breach Points */}
            {breaches.length > 0 && (
              <div className="siege-section">
                <h3 className="siege-section-title">⚠️ Breach Points ({breaches.length})</h3>
                <div className="siege-breaches-list">
                  {displayBreaches.map((breach) => (
                    <BreachIndicator key={breach.id} breach={breach} />
                  ))}
                </div>
              </div>
            )}

            {/* Quick Engine Summary */}
            <div className="siege-section">
              <h3 className="siege-section-title">⚙️ Siege Engines Summary</h3>
              <div className="siege-engines-summary">
                {trebuchets.map((engine) => (
                  <div key={engine.id} className="siege-engine-summary-item">
                    <span className="siege-engine-summary-icon">🏹</span>
                    <span className="siege-engine-summary-name">{engine.squadName}</span>
                    <span className={`siege-engine-summary-state ${getEngineStateColor(engine.state)}`}>
                      {getEngineStateLabel(engine.state)}
                    </span>
                    <span className="siege-engine-summary-hp" style={{ color: getHealthColor((engine.health / engine.maxHealth) * 100) }}>
                      {Math.round(engine.health)}%
                    </span>
                  </div>
                ))}
                {towers.map((engine) => (
                  <div key={engine.id} className="siege-engine-summary-item">
                    <span className="siege-engine-summary-icon">🗼</span>
                    <span className="siege-engine-summary-name">{engine.squadName}</span>
                    <span className={`siege-engine-summary-state ${getEngineStateColor(engine.state)}`}>
                      {getEngineStateLabel(engine.state)}
                    </span>
                    <span className="siege-engine-summary-hp" style={{ color: getHealthColor((engine.health / engine.maxHealth) * 100) }}>
                      {Math.round(engine.health)}%
                    </span>
                  </div>
                ))}
                {rams.map((engine) => (
                  <div key={engine.id} className="siege-engine-summary-item">
                    <span className="siege-engine-summary-icon">🐏</span>
                    <span className="siege-engine-summary-name">{engine.squadName}</span>
                    <span className={`siege-engine-summary-state ${getEngineStateColor(engine.state)}`}>
                      {getEngineStateLabel(engine.state)}
                    </span>
                    <span className="siege-engine-summary-hp" style={{ color: getHealthColor((engine.health / engine.maxHealth) * 100) }}>
                      {Math.round(engine.health)}%
                    </span>
                  </div>
                ))}
                {siegeEngines.length === 0 && (
                  <div className="siege-empty-state">No siege engines deployed</div>
                )}
              </div>
            </div>

            {/* Recent Events (last 5) */}
            <div className="siege-section">
              <h3 className="siege-section-title">📜 Recent Events</h3>
              <div className="siege-recent-events">
                {events.slice(-5).reverse().map((event) => (
                  <EventLogEntry key={event.id} event={event} />
                ))}
                {events.length === 0 && (
                  <div className="siege-empty-state">No events yet</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Engines Tab */}
        {activeTab === 'engines' && (
          <div className="siege-engines-detail">
            {/* Trebuchets */}
            {trebuchets.length > 0 && (
              <div className="siege-engine-group">
                <h3 className="siege-engine-group-title">🏹 Trebuchets</h3>
                <div className="siege-engine-grid">
                  {trebuchets.map((engine) => (
                    <SiegeEngineCard
                      key={engine.id}
                      engine={engine}
                      onFire={handleFireTrebuchet}
                      onRepair={handleRepair}
                      onReload={handleReload}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Siege Towers */}
            {towers.length > 0 && (
              <div className="siege-engine-group">
                <h3 className="siege-engine-group-title">🗼 Siege Towers</h3>
                <div className="siege-engine-grid">
                  {towers.map((engine) => (
                    <SiegeEngineCard
                      key={engine.id}
                      engine={engine}
                      onMove={handleMoveTower}
                      onRepair={handleRepair}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Battering Rams */}
            {rams.length > 0 && (
              <div className="siege-engine-group">
                <h3 className="siege-engine-group-title">🐏 Battering Rams</h3>
                <div className="siege-engine-grid">
                  {rams.map((engine) => (
                    <SiegeEngineCard
                      key={engine.id}
                      engine={engine}
                      onRam={handleRamGate}
                      onRepair={handleRepair}
                    />
                  ))}
                </div>
              </div>
            )}

            {siegeEngines.length === 0 && (
              <div className="siege-empty-state">No siege engines deployed</div>
            )}
          </div>
        )}

        {/* Log Tab */}
        {activeTab === 'log' && (
          <div className="siege-event-log">
            <div className="siege-log-header">
              <h3 className="siege-section-title">📜 Siege Event Log</h3>
              <span className="siege-log-count">{events.length} events</span>
            </div>
            <div className="siege-log-entries" ref={eventLogRef}>
              {events.map((event) => (
                <EventLogEntry key={event.id} event={event} />
              ))}
              {events.length === 0 && (
                <div className="siege-empty-state">No events recorded</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ─── Command Hotkeys Panel ──────────────────────────────────────── */}
      <div className="siege-hotkeys-panel">
        <button
          className="siege-hotkeys-toggle-btn"
          onClick={() => setShowHotkeys((prev) => !prev)}
        >
          ⌨️ Commands
        </button>

        {showHotkeys && (
          <div className="siege-hotkeys-list">
            <h4 className="siege-hotkeys-title">Command Hotkeys</h4>
            <HotkeyRow key="F1" label="Select All" />
            <HotkeyRow key="F2" label="Move" />
            <HotkeyRow key="F3" label="Attack" />
            <HotkeyRow key="F4" label="Hold Position" />
            <HotkeyRow key="F5" label="Retreat" />
            <HotkeyRow key="F6" label="Siege Weapons" />
            <HotkeyRow key="F7" label="Engineers" />
            <HotkeyRow key="F8" label="Rally Point" />
            <div className="siege-hotkeys-divider" />
            <HotkeyRow key="H" label="Toggle Hotkeys" />
            <HotkeyRow key="Tab" label="Switch Panels" />
          </div>
        )}
      </div>

      {/* ─── Inline Styles ──────────────────────────────────────────────── */}
      <style>{`
        /* ── Siege UI Panel ── */
        .siege-ui-panel {
          position: absolute;
          top: 60px;
          right: 12px;
          width: 340px;
          max-height: calc(100vh - 140px);
          background: rgba(10, 10, 20, 0.92);
          backdrop-filter: blur(16px);
          border: 1px solid rgba(201, 168, 76, 0.35);
          border-radius: 10px;
          overflow: hidden;
          z-index: 1002;
          display: flex;
          flex-direction: column;
          font-family: 'Cinzel', Georgia, serif;
        }

        /* ── Header ── */
        .siege-ui-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 10px 14px;
          background: linear-gradient(180deg, rgba(60, 45, 20, 0.6) 0%, rgba(10, 10, 20, 0.9) 100%);
          border-bottom: 1px solid rgba(201, 168, 76, 0.25);
        }

        .siege-ui-title {
          margin: 0;
          font-size: 0.95rem;
          color: #ebd586;
          letter-spacing: 0.05em;
          font-weight: 600;
        }

        .siege-hotkey-toggle {
          background: none;
          border: 1px solid rgba(201, 168, 76, 0.3);
          border-radius: 4px;
          padding: 2px 8px;
          cursor: pointer;
          font-size: 0.85rem;
          color: #c9a84c;
          transition: all 0.2s;
        }

        .siege-hotkey-toggle:hover {
          background: rgba(201, 168, 76, 0.15);
          border-color: #e0bd54;
        }

        /* ── Tabs ── */
        .siege-ui-tabs {
          display: flex;
          border-bottom: 1px solid rgba(201, 168, 76, 0.2);
        }

        .siege-tab {
          flex: 1;
          padding: 8px 4px;
          background: rgba(20, 15, 10, 0.6);
          border: none;
          border-bottom: 2px solid transparent;
          color: #a89b8c;
          font-size: 0.75rem;
          font-family: 'Cinzel', Georgia, serif;
          cursor: pointer;
          transition: all 0.2s;
        }

        .siege-tab:hover {
          background: rgba(201, 168, 76, 0.1);
          color: #c9a84c;
        }

        .siege-tab-active {
          background: rgba(201, 168, 76, 0.12);
          border-bottom-color: #c9a84c;
          color: #ebd586;
        }

        /* ── Content ── */
        .siege-ui-content {
          flex: 1;
          overflow-y: auto;
          padding: 10px;
        }

        .siege-ui-content::-webkit-scrollbar {
          width: 4px;
        }

        .siege-ui-content::-webkit-scrollbar-track {
          background: rgba(0, 0, 0, 0.2);
        }

        .siege-ui-content::-webkit-scrollbar-thumb {
          background: rgba(201, 168, 76, 0.3);
          border-radius: 2px;
        }

        /* ── Sections ── */
        .siege-section {
          margin-bottom: 12px;
        }

        .siege-section-title {
          margin: 0 0 8px 0;
          font-size: 0.8rem;
          color: #c9a84c;
          letter-spacing: 0.04em;
          font-weight: 600;
          padding-bottom: 4px;
          border-bottom: 1px solid rgba(201, 168, 76, 0.15);
        }

        /* ── Integrity Bars ── */
        .siege-integrity-bar {
          margin-bottom: 8px;
        }

        .siege-integrity-header {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 3px;
        }

        .siege-integrity-icon {
          font-size: 0.85rem;
        }

        .siege-integrity-label {
          font-size: 0.7rem;
          color: #a89b8c;
          flex: 1;
        }

        .siege-integrity-value {
          font-size: 0.8rem;
          font-weight: 700;
          color: #4ade80;
        }

        .siege-critical {
          color: #ef4444 !important;
          animation: siege-pulse-critical 1s ease-in-out infinite;
        }

        @keyframes siege-pulse-critical {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.6; }
        }

        .siege-integrity-track {
          height: 6px;
          background: rgba(0, 0, 0, 0.5);
          border-radius: 3px;
          overflow: hidden;
        }

        .siege-integrity-fill {
          height: 100%;
          border-radius: 3px;
          transition: width 0.5s ease, background-color 0.3s ease;
        }

        /* ── Supplies ── */
        .siege-supplies-row {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .siege-supply-item {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .siege-supply-label {
          font-size: 0.7rem;
          min-width: 65px;
        }

        .siege-attacker-color {
          color: #fca5a5;
        }

        .siege-defender-color {
          color: #93c5fd;
        }

        .siege-supply-bar {
          flex: 1;
          height: 5px;
          background: rgba(0, 0, 0, 0.5);
          border-radius: 3px;
          overflow: hidden;
        }

        .siege-supply-fill {
          height: 100%;
          border-radius: 3px;
          transition: width 0.5s ease;
        }

        .siege-supply-value {
          font-size: 0.7rem;
          color: #eadfbf;
          min-width: 35px;
          text-align: right;
        }

        /* ── Reinforcements Timer ── */
        .siege-reinforcements-timer {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 6px 10px;
          background: rgba(20, 15, 10, 0.5);
          border-radius: 6px;
          border: 1px solid rgba(201, 168, 76, 0.15);
        }

        .siege-reinforcements-label {
          font-size: 0.7rem;
          color: #a89b8c;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }

        .siege-reinforcements-value {
          font-size: 1rem;
          font-weight: 700;
          color: #ebd586;
          font-variant-numeric: tabular-nums;
        }

        .siege-reinforcements-arrived {
          color: #4ade80;
          animation: siege-pulse-critical 0.8s ease-in-out infinite;
        }

        /* ── Breach Indicators ── */
        .siege-breaches-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .siege-breach-indicator {
          padding: 8px 10px;
          background: rgba(180, 30, 30, 0.15);
          border: 1px solid rgba(239, 68, 68, 0.3);
          border-left: 3px solid #ef4444;
          border-radius: 4px;
          animation: siege-breach-glow 2s ease-in-out infinite;
        }

        @keyframes siege-breach-glow {
          0%, 100% { box-shadow: 0 0 5px rgba(239, 68, 68, 0.2); }
          50% { box-shadow: 0 0 15px rgba(239, 68, 68, 0.4); }
        }

        .siege-breach-header {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .siege-breach-icon {
          font-size: 0.85rem;
        }

        .siege-breach-label {
          font-size: 0.7rem;
          color: #fca5a5;
          font-weight: 600;
          letter-spacing: 0.05em;
        }

        .siege-breach-details {
          display: flex;
          gap: 12px;
          margin-top: 4px;
          padding-left: 22px;
        }

        .siege-breach-detail {
          font-size: 0.65rem;
          color: #a89b8c;
        }

        /* ── Engine Summary (Overview) ── */
        .siege-engines-summary {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .siege-engine-summary-item {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 4px 6px;
          background: rgba(20, 15, 10, 0.4);
          border-radius: 4px;
          font-size: 0.7rem;
        }

        .siege-engine-summary-icon {
          font-size: 0.85rem;
        }

        .siege-engine-summary-name {
          flex: 1;
          color: #eadfbf;
        }

        .siege-engine-summary-state {
          font-size: 0.65rem;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }

        .siege-engine-summary-hp {
          font-weight: 600;
          font-size: 0.7rem;
        }

        /* ── Engine Cards (Detail) ── */
        .siege-engines-detail {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .siege-engine-group-title {
          margin: 0 0 8px 0;
          font-size: 0.8rem;
          color: #c9a84c;
          letter-spacing: 0.04em;
        }

        .siege-engine-grid {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .siege-engine-card {
          padding: 10px;
          background: rgba(20, 15, 10, 0.5);
          border: 1px solid rgba(201, 168, 76, 0.2);
          border-radius: 6px;
        }

        .siege-engine-destroyed {
          opacity: 0.5;
          border-color: rgba(239, 68, 68, 0.3);
        }

        .siege-engine-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }

        .siege-engine-icon {
          font-size: 1.2rem;
        }

        .siege-engine-info {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .siege-engine-name {
          font-size: 0.75rem;
          color: #ebd586;
          font-weight: 600;
        }

        .siege-engine-state {
          font-size: 0.6rem;
          text-transform: uppercase;
          letter-spacing: 0.06em;
        }

        .siege-engine-bar {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 4px;
        }

        .siege-engine-bar-label {
          font-size: 0.6rem;
          color: #a89b8c;
          min-width: 28px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .siege-engine-bar-track {
          flex: 1;
          height: 4px;
          background: rgba(0, 0, 0, 0.5);
          border-radius: 2px;
          overflow: hidden;
        }

        .siege-engine-bar-fill {
          height: 100%;
          border-radius: 2px;
          transition: width 0.4s ease;
        }

        .siege-engine-bar-value {
          font-size: 0.6rem;
          color: #a89b8c;
          min-width: 36px;
          text-align: right;
        }

        .siege-engine-actions {
          display: flex;
          gap: 4px;
          margin-top: 8px;
          flex-wrap: wrap;
        }

        .siege-action-btn {
          padding: 4px 8px;
          font-size: 0.65rem;
          font-family: 'Cinzel', Georgia, serif;
          background: rgba(201, 168, 76, 0.1);
          border: 1px solid rgba(201, 168, 76, 0.3);
          border-radius: 4px;
          color: #c9a84c;
          cursor: pointer;
          transition: all 0.2s;
        }

        .siege-action-btn:hover:not(:disabled) {
          background: rgba(201, 168, 76, 0.25);
          border-color: #e0bd54;
          color: #ebd586;
        }

        .siege-action-btn:disabled {
          opacity: 0.3;
          cursor: not-allowed;
        }

        .siege-action-fire {
          border-color: rgba(251, 191, 36, 0.5);
        }

        .siege-action-fire:hover:not(:disabled) {
          background: rgba(251, 191, 36, 0.2);
          border-color: #fbbf24;
        }

        /* ── Event Log ── */
        .siege-event-log {
          display: flex;
          flex-direction: column;
          height: 100%;
        }

        .siege-log-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }

        .siege-log-count {
          font-size: 0.65rem;
          color: #6b5b4f;
        }

        .siege-log-entries {
          display: flex;
          flex-direction: column;
          gap: 3px;
          max-height: 400px;
          overflow-y: auto;
        }

        .siege-log-entries::-webkit-scrollbar {
          width: 3px;
        }

        .siege-log-entries::-webkit-scrollbar-thumb {
          background: rgba(201, 168, 76, 0.2);
          border-radius: 2px;
        }

        .siege-recent-events {
          display: flex;
          flex-direction: column;
          gap: 3px;
          max-height: 160px;
          overflow-y: auto;
        }

        .siege-recent-events::-webkit-scrollbar {
          width: 3px;
        }

        .siege-recent-events::-webkit-scrollbar-thumb {
          background: rgba(201, 168, 76, 0.2);
          border-radius: 2px;
        }

        .siege-event-entry {
          display: flex;
          align-items: flex-start;
          gap: 6px;
          padding: 4px 8px;
          border-left: 2px solid rgba(100, 100, 100, 0.3);
          border-radius: 0 4px 4px 0;
          font-size: 0.65rem;
        }

        .siege-event-time {
          color: #6b5b4f;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
          font-size: 0.6rem;
        }

        .siege-event-icon {
          font-size: 0.75rem;
          flex-shrink: 0;
        }

        .siege-event-message {
          color: #a89b8c;
          line-height: 1.3;
        }

        /* ── Hotkeys ── */
        .siege-hotkeys-panel {
          position: absolute;
          bottom: 0;
          left: 0;
          right: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .siege-hotkeys-toggle-btn {
          width: 100%;
          padding: 6px;
          background: rgba(20, 15, 10, 0.8);
          border: none;
          border-top: 1px solid rgba(201, 168, 76, 0.2);
          color: #a89b8c;
          font-size: 0.7rem;
          font-family: 'Cinzel', Georgia, serif;
          cursor: pointer;
          transition: all 0.2s;
        }

        .siege-hotkeys-toggle-btn:hover {
          background: rgba(201, 168, 76, 0.1);
          color: #c9a84c;
        }

        .siege-hotkeys-list {
          width: 100%;
          padding: 10px;
          background: rgba(10, 10, 20, 0.95);
          border-top: 1px solid rgba(201, 168, 76, 0.2);
        }

        .siege-hotkeys-title {
          margin: 0 0 8px 0;
          font-size: 0.7rem;
          color: #c9a84c;
          text-align: center;
          letter-spacing: 0.06em;
        }

        .siege-hotkey-row {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 3px 0;
        }

        .siege-hotkey {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 32px;
          padding: 2px 6px;
          font-size: 0.6rem;
          font-family: monospace;
          color: #ebd586;
          background: rgba(201, 168, 76, 0.1);
          border: 1px solid rgba(201, 168, 76, 0.3);
          border-radius: 3px;
        }

        .siege-hotkey-label {
          font-size: 0.65rem;
          color: #a89b8c;
        }

        .siege-hotkeys-divider {
          height: 1px;
          background: rgba(201, 168, 76, 0.15);
          margin: 6px 0;
        }

        /* ── Empty State ── */
        .siege-empty-state {
          padding: 16px;
          text-align: center;
          color: #6b5b4f;
          font-size: 0.75rem;
          font-style: italic;
        }
      `}</style>
    </div>
  );
}