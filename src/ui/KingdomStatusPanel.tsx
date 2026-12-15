// ============================================================
// Empire Quest - Kingdom Status Panel
// ============================================================
// Dark-themed panel showing kingdom metrics, buffs/debuffs,
// communications, and support staff allocation.
// ============================================================

import { useState, useMemo, useCallback } from 'react';
import { useGameStore } from '../store/gameStore';
import type { KingdomStatus, KingdomBuff, KingdomDebuff } from '../types/kingdomStatus';
import type { PendingMessage, CommunicationMethod } from '../types/communications';
import type { SupportStaff } from '../types/supportStaff';
import {
  getKingdomStatus,
  addBuff,
  addDebuff,
  removeBuff,
  removeDebuff,
  getKnownBuff,
  getKnownDebuff,
  listKnownBuffs,
  listKnownDebuffs,
} from '../simulation/kingdomStatusEngine';
import {
  getCommunicationsState,
  sendMessage,
  cancelMessage,
  listCommunicationMethods,
  getCommunicationMethod,
  estimateDeliveryTick,
} from '../simulation/communicationsEngine';
import {
  calculateSupportStaffEffects,
  getRecommendedStaff,
  getTotalSupportStaff,
  createDefaultSupportStaff,
} from '../simulation/supportStaffEngine';

// --- Sub-components ---

/** Progress bar with color coding based on value. */
function StatusBar({
  label,
  value,
  colorFn,
  icon,
}: {
  label: string;
  value: number;
  colorFn: (v: number) => string;
  icon: string;
}) {
  const pct = Math.round(value);
  return (
    <div className="mb-2.5">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 text-stone-300">
          <span className="text-sm">{icon}</span>
          {label}
        </span>
        <span className={`font-semibold tabular-nums ${colorFn(value)}`}>
          {pct}%
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-black/50">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${pct}%`,
            backgroundColor: colorFn(value).replace('text-', 'bg-').replace('-300', '-500').replace('-400', '-500').replace('-200', '-500'),
          }}
        />
      </div>
    </div>
  );
}

