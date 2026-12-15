import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { MapFeature, Position } from '../types';
import { useGameStore } from '../store/gameStore';
import { useKingChamberStore } from '../store/kingChamberStore';
import { soundManager } from '../sound/SoundManager';
import ResourceBar from './ResourceBar';
import MapCanvas from './MapCanvas';
import AlertQueue from './AlertQueue';
import DiplomacyPanel from './DiplomacyPanel';
import ArmyPanel from './ArmyPanel';
import BuildingsPanel from './BuildingsPanel';
import TimeControls from './TimeControls';
import Tooltip from './Tooltip';
import AudioSettings from './AudioSettings';
import TreasuryPanel from './TreasuryPanel';
import BudgetPanel from './BudgetPanel';
import TelemetryPanel from './TelemetryPanel';
import KingdomStatusPanel from './KingdomStatusPanel';
import ConvoyPanel from './ConvoyPanel';
import EventDispatcher, { eventEngine } from '../events/EventDispatcher';
import type { EmpireEvent } from '../events/types';
import CampaignHistory from '../history/CampaignHistory';
import TitleScreen from './TitleScreen';
import KingdomSelection from './KingdomSelection';
import Onboarding from './Onboarding';
import BattleTheaterComponent from '../battle/BattleTheaterComponent';
import { generateNorthwellBattle } from '../battle/NorthwellBattle';
import { KingsChamber } from './KingsChamber';
import '../battle/battleStyles.css';

// --- Telemetry toggle ---
import { telemetryEngine } from '../api';

// ──────────────────────────────────────────────────────────────
// Left Panel — "You Are Here" Kingdom Overview
// ──────────────────────────────────────────────────────────────

