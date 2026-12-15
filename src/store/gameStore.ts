import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Alert, Camera, MapFeature, SimulationConfig, SimulationState, UIState, Position, ArmyComposition, BuildingType, ResourceType } from '../types';
import type { Vault, Convoy, NationalPolicies, LogisticsPolicy } from '../types/physicalEconomy';
import { createVault, createConvoy, getAccessibleWealth as physicalAccessibleWealth, getWealthReport as physicalWealthReport } from '../simulation/physicalEconomy';
import {
  createInitialState,
  simulationTick,
  createArmyFactory,
  moveArmy,
  cancelArmyOrder,
  getArmyLogisticsReport,
  startConstruction,
  assignWorkers,
  upgradeBuilding,
  proposeTrade,
  acceptTrade,
  rejectTrade,
  sendTradeDelivery,
  getTradeProposals,
  getActiveDeals,
  getPendingDeliveries,
  resolveEncounter,
  resolveSiege,
} from '../simulation/engine';
import { SPEED_MULTIPLIERS } from '../simulation/engine';
import type { ArmyLogisticsReport } from '../simulation/army';
import type { TradeProposal, TradeDelivery } from '../simulation/trade';
import type { EncounterReport } from '../simulation/encounters';

// --- API Layer Integration ---
import { telemetryEngine, balanceAnalyzer } from '../api';

export type GameSpeed = SimulationState['speed'];
export type ActivePanel = UIState['activePanel'];
export type GameState = 'title' | 'selecting' | 'playing' | 'battle';

const DEFAULT_CAMERA: Camera = { x: 1000, y: 750, zoom: 0.55 };
const DEFAULT_UI: UIState = {
  selectedKingdom: 'verdant_realm', selectedFeature: null, selectedArmy: null,
  activePanel: null, hoveredFeature: null, showMinimap: true, showTooltip: true, tooltipContent: null,
};
const PRIORITY: Record<Alert['priority'], number> = { critical: 0, important: 1, routine: 2 };

export interface GameStore {
  simulation: SimulationState;
  /** The camera target; renderers interpolate toward it for smooth movement. */
  camera: Camera;
  ui: UIState;
  /** Menu flow is intentionally not persisted: every browser launch opens at the title. */
  gameState: GameState;
  /** Whether the onboarding overlay should be shown. */
  showOnboarding: boolean;
  /** Whether the Battle Theater overlay should be shown. */
  showBattleTheater: boolean;
  isLoopRunning: boolean;

  // --- Screen Flow ---
  setGameState: (gameState: GameState) => void;
  dismissOnboarding: () => void;

  // --- Battle Theater ---
  enterBattleTheater: () => void;
  exitBattleTheater: () => void;

  // --- Game Loop ---
  startGame: (config?: Partial<SimulationConfig>, selectedKingdom?: string) => void;
  tick: () => void;
  startLoop: () => void;
  stopLoop: () => void;
  setSpeed: (speed: GameSpeed) => void;
  togglePause: () => void;

  // --- Camera ---
  setCamera: (camera: Partial<Camera>) => void;
  panCamera: (dx: number, dy: number) => void;
  zoomCamera: (zoom: number, focus?: { x: number; y: number }) => void;
  resetCamera: () => void;

  // --- Selection ---
  selectKingdom: (kingdomId: string) => void;
  selectFeature: (featureId: string | null) => void;
  selectArmy: (armyId: string | null) => void;
  setActivePanel: (panel: ActivePanel) => void;
  setHoveredFeature: (featureId: string | null, tooltipContent?: string | null) => void;
  setMinimapVisible: (visible: boolean) => void;
  setTooltipVisible: (visible: boolean) => void;

  // --- Alerts ---
  addAlert: (alert: Alert) => void;
  markAlertRead: (alertId: string) => void;
  dismissAlert: (alertId: string) => void;
  clearReadAlerts: () => void;

  // --- Save/Load ---
  saveGame: (slot?: string) => void;
  loadGame: (slot?: string) => boolean;
  resetGame: (config?: Partial<SimulationConfig>) => void;