/** Threat level badge. */
function ThreatBadge({ level }: { level: KingdomStatus['threats'] }) {
  const config = {
    low: { label: 'LOW', color: 'bg-emerald-900/70 text-emerald-300 border-emerald-700/50' },
    medium: { label: 'MODERATE', color: 'bg-amber-900/70 text-amber-300 border-amber-700/50' },
    high: { label: 'HIGH', color: 'bg-orange-900/70 text-orange-300 border-orange-700/50' },
    critical: { label: 'CRITICAL', color: 'bg-red-900/70 text-red-300 border-red-700/50 animate-pulse' },
  };
  const c = config[level];
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold tracking-wider ${c.color}`}>
      {c.label}
    </span>
  );
}

/** Buff / Debuff card. */
function EffectCard({
  effect,
  type,
  onRemove,
  tick,
  ticksPerDay,
}: {
  effect: KingdomBuff | KingdomDebuff;
  type: 'buff' | 'debuff';
  onRemove: () => void;
  tick: number;
  ticksPerDay: number;
}) {
  const remainingHours = Math.max(0, Math.ceil(effect.durationDays * ticksPerDay));
  const remainingDays = Math.max(0, Math.round(effect.durationDays * 10) / 10);

  return (
    <div
      className={`flex items-center justify-between rounded border px-2.5 py-1.5 text-xs ${
        type === 'buff'
          ? 'border-emerald-800/50 bg-emerald-950/30'
          : 'border-red-800/50 bg-red-950/30'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm">{type === 'buff' ? '✨' : '⚠️'}</span>
          <span className={`font-semibold ${type === 'buff' ? 'text-emerald-300' : 'text-red-300'}`}>
            {effect.name}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-stone-400">
          {Object.entries(effect.effects).map(([key, val]) => (
            <span key={key}>
              {key}: {val > 0 ? '+' : ''}{Math.round(val * 100)}%
            </span>
          ))}
        </div>
      </div>
      <div className="ml-2 flex shrink-0 flex-col items-end gap-1">
        <span className="text-[10px] text-stone-500">
          {remainingDays}d / {remainingHours}h
        </span>
        <button
          onClick={onRemove}
          className="rounded px-1 text-[10px] text-stone-500 hover:text-red-400"
          title="Remove"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

/** Pending message row. */
function MessageRow({
  msg,
  currentTick,
  onCancel,
}: {
  msg: PendingMessage;
  currentTick: number;
  onCancel: () => void;
}) {
  const methodDef = getCommunicationMethod(msg.method);
  const turnsRemaining = Math.max(0, msg.deliveryTick - currentTick);
  const priorityColors = {
    normal: 'text-stone-400',
    urgent: 'text-amber-400',
    critical: 'text-red-400',
  };

  return (
    <div className="flex items-start justify-between gap-2 rounded border border-empire-border/40 bg-black/20 px-2.5 py-1.5 text-xs">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm">{methodDef.name.charAt(0).toUpperCase() + methodDef.name.slice(1).includes(' ') ? methodDef.name.slice(1) : methodDef.name.slice(1)}</span>
          <span className="text-[10px] text-stone-500">
            {msg.from} → {msg.to}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[11px] text-stone-400">{msg.content}</p>
        <div className="mt-0.5 flex items-center gap-2 text-[10px]">
          <span className={priorityColors[msg.priority]}>
            [{msg.priority.toUpperCase()}]
          </span>
          <span className="text-stone-500">
            {turnsRemaining === 0 ? 'Arriving now' : `${turnsRemaining} turn${turnsRemaining !== 1 ? 's' : ''}`}
          </span>
          <span className="text-stone-600">
            reliability: {Math.round(methodDef.reliability * 100)}%
          </span>
        </div>
      </div>
      <button
        onClick={onCancel}
        className="shrink-0 text-[10px] text-stone-600 hover:text-red-400"
        title="Cancel message"
      >
        ✕
      </button>
    </div>
  );
}

/** Support staff slider row. */
function StaffSlider({
  label,
  icon,
  value,
  onChange,
  recommended,
  description,
}: {
  label: string;
  icon: string;
  value: number;
  onChange: (v: number) => void;
  recommended: number;
  description: string;
}) {
  return (
    <div className="mb-2">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 text-stone-300">
          <span className="text-sm">{icon}</span>
          {label}
        </span>
        <div className="flex items-center gap-2">
          {value !== recommended && (
            <span className="text-[10px] text-stone-500">rec: {recommended}</span>
          )}
          <span className="w-6 text-center font-semibold tabular-nums text-empire-gold">
            {value}
          </span>
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={50}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full"
        title={description}
      />
    </div>
  );
}

// --- Tab types ---

type PanelTab = 'status' | 'effects' | 'communications' | 'staff';

// --- Main Panel ---

export default function KingdomStatusPanel() {
  const sim = useGameStore(s => s.simulation);
  const kingdomId = useGameStore(s => s.ui.selectedKingdom);
  const kingdom = sim.kingdoms[kingdomId];

  const [activeTab, setActiveTab] = useState<PanelTab>('status');

  // Support staff state (local to the panel)
  const [supportStaff, setSupportStaff] = useState<SupportStaff>(() => createDefaultSupportStaff());

  // Communications state
  const commState = useMemo(() => {
    const ext = sim as typeof sim & { communicationsState?: ReturnType<typeof getCommunicationsState> };
    if (!ext.communicationsState) {
      ext.communicationsState = {
        pendingMessages: [],
        deliveredMessages: [],
        failedMessages: [],
      };
    }
    return ext.communicationsState;
  }, [sim]);

  // Kingdom status
  const kStatus = useMemo(() => {
    if (!kingdom) return null;
    return getKingdomStatus(kingdom);
  }, [kingdom]);

  // Support staff effects
  const staffEffects = useMemo(
    () => calculateSupportStaffEffects(supportStaff),
    [supportStaff]
  );

  // Recommended staff (based on troop count)
  const recommendedStaff = useMemo(() => {
    if (!kingdom) return createDefaultSupportStaff();
    const armies = Object.values(sim.armies).filter(a => a.kingdomId === kingdomId);
    const totalTroops = armies.reduce(
      (sum, a) => sum + a.composition.reduce((s, c) => s + c.count, 0),
      0
    );
    return getRecommendedStaff(Math.max(totalTroops, 100));
  }, [sim.armies, kingdomId, kingdom]);

  // Send message handlers
  const [newMessageFrom, setNewMessageFrom] = useState('');
  const [newMessageTo, setNewMessageTo] = useState('');
  const [newMessageContent, setNewMessageContent] = useState('');
  const [newMessageMethod, setNewMessageMethod] = useState<CommunicationMethod>('pigeon');
  const [newMessagePriority, setNewMessagePriority] = useState<PendingMessage['priority']>('normal');

  const handleSendMessage = useCallback(() => {
    if (!newMessageFrom.trim() || !newMessageTo.trim() || !newMessageContent.trim()) return;
    const msg = sendMessage(
      commState,
      newMessageFrom,
      newMessageTo,
      newMessageContent,
      newMessageMethod,
      sim.tick,
      newMessagePriority
    );
    setNewMessageContent('');
    // Force re-render
    setSupportStaff(prev => ({ ...prev }));
  }, [commState, newMessageFrom, newMessageTo, newMessageContent, newMessageMethod, newMessagePriority, sim.tick]);

  const handleCancelMessage = useCallback((msgId: string) => {
    cancelMessage(commState, msgId);
    setSupportStaff(prev => ({ ...prev }));
  }, [commState]);

  // Buff/debuff management
  const [showAddBuff, setShowAddBuff] = useState(false);
  const [showAddDebuff, setShowAddDebuff] = useState(false);

  const handleAddBuff = useCallback((buffId: string) => {
    if (!kingdom) return;
    const buff = getKnownBuff(buffId);
    if (buff) {
      addBuff(kingdom, { ...buff });
      setShowAddBuff(false);
    }
  }, [kingdom]);

  const handleAddDebuff = useCallback((debuffId: string) => {
    if (!kingdom) return;
    const debuff = getKnownDebuff(debuffId);
    if (debuff) {
      addDebuff(kingdom, { ...debuff });
      setShowAddDebuff(false);
    }
  }, [kingdom]);

  const handleRemoveBuff = useCallback((buffId: string) => {
    if (!kingdom) return;
    removeBuff(kingdom, buffId);
  }, [kingdom]);

  const handleRemoveDebuff = useCallback((debuffId: string) => {
    if (!kingdom) return;
    removeDebuff(kingdom, debuffId);
  }, [kingdom]);

  if (!kingdom || !kStatus) return null;

  const ticksPerDay = sim.config.ticksPerDay;

  // Color functions for status bars
  const loyaltyColor = (v: number) => v > 60 ? 'text-emerald-300' : v > 30 ? 'text-amber-300' : 'text-red-300';
  const stabilityColor = (v: number) => v > 50 ? 'text-blue-300' : v > 25 ? 'text-amber-300' : 'text-red-300';
  const controlColor = (v: number) => v > 50 ? 'text-cyan-300' : v > 25 ? 'text-amber-300' : 'text-red-300';
  const corruptionColor = (v: number) => v < 30 ? 'text-emerald-300' : v < 60 ? 'text-amber-300' : 'text-red-300';

  const tabs: { key: PanelTab; label: string; icon: string }[] = [
    { key: 'status', label: 'Status', icon: '👑' },
    { key: 'effects', label: 'Effects', icon: '✨' },
    { key: 'communications', label: 'Comms', icon: '📨' },
    { key: 'staff', label: 'Staff', icon: '🛡️' },
  ];

  return (
    <section className="empire-panel flex h-full flex-col overflow-hidden">
      {/* Header */}
      <header className="border-b border-empire-border px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="empire-heading text-sm font-bold text-empire-gold">
            ⚜ Kingdom Status
          </h2>
          <div className="flex items-center gap-2">
            <ThreatBadge level={kStatus.threats} />
            <span className="text-[10px] text-stone-500">
              Y{sim.year} · D{sim.day} · H{sim.hour}
            </span>
          </div>
        </div>
      </header>

      {/* Tab bar */}
      <div className="flex border-b border-empire-border/60">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 px-2 py-2 text-[11px] font-semibold transition ${
              activeTab === tab.key
                ? 'border-b-2 border-empire-gold bg-empire-gold/10 text-empire-gold'
                : 'text-stone-500 hover:text-stone-300'
            }`}
          >
            <span className="mr-1">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">
        {/* ── STATUS TAB ── */}
        {activeTab === 'status' && (
          <div className="space-y-4">
            <div>
              <h3 className="empire-heading mb-2 text-[10px] font-semibold tracking-widest text-empire-gold/70">
                KINGDOM METRICS
              </h3>
              <StatusBar label="Loyalty" value={kStatus.loyalty} colorFn={loyaltyColor} icon="🏴" />
              <StatusBar label="Stability" value={kStatus.stability} colorFn={stabilityColor} icon="⚖️" />
              <StatusBar label="Control" value={kStatus.control} colorFn={controlColor} icon="🗺️" />
              <StatusBar label="Corruption" value={kStatus.corruption} colorFn={corruptionColor} icon="🐛" />
            </div>

            {/* Quick summary */}
            <div className="rounded border border-empire-border/40 bg-black/20 p-2.5 text-xs">
              <h4 className="empire-heading mb-1.5 text-[10px] font-semibold tracking-widest text-empire-gold/60">
                SUMMARY
              </h4>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div>
                  <span className="text-stone-500">Buffs:</span>{' '}
                  <span className="text-emerald-300">{kStatus.activeBuffs.length}</span>
                </div>
                <div>
                  <span className="text-stone-500">Debuffs:</span>{' '}
                  <span className="text-red-300">{kStatus.activeDebuffs.length}</span>
                </div>
                <div>
                  <span className="text-stone-500">Armies:</span>{' '}
                  <span className="text-blue-300">
                    {Object.values(sim.armies).filter(a => a.kingdomId === kingdomId).length}
                  </span>
                </div>
                <div>
                  <span className="text-stone-500">Pending msgs:</span>{' '}
                  <span className="text-amber-300">{commState.pendingMessages.length}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── EFFECTS TAB ── */}
        {activeTab === 'effects' && (
          <div className="space-y-3">
            {/* Buffs */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="empire-heading text-[10px] font-semibold tracking-widest text-emerald-400/80">
                  ACTIVE BUFFS ({kStatus.activeBuffs.length})
                </h3>
                <button
                  onClick={() => setShowAddBuff(!showAddBuff)}
                  className="rounded border border-emerald-800/50 bg-emerald-950/30 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-900/40"
                >
                  + Add
                </button>
              </div>

              {showAddBuff && (
                <div className="mb-2 flex flex-wrap gap-1">
                  {listKnownBuffs().map(buff => (
                    <button
                      key={buff.id}
                      onClick={() => handleAddBuff(buff.id)}
                      className="rounded border border-emerald-800/40 bg-emerald-950/40 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-900/50"
                    >
                      {buff.name}
                    </button>
                  ))}
                </div>
              )}

              {kStatus.activeBuffs.length === 0 ? (
                <p className="text-[11px] text-stone-600">No active buffs</p>
              ) : (
                <div className="space-y-1.5">
                  {kStatus.activeBuffs.map(buff => (
                    <EffectCard
                      key={buff.id}
                      effect={buff}
                      type="buff"
                      onRemove={() => handleRemoveBuff(buff.id)}
                      tick={sim.tick}
                      ticksPerDay={ticksPerDay}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Debuffs */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="empire-heading text-[10px] font-semibold tracking-widest text-red-400/80">
                  ACTIVE DEBUFFS ({kStatus.activeDebuffs.length})
                </h3>
                <button
                  onClick={() => setShowAddDebuff(!showAddDebuff)}
                  className="rounded border border-red-800/50 bg-red-950/30 px-2 py-0.5 text-[10px] text-red-300 hover:bg-red-900/40"
                >
                  + Add
                </button>
              </div>

              {showAddDebuff && (
                <div className="mb-2 flex flex-wrap gap-1">
                  {listKnownDebuffs().map(debuff => (
                    <button
                      key={debuff.id}
                      onClick={() => handleAddDebuff(debuff.id)}
                      className="rounded border border-red-800/40 bg-red-950/40 px-2 py-0.5 text-[10px] text-red-300 hover:bg-red-900/50"
                    >
                      {debuff.name}
                    </button>
                  ))}
                </div>
              )}

              {kStatus.activeDebuffs.length === 0 ? (
                <p className="text-[11px] text-stone-600">No active debuffs</p>
              ) : (
                <div className="space-y-1.5">
                  {kStatus.activeDebuffs.map(debuff => (
                    <EffectCard
                      key={debuff.id}
                      effect={debuff}
                      type="debuff"
                      onRemove={() => handleRemoveDebuff(debuff.id)}
                      tick={sim.tick}
                      ticksPerDay={ticksPerDay}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── COMMUNICATIONS TAB ── */}
        {activeTab === 'communications' && (
          <div className="space-y-3">
            {/* Send message form */}
            <div className="rounded border border-empire-border/40 bg-black/20 p-2.5">
              <h3 className="empire-heading mb-2 text-[10px] font-semibold tracking-widest text-empire-gold/70">
                SEND MESSAGE
              </h3>
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    placeholder="From (origin)"
                    value={newMessageFrom}
                    onChange={e => setNewMessageFrom(e.target.value)}
                    className="w-full rounded border border-empire-border/50 bg-empire-dark px-2 py-1 text-xs text-stone-200 placeholder:text-stone-600"
                  />
                  <input
                    type="text"
                    placeholder="To (destination)"
                    value={newMessageTo}
                    onChange={e => setNewMessageTo(e.target.value)}
                    className="w-full rounded border border-empire-border/50 bg-empire-dark px-2 py-1 text-xs text-stone-200 placeholder:text-stone-600"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Message content"
                  value={newMessageContent}
                  onChange={e => setNewMessageContent(e.target.value)}
                  className="w-full rounded border border-empire-border/50 bg-empire-dark px-2 py-1 text-xs text-stone-200 placeholder:text-stone-600"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={newMessageMethod}
                    onChange={e => setNewMessageMethod(e.target.value as CommunicationMethod)}
                    className="text-xs"
                  >
                    {listCommunicationMethods().map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.delayTurns}t, {Math.round(m.reliability * 100)}%)
                      </option>
                    ))}
                  </select>
                  <select
                    value={newMessagePriority}
                    onChange={e => setNewMessagePriority(e.target.value as PendingMessage['priority'])}
                    className="text-xs"
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                    <option value="critical">Critical</option>
                  </select>
                  <button
                    onClick={handleSendMessage}
                    disabled={!newMessageFrom.trim() || !newMessageTo.trim() || !newMessageContent.trim()}
                    className="empire-button text-xs disabled:opacity-40"
                  >
                    Send
                  </button>
                </div>
              </div>
            </div>

            {/* Method reference */}
            <div className="rounded border border-empire-border/40 bg-black/20 p-2.5">
              <h3 className="empire-heading mb-2 text-[10px] font-semibold tracking-widest text-empire-gold/70">
                COMMUNICATION METHODS
              </h3>
              <div className="space-y-1">
                {listCommunicationMethods().map(m => (
                  <div key={m.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-stone-300">{m.name}</span>
                    <span className="flex gap-2 text-stone-500">
                      <span>{m.delayTurns}t delay</span>
                      <span>{Math.round(m.reliability * 100)}% reliable</span>
                      <span className="text-empire-gold/70">{m.cost} IP</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pending messages */}
            <div>
              <h3 className="empire-heading mb-2 text-[10px] font-semibold tracking-widest text-empire-gold/70">
                PENDING MESSAGES ({commState.pendingMessages.length})
              </h3>
              {commState.pendingMessages.length === 0 ? (
                <p className="text-[11px] text-stone-600">No pending messages</p>
              ) : (
                <div className="space-y-1.5">
                  {commState.pendingMessages.map(msg => (
                    <MessageRow
                      key={msg.id}
                      msg={msg}
                      currentTick={sim.tick}
                      onCancel={() => handleCancelMessage(msg.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── SUPPORT STAFF TAB ── */}
        {activeTab === 'staff' && (
          <div className="space-y-3">
            {/* Staff allocation */}
            <div className="rounded border border-empire-border/40 bg-black/20 p-2.5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="empire-heading text-[10px] font-semibold tracking-widest text-empire-gold/70">
                  SUPPORT STAFF ({getTotalSupportStaff(supportStaff)} total)
                </h3>
                <button
                  onClick={() => setSupportStaff(recommendedStaff)}
                  className="rounded border border-empire-border/50 px-2 py-0.5 text-[10px] text-stone-400 hover:text-empire-gold"
                >
                  Use Recommended
                </button>
              </div>

              <StaffSlider
                label="Officers"
                icon="🎖️"
                value={supportStaff.officers}
                onChange={v => setSupportStaff(prev => ({ ...prev, officers: v }))}
                recommended={recommendedStaff.officers}
                description="Boost morale and command effectiveness"
              />
              <StaffSlider
                label="Medics"
                icon="🩺"
                value={supportStaff.medics}
                onChange={v => setSupportStaff(prev => ({ ...prev, medics: v }))}
                recommended={recommendedStaff.medics}
                description="Reduce battlefield casualties"
              />
              <StaffSlider
                label="Nurses"
                icon="💊"
                value={supportStaff.nurses}
                onChange={v => setSupportStaff(prev => ({ ...prev, nurses: v }))}
                recommended={recommendedStaff.nurses}
                description="Heal wounded soldiers"
              />
              <StaffSlider
                label="Cooks"
                icon="🍳"
                value={supportStaff.cooks}
                onChange={v => setSupportStaff(prev => ({ ...prev, cooks: v }))}
                recommended={recommendedStaff.cooks}
                description="Improve food efficiency"
              />
              <StaffSlider
                label="Blacksmiths"
                icon="⚒️"
                value={supportStaff.blacksmiths}
                onChange={v => setSupportStaff(prev => ({ ...prev, blacksmiths: v }))}
                recommended={recommendedStaff.blacksmiths}
                description="Repair armor and weapons"
              />
              <StaffSlider
                label="Engineers"
                icon="🔧"
                value={supportStaff.engineers}
                onChange={v => setSupportStaff(prev => ({ ...prev, engineers: v }))}
                recommended={recommendedStaff.engineers}
                description="Build and repair structures"
              />
              <StaffSlider
                label="Peasants"
                icon="🧑‍🌾"
                value={supportStaff.peasants}
                onChange={v => setSupportStaff(prev => ({ ...prev, peasants: v }))}
                recommended={recommendedStaff.peasants}
                description="Carry supplies and boost mobility"
              />
              <StaffSlider
                label="Scouts"
                icon="🏹"
                value={supportStaff.scouts}
                onChange={v => setSupportStaff(prev => ({ ...prev, scouts: v }))}
                recommended={recommendedStaff.scouts}
                description="Improve visibility and intelligence"
              />
            </div>

            {/* Effects summary */}
            <div className="rounded border border-empire-border/40 bg-black/20 p-2.5">
              <h3 className="empire-heading mb-2 text-[10px] font-semibold tracking-widest text-empire-gold/70">
                COMBINED EFFECTS
              </h3>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                <div>
                  <span className="text-stone-500">Morale Bonus:</span>{' '}
                  <span className="text-emerald-300">+{staffEffects.moraleBonus.toFixed(1)}%</span>
                </div>
                <div>
                  <span className="text-stone-500">Casualty Reduction:</span>{' '}
                  <span className="text-emerald-300">-{(staffEffects.casualtyReduction * 100).toFixed(1)}%</span>
                </div>
                <div>
                  <span className="text-stone-500">Heal Rate:</span>{' '}
                  <span className="text-blue-300">{staffEffects.healRate.toFixed(1)}/tick</span>
                </div>
                <div>
                  <span className="text-stone-500">Food Efficiency:</span>{' '}
                  <span className="text-amber-300">{(staffEffects.foodEfficiency * 100).toFixed(0)}%</span>
                </div>
                <div>
                  <span className="text-stone-500">Armor Repair:</span>{' '}
                  <span className="text-cyan-300">{staffEffects.armorRepairRate.toFixed(1)}/tick</span>
                </div>
                <div>
                  <span className="text-stone-500">Speed Bonus:</span>{' '}
                  <span className="text-purple-300">+{(staffEffects.movementSpeedBonus * 100).toFixed(1)}%</span>
                </div>
                <div>
                  <span className="text-stone-500">Visibility:</span>{' '}
                  <span className="text-indigo-300">+{staffEffects.visibilityBonus.toFixed(1)}%</span>
                </div>
                <div>
                  <span className="text-stone-500">Combat Casualty Mult:</span>{' '}
                  <span className="text-red-300">{(1 - staffEffects.casualtyReduction).toFixed(2)}x</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}