function KingdomPanel() {
  const sim = useGameStore(s => s.simulation);
  const id = useGameStore(s => s.ui.selectedKingdom);
  const active = useGameStore(s => s.ui.activePanel);
  const setActive = useGameStore(s => s.setActivePanel);
  const [collapsed, setCollapsed] = useState(false);
  const k = sim.kingdoms[id];

  if (!k) return null;

  // Compute total troop count
  const troopTotal = useMemo(() => {
    return Object.values(sim.armies)
      .filter(a => a.kingdomId === id)
      .reduce((sum, a) => sum + a.composition.reduce((s, c) => s + c.count, 0), 0);
  }, [sim.armies, id]);

  // Weather display
  const weatherLabel = useMemo(() => {
    const w = sim.weather;
    const seasonNames = ['Spring', 'Summer', 'Autumn', 'Winter'];
    return `${seasonNames[sim.season]} · ${w.type.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}`;
  }, [sim.weather, sim.season]);

  const togglePanel = (panel: string) =>
    setActive(active === panel ? null : panel as typeof active);

  return (
    <aside
      className={`empire-panel flex shrink-0 flex-col overflow-hidden transition-all duration-200 ${
        collapsed ? 'w-[52px]' : 'w-[280px]'
      }`}
    >
      {/* Collapse toggle */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="flex h-10 items-center justify-between border-b border-empire-border px-3 text-left"
      >
        <span className="empire-heading text-xs font-semibold tracking-wider text-empire-gold">
          {collapsed ? '☰' : '⚜ COURT'}
        </span>
        <span className="text-stone-500">{collapsed ? '›' : '‹'}</span>
      </button>

      {collapsed && (
        <nav className="flex flex-col items-center gap-1 py-3">
          {(
            [
              ['army', '⚔'],
              ['buildings', '🏰'],
              ['treasury', '💰'],
              ['budget', '📊'],
            ] as const
          ).map(([panel, icon]) => (
            <button
              key={panel}
              onClick={() => togglePanel(panel)}
              className={`flex h-9 w-9 items-center justify-center rounded text-lg transition ${
                active === panel
                  ? 'bg-empire-gold/20 text-empire-gold'
                  : 'text-stone-500 hover:text-stone-300'
              }`}
              title={panel.charAt(0).toUpperCase() + panel.slice(1)}
            >
              {icon}
            </button>
          ))}
        </nav>
      )}

      {!collapsed && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {/* Kingdom header */}
          <div className="border-b border-empire-border px-4 py-3">
            <h2
              className="empire-heading text-lg font-bold leading-tight"
              style={{ color: k.def.colorLight }}
            >
              {k.def.name}
            </h2>
            <p className="mt-0.5 text-xs text-stone-400">
              {k.def.rulerName} · {k.def.government}
            </p>
            <p className="mt-0.5 text-[11px] text-stone-500">
              Court at {k.def.capital}
            </p>
          </div>

          {/* Vitals grid */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 px-4 py-3">
            {(
              [
                ['Population', k.population.toLocaleString(), 'text-amber-100'],
                ['Treasury', `${Math.round(k.treasury).toLocaleString()} ◈`, 'text-empire-gold'],
                ['Troops', troopTotal.toLocaleString(), 'text-blue-300'],
                ['Loyalty', `${k.loyalty}%`, k.loyalty > 60 ? 'text-emerald-300' : 'text-red-300'],
                ['Stability', `${k.stability}%`, k.stability > 50 ? 'text-emerald-300' : 'text-amber-300'],
                ['Weather', weatherLabel, 'text-stone-300'],
              ] as const
            ).map(([label, value, color]) => (
              <div key={label} className="text-xs">
                <span className="text-stone-500">{label}</span>
                <b className={`ml-1 ${color} tabular-nums`}>{value}</b>
              </div>
            ))}
          </div>

          {/* Resource summary */}
          <div className="border-t border-empire-border px-4 py-3">
            <h3 className="empire-heading mb-2 text-[10px] font-semibold tracking-widest text-empire-gold/70">
              RESERVES
            </h3>
            <div className="space-y-1.5">
              {(
                [
                  ['Grain', k.resources.grain || 0, 'text-amber-200'],
                  ['Bread', k.resources.bread || 0, 'text-amber-100'],
                  ['Fish', (k.resources.fish || 0) + (k.resources.preserved_fish || 0), 'text-blue-200'],
                  ['Water', k.resources.fresh_water || 0, 'text-cyan-300'],
                  ['Stone', k.resources.stone || 0, 'text-stone-300'],
                  ['Timber', k.resources.timber || 0, 'text-green-300'],
                ] as const
              ).map(([label, value, color]) => (
                <div key={label} className="flex items-center justify-between text-xs">
                  <span className="text-stone-500">{label}</span>
                  <span className={`${color} tabular-nums font-medium`}>
                    {Math.round(value).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Realm traits */}
          <div className="border-t border-empire-border px-4 py-3">
            <h3 className="empire-heading mb-2 text-[10px] font-semibold tracking-widest text-empire-gold/70">
              REALM TRAITS
            </h3>
            <div className="space-y-1.5">
              {k.def.traits.map(t => (
                <div key={t.id} className="text-xs">
                  <b className="text-stone-200">{t.name}</b>
                  <p className="text-[11px] leading-snug text-stone-500">{t.description}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Navigation buttons */}
          <div className="border-t border-empire-border p-3 space-y-2">
            <nav className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['army', '⚔ Armies'],
                  ['buildings', '🏰 Settlements'],
                  ['treasury', '💰 Treasury'],
                  ['budget', '📊 Budget'],
                ] as const
              ).map(([panel, label]) => (
                <button
                  key={panel}
                  onClick={() => togglePanel(panel)}
                  className={`empire-button text-left py-2 text-xs font-medium transition ${
                    active === panel
                      ? 'border-empire-gold bg-empire-gold/15 text-empire-gold shadow-[0_0_8px_rgba(201,168,76,.2)]'
                      : 'border-empire-border/50 text-stone-400 hover:border-empire-border hover:text-stone-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            {/* King's Chamber button */}
            <button
              onClick={() => useKingChamberStore.getState().setShowKingChamber(true)}
              className="empire-button w-full text-left py-2.5 text-xs font-semibold border-amber-700/50 bg-amber-900/20 text-amber-400 hover:bg-amber-900/30 hover:border-amber-600/60 transition"
            >
              👑 King's Chamber
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}

// ──────────────────────────────────────────────────────────────
// Right Sidebar — Alerts / Diplomacy / Chronicle tabs
// ──────────────────────────────────────────────────────────────

type RightTab = 'alerts' | 'diplomacy' | 'history';

function RightSidebar({
  rightTab,
  setRightTab,
  handleReplay,
  selectedKingdom,
}: {
  rightTab: RightTab;
  setRightTab: (tab: RightTab) => void;
  handleReplay: (id: string) => void;
  selectedKingdom: string | null;
}) {
  const alerts = useGameStore(s => s.simulation.alerts);
  const unread = alerts.filter(a => !a.read).length;

  const tabs: { key: RightTab; label: string; icon: string; badge?: number }[] = [
    { key: 'alerts', label: 'Alerts', icon: '🔔', badge: unread },
    { key: 'diplomacy', label: 'Diplomacy', icon: '🤝' },
    { key: 'history', label: 'Chronicle', icon: '📜' },
  ];

  return (
    <aside className="flex w-[340px] shrink-0 flex-col gap-2 p-2">
      {/* Tab bar */}
      <div className="empire-panel flex rounded-lg">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setRightTab(tab.key)}
            className={`relative flex-1 px-3 py-2.5 text-xs font-semibold transition-all ${
              rightTab === tab.key
                ? 'bg-empire-gold/10 text-empire-gold'
                : 'text-stone-500 hover:text-stone-300 hover:bg-white/[.03]'
            }`}
          >
            <span className="mr-1.5">{tab.icon}</span>
            {tab.label}
            {tab.badge !== undefined && tab.badge > 0 && (
              <span className="absolute -right-1 -top-1 rounded-full bg-empire-red px-1.5 py-0.5 text-[10px] font-bold text-white">
                {tab.badge > 9 ? '9+' : tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {rightTab === 'alerts' && <AlertQueue />}
        {rightTab === 'diplomacy' && <DiplomacyPanel />}
        {rightTab === 'history' && (
          <CampaignHistory onReplay={handleReplay} selectedKingdom={selectedKingdom ?? undefined} />
        )}
      </div>
    </aside>
  );
}

// ──────────────────────────────────────────────────────────────
// Main App
// ──────────────────────────────────────────────────────────────

export default function App() {
  const start = useGameStore(s => s.startLoop);
  const stop = useGameStore(s => s.stopLoop);
  const toggle = useGameStore(s => s.togglePause);
  const setSpeed = useGameStore(s => s.setSpeed);
  const sim = useGameStore(s => s.simulation);
  const ui = useGameStore(s => s.ui);
  const setCamera = useGameStore(s => s.setCamera);
  const gameState = useGameStore(s => s.gameState);
  const showOnboarding = useGameStore(s => s.showOnboarding);
  const showBattleTheater = useGameStore(s => s.showBattleTheater);
  const exitBattleTheater = useGameStore(s => s.exitBattleTheater);
  const [battleScene] = useState(() => generateNorthwellBattle());

  const [rightTab, setRightTab] = useState<RightTab>('alerts');
  const [hover, setHover] = useState<{ feature: MapFeature | null; position: Position }>({
    feature: null,
    position: { x: 0, y: 0 },
  });
  const [showAudio, setShowAudio] = useState(false);

  const musicStartedRef = useRef(false);

  // Start simulation loop when playing
  useEffect(() => {
    if (gameState === 'playing') start();
    return stop;
  }, [gameState, start, stop]);

  // Start music when game begins (guards against double-start)
  useEffect(() => {
    if (gameState === 'playing' && !musicStartedRef.current) {
      musicStartedRef.current = true;
      if (!soundManager.isPlaying()) {
        soundManager.startPlaylist();
      }
    }
  }, [gameState]);

  // Keyboard shortcuts
  useEffect(() => {
    if (gameState !== 'playing') return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches?.('input,select,textarea')) return;
      if (e.code === 'Space') { e.preventDefault(); toggle(); }
      if (e.key === '1') setSpeed('normal');
      if (e.key === '2') setSpeed('fast');
      if (e.key === '3') setSpeed('very_fast');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [gameState, toggle, setSpeed]);

  // Camera focus handler for events
  const handleEventLocation = useCallback((event: EmpireEvent) => {
    setCamera({
      x: event.location.x,
      y: event.location.y,
      zoom: event.tier >= 3 ? 1.5 : 0.8,
    });
  }, [setCamera]);

  // Replay handler
  const handleReplay = useCallback((eventId: string) => {
    eventEngine.replay(eventId);
  }, []);

  if (gameState === 'title') return <TitleScreen />;
  if (gameState === 'selecting') return <KingdomSelection />;

  return (
    <main className="grid h-screen grid-rows-[auto_1fr_auto] bg-empire-dark">
      {/* Top bar */}
      <ResourceBar />

      {/* Main content */}
      <div className="flex min-h-0">
        {/* Left panel */}
        <KingdomPanel />

        {/* Map area */}
        <section className="relative min-w-0 flex-1">
          <MapCanvas onHover={(feature, position) => setHover({ feature, position })} />

          {/* Overlay panels */}
          {ui.activePanel === 'army' && (
            <div className="absolute bottom-3 left-3 z-20 w-96 pointer-events-auto">
              <ArmyPanel />
            </div>
          )}
          {ui.activePanel === 'treasury' && (
            <div className="absolute bottom-3 left-3 z-20 w-[480px] pointer-events-auto">
              <TreasuryPanel />
            </div>
          )}
          {ui.activePanel === 'buildings' && (
            <div className="absolute bottom-3 left-3 z-20 w-96 pointer-events-auto">
              <BuildingsPanel />
            </div>
          )}
          {ui.activePanel === 'budget' && (
            <div className="absolute bottom-3 left-3 z-20 w-[440px] pointer-events-auto">
              <BudgetPanel />
            </div>
          )}
          {ui.activePanel === 'telemetry' && (
            <div className="absolute bottom-3 right-3 z-20 w-[520px] h-[400px] pointer-events-auto rounded-lg overflow-hidden">
              <TelemetryPanel />
            </div>
          )}
          {ui.activePanel === 'kingdom_status' && (
            <div className="absolute bottom-3 left-3 z-20 w-[420px] pointer-events-auto">
              <KingdomStatusPanel />
            </div>
          )}
          {ui.activePanel === 'convoy' && (
            <div className="absolute bottom-3 left-3 z-20 w-[480px] pointer-events-auto">
              <ConvoyPanel />
            </div>
          )}
        </section>

        {/* Right sidebar */}
        <RightSidebar
          rightTab={rightTab}
          setRightTab={setRightTab}
          handleReplay={handleReplay}
          selectedKingdom={ui.selectedKingdom}
        />
      </div>

      {/* Bottom bar */}
      <TimeControls />

      {/* Tooltip */}
      {ui.showTooltip && (
        <Tooltip feature={hover.feature} simulation={sim} position={hover.position} />
      )}

      {/* Audio Settings Button */}
      <button
        className="fixed bottom-16 right-3 z-30 empire-button text-xs px-2 py-1.5"
        onClick={() => setShowAudio(true)}
        title="Audio Settings"
      >
        🔊
      </button>

      {/* Audio Settings Modal */}
      {showAudio && <AudioSettings onClose={() => setShowAudio(false)} />}

      {/* Event Dispatcher */}
      <EventDispatcher onEventLocation={handleEventLocation} />

      {/* Onboarding overlay */}
      {showOnboarding && <Onboarding />}

      {/* Battle Theater */}
      {showBattleTheater && (
        <BattleTheaterComponent scene={battleScene} onExit={exitBattleTheater} />
      )}

      {/* King's Chamber — full-screen overlay */}
      <KingsChamber />
    </main>
  );
}