  // --- Army Actions ---
  createArmy: (
    id: string,
    name: string,
    kingdomId: string,
    position: Position,
    composition: ArmyComposition[],
    options?: { initialFoodDays?: number; initialWaterDays?: number; horses?: number; wagons?: number; }
  ) => { success: boolean; reason?: string; warnings?: string[] };
  moveArmyTo: (
    armyId: string,
    destination: Position,
    orderType?: 'move' | 'march' | 'forced_march'
  ) => { success: boolean; reason?: string; warnings?: string[] };
  cancelArmyOrderAction: (armyId: string) => void;
  getArmyLogistics: (armyId: string) => ArmyLogisticsReport | null;

  // --- Building Actions ---
  constructBuilding: (
    kingdomId: string,
    buildingType: BuildingType,
    position: Position,
    workerCount?: number
  ) => { success: boolean; reason?: string; buildingId?: string };
  assignWorkersToBuilding: (
    buildingId: string,
    workerCount: number
  ) => { success: boolean; reason?: string };
  upgradeBuildingAction: (
    buildingId: string
  ) => { success: boolean; reason?: string };

  // --- Trade Actions ---
  proposeTradeAction: (
    proposerKingdomId: string,
    targetKingdomId: string,
    proposerGives: { resourceId: string; amount: number }[],
    targetGives: { resourceId: string; amount: number }[],
    deliverySchedule?: { frequency: 'one_time' | 'daily' | 'weekly' | 'monthly'; duration?: number; }
  ) => { success: boolean; reason?: string; proposalId?: string };
  acceptTradeAction: (proposalId: string) => { success: boolean; reason?: string; dealId?: string };
  rejectTradeAction: (proposalId: string, reason?: string) => { success: boolean };
  sendTradeDeliveryAction: (
    fromKingdomId: string,
    toKingdomId: string,
    items: { resourceId: string; amount: number }[],
    dealId?: string
  ) => { success: boolean; reason?: string; deliveryId?: string };
  getTradeProposalsAction: () => TradeProposal[];
  getActiveDealsAction: () => TradeDeal[];
  getPendingDeliveriesAction: () => TradeDelivery[];

  // --- Encounter Actions ---
  resolveEncounterAction: (
    attackerArmyId: string,
    defenderArmyId: string,
    encounterType?: 'skirmish' | 'battle' | 'siege' | 'raid' | 'ambush' | 'pursuit' | 'reinforcement' | 'withdrawal'
  ) => EncounterReport;
  resolveSiegeAction: (
    attackerArmyId: string,
    targetBuildingId: string,
    defenderKingdomId: string
  ) => EncounterReport;

  // --- Physical Treasury Actions ---
  createVaultAction: (kingdomId: string, locationId: string, type: Vault['type'], position?: Position) => Vault;
  createConvoyAction: (config: Omit<import('../simulation/physicalEconomy').ConvoyConfig, 'state'>) => { success: boolean; reason?: string; convoy?: Convoy };
  setPolicyAction: (kingdomId: string, key: keyof NationalPolicies, value: NationalPolicies[keyof NationalPolicies]) => void;
  transferWealth: (kingdomId: string, originVaultId: string, destinationVaultId: string, amount: number) => { success: boolean; reason?: string; convoy?: Convoy };
  getWealthReport: (kingdomId: string) => ReturnType<typeof physicalWealthReport>;
  getAccessibleWealth: (kingdomId: string) => number;
  inspectVault: (vaultId: string) => Vault | null;
  setLogisticsPolicy: (kingdomId: string, policy: Partial<LogisticsPolicy>) => void;

  // --- Workforce Actions ---
  assignWorkforce: (
    kingdomId: string,
    classId: string,
    count: number
  ) => { success: boolean; reason?: string };
}

let animationFrame: number | null = null;
let lastTickAt = 0;
const storageKey = (slot = 'autosave') => `empire-quest:save:${slot}`;
const clampZoom = (zoom: number) => Math.max(.2, Math.min(3, zoom));
const sortedAlerts = (alerts: Alert[]) => [...alerts].sort((a, b) => PRIORITY[a.priority] - PRIORITY[b.priority] || b.tick - a.tick).slice(0, 100);

/** Central simulation, camera and UI state. The RAF scheduler deliberately remains non-persisted. */
export const useGameStore = create<GameStore>()(persist((set, get) => ({
  simulation: createInitialState(),
  camera: { ...DEFAULT_CAMERA },
  ui: { ...DEFAULT_UI },
  gameState: 'title',
  /** Whether the Battle Theater overlay should be shown. */
  showBattleTheater: false,
  showOnboarding: false,
  isLoopRunning: false,

  // --- Screen Flow ---
  setGameState: (gameState) => {
    if (gameState !== 'playing') get().stopLoop();
    set({ gameState });
  },
  dismissOnboarding: () => {
    try { localStorage.setItem('empire-quest:onboarding-done', '1'); } catch { /* */ }
    set({ showOnboarding: false });
  },

  // --- Battle Theater ---
  enterBattleTheater: () => {
    get().stopLoop();
    set({ showBattleTheater: true, gameState: 'battle' });
  },
  exitBattleTheater: () => {
    set({ showBattleTheater: false, gameState: 'playing' });
    get().startLoop();
  },

  // --- Game Loop ---
  startGame: (config = {}, selectedKingdom) => {
    get().stopLoop();
    // All realms remain in the simulation; selection identifies the player-controlled realm.
    // Show onboarding for new games only (skip if already completed).
    let onboarding = false;
    try { onboarding = !localStorage.getItem('empire-quest:onboarding-done'); } catch { onboarding = true; }
    // Start telemetry session so the improvement loop actually captures data
    telemetryEngine.startSession();
    set({ simulation: createInitialState(config), camera: { ...DEFAULT_CAMERA }, ui: { ...DEFAULT_UI, ...(selectedKingdom ? { selectedKingdom } : {}) }, showOnboarding: onboarding });
  },

  tick: () => {
    const state = get();
    // Telemetry: capture pre-tick snapshot and start the tick timer
    if (telemetryEngine.isActive) {
      telemetryEngine.capturePreTick(state.simulation);
      telemetryEngine.beginTick();
    }
    const newSimulation = simulationTick(state.simulation);
    // Telemetry: capture post-tick snapshot + balance analysis
    if (telemetryEngine.isActive) {
      telemetryEngine.endTick();
      telemetryEngine.capturePostTick(newSimulation);
      const session = telemetryEngine.getSession();
      const latestSnapshot = session?.snapshots[session.snapshots.length - 1];
      if (latestSnapshot) {
        const issues = balanceAnalyzer.analyze(latestSnapshot);
        // Wire balance issues into game alerts so the player sees them
        if (issues.length > 0 && newSimulation.tick % 10 === 0) {
          const playerKingdom = state.ui.selectedKingdom || 'verdant_realm';
          const playerIssues = issues.filter(i => !i.kingdomId || i.kingdomId === playerKingdom).slice(0, 3);
          // Stable alert id (category + kingdom, NOT tick) so the same finding
          // updates in place instead of spamming a fresh alert every 10 ticks.
          const newAlerts: Alert[] = playerIssues.map(issue => ({
            id: `balance_${issue.category}_${issue.kingdomId ?? 'world'}`,
            kingdomId: playerKingdom,
            type: 'balance_alert',
            title: issue.recommendation || issue.description,
            description: issue.description,
            priority: issue.severity === 'critical' ? 'critical' : issue.severity === 'warning' ? 'important' : 'routine',
            tick: newSimulation.tick,
            read: false,
            category: 'economic' as const,
          }));
          if (newAlerts.length > 0) {
            const existingIds = new Set(newSimulation.alerts.map(a => a.id));
            const fresh = newAlerts.filter(a => !existingIds.has(a.id));
            newSimulation.alerts = [...newSimulation.alerts, ...fresh].slice(-100);
          }
        }
      }
    }
    set({ simulation: newSimulation });
  },
  startLoop: () => {
    if (get().isLoopRunning) return;
    lastTickAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    set({ isLoopRunning: true });
    const loop = (now: number) => {
      const state = get();
      if (!state.isLoopRunning) { animationFrame = null; return; }
      // Speed controls how many ticks per frame, not tick advancement
      const multiplier = SPEED_MULTIPLIERS[state.simulation.speed] || 1;
      const interval = Math.max(16, state.simulation.config.tickRate / multiplier);
      // Cap catch-up ticks to prevent simulation bursts after tab-switches
      // or long pauses. 8 ticks per frame is the normal cap; additionally
      // cap the total elapsed time we're willing to catch up to (30 seconds)
      // so a very long pause does not instantly advance hours of game time.
      // Telemetry: track render FPS (once per animation frame)
      if (telemetryEngine.isActive) telemetryEngine.recordFrame();
      const elapsed = now - lastTickAt;
      const maxCatchupMs = 30_000; // 30 seconds max catch-up window
      const effectiveElapsed = Math.min(elapsed, maxCatchupMs);
      let due = Math.min(8, Math.floor(effectiveElapsed / interval));
      while (due-- > 0) { get().tick(); lastTickAt += interval; }
      // Always advance lastTickAt to now so we don't keep catching up
      // on subsequent frames after a long pause.
      if (elapsed > maxCatchupMs) lastTickAt = now;
      animationFrame = requestAnimationFrame(loop);
    };
    animationFrame = requestAnimationFrame(loop);
  },
  stopLoop: () => {
    if (animationFrame !== null && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(animationFrame);
    animationFrame = null; set({ isLoopRunning: false });
  },
  setSpeed: (speed) => set(state => ({ simulation: { ...state.simulation, speed, config: { ...state.simulation.config, speed } } })),
  togglePause: () => { const speed = get().simulation.speed; get().setSpeed(speed === 'paused' ? 'normal' : 'paused'); },

  // --- Camera ---
  setCamera: (camera) => set(state => ({ camera: { ...state.camera, ...camera, zoom: clampZoom(camera.zoom ?? state.camera.zoom) } })),
  panCamera: (dx, dy) => set(state => ({ camera: { ...state.camera, x: state.camera.x + dx, y: state.camera.y + dy } })),
  zoomCamera: (zoom, focus) => set(state => {
    const nextZoom = clampZoom(zoom);
    if (!focus) return { camera: { ...state.camera, zoom: nextZoom } };
    const ratio = state.camera.zoom / nextZoom;
    return { camera: { x: focus.x + (state.camera.x - focus.x) * ratio, y: focus.y + (state.camera.y - focus.y) * ratio, zoom: nextZoom } };
  }),
  resetCamera: () => set({ camera: { ...DEFAULT_CAMERA } }),

  // --- Selection ---
  selectKingdom: (kingdomId) => set(state => ({ ui: { ...state.ui, selectedKingdom: kingdomId, activePanel: 'kingdom' } })),
  selectFeature: (featureId) => set(state => {
    const feature: MapFeature | undefined = featureId ? state.simulation.mapFeatures[featureId] : undefined;
    return { ui: { ...state.ui, selectedFeature: featureId, selectedArmy: null, selectedKingdom: feature?.kingdomId ?? state.ui.selectedKingdom, activePanel: featureId ? 'buildings' : state.ui.activePanel } };
  }),
  selectArmy: (armyId) => set(state => ({ ui: { ...state.ui, selectedArmy: armyId, selectedFeature: null, selectedKingdom: armyId ? state.simulation.armies[armyId]?.kingdomId ?? state.ui.selectedKingdom : state.ui.selectedKingdom, activePanel: armyId ? 'army' : state.ui.activePanel } })),
  setActivePanel: (activePanel) => set(state => ({ ui: { ...state.ui, activePanel } })),
  setHoveredFeature: (hoveredFeature, tooltipContent = null) => set(state => ({ ui: { ...state.ui, hoveredFeature, tooltipContent, showTooltip: Boolean(hoveredFeature) } })),
  setMinimapVisible: (showMinimap) => set(state => ({ ui: { ...state.ui, showMinimap } })),
  setTooltipVisible: (showTooltip) => set(state => ({ ui: { ...state.ui, showTooltip } })),

  // --- Alerts ---
  addAlert: (alert) => set(state => ({ simulation: { ...state.simulation, alerts: sortedAlerts([...state.simulation.alerts.filter(a => a.id !== alert.id), alert]) } })),
  markAlertRead: (alertId) => set(state => ({ simulation: { ...state.simulation, alerts: state.simulation.alerts.map(alert => alert.id === alertId ? { ...alert, read: true } : alert) } })),
  dismissAlert: (alertId) => set(state => ({ simulation: { ...state.simulation, alerts: state.simulation.alerts.filter(alert => alert.id !== alertId) } })),
  clearReadAlerts: () => set(state => ({ simulation: { ...state.simulation, alerts: state.simulation.alerts.filter(alert => !alert.read) } })),

  // --- Save/Load ---
  saveGame: (slot = 'autosave') => {
    if (typeof localStorage === 'undefined') return;
    const { simulation, camera, ui } = get();
    localStorage.setItem(storageKey(slot), JSON.stringify({ version: 1, savedAt: Date.now(), simulation, camera, ui }));
  },
  loadGame: (slot = 'autosave') => {
    if (typeof localStorage === 'undefined') return false;
    try {
      const raw = localStorage.getItem(storageKey(slot));
      if (!raw) return false;
      const saved = JSON.parse(raw) as Partial<Pick<GameStore, 'simulation' | 'camera' | 'ui'>>;
      if (!saved.simulation || !saved.camera || !saved.ui) return false;
      get().stopLoop();
      set({ simulation: saved.simulation, camera: { ...DEFAULT_CAMERA, ...saved.camera, zoom: clampZoom(saved.camera.zoom) }, ui: { ...DEFAULT_UI, ...saved.ui }, showOnboarding: false });
      return true;
    } catch { return false; }
  },
  resetGame: (config = {}) => {
    get().stopLoop();
    let onboarding = false;
    try { onboarding = !localStorage.getItem('empire-quest:onboarding-done'); } catch { onboarding = true; }
    set({ simulation: createInitialState(config), camera: { ...DEFAULT_CAMERA }, ui: { ...DEFAULT_UI }, showOnboarding: onboarding });
  },

  // --- Army Actions ---
  createArmy: (id, name, kingdomId, position, composition, options) => {
    try {
      const state = get().simulation;
      const army = createArmyFactory(state, id, name, kingdomId, position, composition, options);
      set({ simulation: state }); // trigger re-render
      return { success: true };
    } catch (e) {
      return { success: false, reason: (e as Error).message };
    }
  },
  moveArmyTo: (armyId, destination, orderType = 'move') => {
    try {
      const state = get().simulation;
      const result = moveArmy(state, armyId, destination, { orderType });
      if (!result) return { success: false, reason: 'Army not found' };
      set({ simulation: state });
      return { success: true, warnings: result.logistics.warnings };
    } catch (e) {
      return { success: false, reason: (e as Error).message };
    }
  },
  cancelArmyOrderAction: (armyId) => {
    const state = get().simulation;
    cancelArmyOrder(state, armyId);
    set({ simulation: state });
  },
  getArmyLogistics: (armyId) => {
    return getArmyLogisticsReport(get().simulation, armyId);
  },

  // --- Building Actions ---
  constructBuilding: (kingdomId, buildingType, position, workerCount) => {
    try {
      const state = get().simulation;
      const result = startConstruction(state, kingdomId, buildingType, position, workerCount);
      set({ simulation: state });
      return result;
    } catch (e) {
      return { success: false, reason: (e as Error).message };
    }
  },
  assignWorkersToBuilding: (buildingId, workerCount) => {
    try {
      const state = get().simulation;
      const result = assignWorkers(state, buildingId, workerCount);
      set({ simulation: state });
      return result;
    } catch (e) {
      return { success: false, reason: (e as Error).message };
    }
  },
  upgradeBuildingAction: (buildingId) => {
    try {
      const state = get().simulation;
      const result = upgradeBuilding(state, buildingId);
      set({ simulation: state });
      return result;
    } catch (e) {
      return { success: false, reason: (e as Error).message };
    }
  },

  // --- Trade Actions ---
  proposeTradeAction: (proposerKingdomId, targetKingdomId, proposerGives, targetGives, deliverySchedule) => {
    try {
      const state = get().simulation;
      const result = proposeTrade(state, proposerKingdomId, targetKingdomId, proposerGives, targetGives, deliverySchedule);
      set({ simulation: state });
      return result;
    } catch (e) {
      return { success: false, reason: (e as Error).message };
    }
  },
  acceptTradeAction: (proposalId) => {
    try {
      const state = get().simulation;
      const result = acceptTrade(state, proposalId);
      set({ simulation: state });
      return result;
    } catch (e) {
      return { success: false, reason: (e as Error).message };
    }
  },
  rejectTradeAction: (proposalId, reason) => {
    try {
      const state = get().simulation;
      const result = rejectTrade(state, proposalId, reason);
      set({ simulation: state });
      return result;
    } catch (e) {
      return { success: false };
    }
  },
  sendTradeDeliveryAction: (fromKingdomId, toKingdomId, items, dealId) => {
    try {
      const state = get().simulation;
      const result = sendTradeDelivery(state, fromKingdomId, toKingdomId, items, dealId);
      set({ simulation: state });
      return result;
    } catch (e) {
      return { success: false, reason: (e as Error).message };
    }
  },
  getTradeProposalsAction: () => getTradeProposals(),
  getActiveDealsAction: () => getActiveDeals(),
  getPendingDeliveriesAction: () => getPendingDeliveries(),

  // --- Encounter Actions ---
  resolveEncounterAction: (attackerArmyId, defenderArmyId, encounterType = 'battle') => {
    const state = get().simulation;
    const report = resolveEncounter(state, attackerArmyId, defenderArmyId, encounterType);
    set({ simulation: state });
    return report;
  },
  resolveSiegeAction: (attackerArmyId, targetBuildingId, defenderKingdomId) => {
    const state = get().simulation;
    const report = resolveSiege(state, attackerArmyId, targetBuildingId, defenderKingdomId);
    set({ simulation: state });
    return report;
  },

  // --- Physical Treasury Actions ---
  createVaultAction: (kingdomId, locationId, type, position) => { const state = get().simulation; const vault = createVault(kingdomId, locationId, type, position); state.vaults[vault.id] = vault; set({ simulation: state }); return vault; },
  createConvoyAction: (config) => { try { const state = get().simulation; const convoy = createConvoy({ ...config, state }); state.convoys[convoy.id] = convoy; set({ simulation: state }); return { success: true, convoy }; } catch (e) { return { success:false, reason:(e as Error).message }; } },
  setPolicyAction: (kingdomId, key, value) => set(state => ({ simulation: { ...state.simulation, nationalPolicies: { ...state.simulation.nationalPolicies, [kingdomId]: { ...state.simulation.nationalPolicies[kingdomId], [key]: value } } } })),
  transferWealth: (kingdomId, originVaultId, destinationVaultId, amount) => { try { const state=get().simulation, origin=state.vaults[originVaultId], destination=state.vaults[destinationVaultId]; if(!origin||!destination||origin.kingdomId!==kingdomId) return {success:false,reason:'Invalid vault'}; if(amount<=0||origin.wealth.gold<amount)return {success:false,reason:'Insufficient gold in origin vault'}; origin.wealth.gold-=amount; const convoy=createConvoy({kingdomId,origin:originVaultId,destination:destinationVaultId,cargo:{gold:amount},state}); state.convoys[convoy.id]=convoy; set({simulation:state}); return {success:true,convoy}; }catch(e){return {success:false,reason:(e as Error).message}} },
  getWealthReport: (kingdomId) => physicalWealthReport(get().simulation, kingdomId),
  getAccessibleWealth: (kingdomId) => physicalAccessibleWealth(get().simulation, kingdomId),
  inspectVault: (vaultId) => get().simulation.vaults[vaultId] ?? null,
  setLogisticsPolicy: (kingdomId, policy) => set(state => ({ simulation: { ...state.simulation, logisticsPolicies: { ...state.simulation.logisticsPolicies, [kingdomId]: { ...state.simulation.logisticsPolicies[kingdomId], ...policy } } } })),

  // --- Workforce Actions ---
  assignWorkforce: (kingdomId, classId, count) => {
    try {
      const state = get().simulation;
      const kingdom = state.kingdoms[kingdomId];
      if (!kingdom) return { success: false, reason: 'Kingdom not found' };

      const totalWorkforce = Object.values(kingdom.workforce).reduce((sum, c) => sum + c, 0);
      const newTotal = totalWorkforce + count;
      if (newTotal > kingdom.population * 0.4) {
        return { success: false, reason: `Cannot assign more than 40% of population to workforce` };
      }

      kingdom.workforce[classId] = (kingdom.workforce[classId] || 0) + count;
      set({ simulation: state });
      return { success: true };
    } catch (e) {
      return { success: false, reason: (e as Error).message };
    }
  },
}), {
  name: 'empire-quest-store',
  version: 2,
  migrate: (persisted: any) => {
    // Clear old saves that lack the new physical economy fields
    if (!persisted?.simulation?.vaults) return null;
    return persisted;
  },
  partialize: state => ({ simulation: state.simulation, camera: state.camera, ui: state.ui }),
}));

export default useGameStore;

// Re-export types for convenience
import type { TradeDeal } from '../types';
export type { TradeDeal, ArmyLogisticsReport, TradeProposal, TradeDelivery, EncounterReport };