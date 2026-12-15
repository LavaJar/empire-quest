// ============================================================
// Empire Quest — Campaign History
// ============================================================
// Persistent record of all major events. Stored in localStorage
// and displayed as a chronicle panel the player can browse.
// ============================================================

import { useEffect, useState } from 'react';
import type { EmpireEvent } from '../events/types';

const STORAGE_KEY = 'empire-quest:campaign-history';
const MAX_ENTRIES = 500;

export interface HistoryEntry {
  event: EmpireEvent;
  viewedAt: number;
  replayCount: number;
}

// --- Storage ---

export function loadHistory(): HistoryEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as HistoryEntry[];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    // Keep only the most recent entries
    const trimmed = entries.slice(-MAX_ENTRIES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch { /* storage full — ignore */ }
}

export function addHistoryEntry(event: EmpireEvent): HistoryEntry[] {
  const entries = loadHistory();
  entries.push({ event, viewedAt: Date.now(), replayCount: 0 });
  saveHistory(entries);
  return entries;
}

export function clearHistory(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
}

// --- Filter ---

export function filterHistory(
  entries: HistoryEntry[],
  kingdomId?: string,
  category?: string,
  minSeverity?: string,
): HistoryEntry[] {
  const severityOrder = { routine: 0, important: 1, critical: 2, historic: 3 };
  const minOrder = severityOrder[minSeverity as keyof typeof severityOrder] ?? 0;

  return entries.filter(e => {
    if (kingdomId && !e.event.kingdoms.includes(kingdomId)) return false;
    if (category && e.event.category !== category) return false;
    if (severityOrder[e.event.severity] < minOrder) return false;
    return true;
  });
}

// --- Components ---

const SEVERITY_BADGE: Record<string, string> = {
  routine: 'bg-blue-900 text-blue-200',
  important: 'bg-orange-900 text-orange-200',
  critical: 'bg-red-900 text-red-200',
  historic: 'bg-amber-900 text-amber-200',
};

const CATEGORY_ICONS: Record<string, string> = {
  production: '⚙️', trade: '💰', weather: '🌤️', training: '📜',
  construction: '🏗️', market: '📊', raided: '⚔️', scout: '👁️',
  shortage: '⚠️', reinforcement: '🛡️', port_blocked: '⚓',
  storm_damage: '⛈️', castle_fallen: '🏰', city_captured: '🏙️',
  army_defeated: '💀', alliance_betrayed: '🗡️', dragon_sighted: '🐉',
  titan_awakened: '🗿', capital_threatened: '⚠️', rebellion: '🔥',
  bridge_destroyed: '🌉', fleet_sunk: '🚢', plague: '☠️',
  legendary_killed: '💎', capital_fallen: '👑', kingdom_eliminated: '💀',
  wonder_completed: '✨', wonder_destroyed: '💥', magical_catastrophe: '🌌',
  dynasty_ended: '📜', final_alliance_breaks: '⛓️', victory: '🏆',
};

const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];

interface CampaignHistoryProps {
  onReplay?: (eventId: string) => void;
  selectedKingdom?: string;
}

export default function CampaignHistory({ onReplay, selectedKingdom }: CampaignHistoryProps) {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [filterSeverity, setFilterSeverity] = useState<string>('');

  useEffect(() => {
    setEntries(loadHistory());
  }, []);

  // Filter
  const filtered = filterHistory(entries, selectedKingdom || undefined, filterCategory || undefined, filterSeverity || undefined);
  const sorted = [...filtered].sort((a, b) => b.event.tick - a.event.tick);

  // Group by day
  const grouped: Record<number, HistoryEntry[]> = {};
  for (const entry of sorted) {
    const day = entry.event.day + (entry.event.year - 1) * 360;
    if (!grouped[day]) grouped[day] = [];
    grouped[day].push(entry);
  }

  const categories = [...new Set(entries.map(e => e.event.category))].sort();

  return (
    <div className="empire-panel flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-empire-border p-3">
        <h2 className="empire-heading text-sm text-empire-gold">Campaign Chronicle</h2>
        <p className="text-xs text-stone-400">{entries.length} events recorded</p>

        {/* Filters */}
        <div className="mt-2 flex gap-2">
          <select
            value={filterCategory}
            onChange={e => setFilterCategory(e.target.value)}
            className="bg-empire-dark text-xs text-amber-100"
          >
            <option value="">All Categories</option>
            {categories.map(c => (
              <option key={c} value={c}>{CATEGORY_ICONS[c] ?? ''} {c.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <select
            value={filterSeverity}
            onChange={e => setFilterSeverity(e.target.value)}
            className="bg-empire-dark text-xs text-amber-100"
          >
            <option value="">All Severities</option>
            <option value="routine">Routine+</option>
            <option value="important">Important+</option>
            <option value="critical">Critical+</option>
            <option value="historic">Historic</option>
          </select>
          {entries.length > 0 && (
            <button
              className="ml-auto empire-button text-xs"
              onClick={() => { clearHistory(); setEntries([]); }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Entries */}
      <div className="flex-1 overflow-y-auto p-3">
        {sorted.length === 0 ? (
          <p className="py-8 text-center text-stone-400">
            The chronicle is empty. Events will be recorded as your campaign unfolds.
          </p>
        ) : (
          Object.entries(grouped).map(([dayStr, dayEntries]) => (
            <div key={dayStr} className="mb-4">
              <h3 className="mb-2 border-b border-empire-border/50 pb-1 text-xs text-empire-gold-light">
                {SEASON_NAMES[dayEntries[0]?.event.season ?? 0]} — Day {dayEntries[0]?.event.day}, Year {dayEntries[0]?.event.year}
              </h3>
              {dayEntries.map(entry => (
                <HistoryEntryItem
                  key={entry.event.id}
                  entry={entry}
                  expanded={expandedId === entry.event.id}
                  onToggle={() => setExpandedId(expandedId === entry.event.id ? null : entry.event.id)}
                  onReplay={onReplay ? () => onReplay(entry.event.id) : undefined}
                />
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface HistoryEntryItemProps {
  entry: HistoryEntry;
  expanded: boolean;
  onToggle: () => void;
  onReplay?: () => void;
}

function HistoryEntryItem({ entry, expanded, onToggle, onReplay }: HistoryEntryItemProps) {
  const { event } = entry;

  return (
    <div className={`mb-1 rounded border ${expanded ? 'border-empire-gold-dark bg-black/30' : 'border-transparent hover:border-empire-border/50'}`}>
      <button
        className="flex w-full items-center gap-2 p-2 text-left text-sm"
        onClick={onToggle}
      >
        <span className="text-lg">{CATEGORY_ICONS[event.category] ?? '📋'}</span>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="text-amber-100">{event.title}</span>
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${SEVERITY_BADGE[event.severity]}`}>
              {event.severity}
            </span>
          </div>
          {!expanded && <p className="text-xs text-stone-400">{event.description}</p>}
        </div>
        <span className="text-xs text-stone-500">{String(event.hour).padStart(2, '0')}:00</span>
      </button>

      {expanded && (
        <div className="border-t border-empire-border/50 p-3 text-sm">
          <p className="text-stone-200">{event.description}</p>

          {event.locationName && (
            <p className="mt-1 text-xs text-stone-400">📍 {event.locationName}</p>
          )}

          {event.kingdoms.length > 0 && (
            <p className="text-xs text-stone-400">
              👑 {event.kingdoms.join(' · ')}
            </p>
          )}

          {event.casualties && event.casualties.length > 0 && (
            <div className="mt-2 rounded border border-red-900/50 bg-red-950/30 p-2">
              <h4 className="text-xs text-red-400">Casualties</h4>
              {event.casualties.map((c, i) => (
                <p key={i} className="text-xs text-stone-300">
                  {c.kingdomId}: {c.militaryLost} killed, {c.prisoners} captured
                </p>
              ))}
            </div>
          )}

          {event.structuralDamage && event.structuralDamage.length > 0 && (
            <div className="mt-2">
              <h4 className="text-xs text-empire-gold">Structural Damage</h4>
              {event.structuralDamage.map((s, i) => (
                <p key={i} className="text-xs text-stone-300">
                  {s.sectionName}: {Math.round(s.integrityAfter)}% {s.destroyed && '(DESTROYED)'}
                </p>
              ))}
            </div>
          )}

          {event.replayable && onReplay && (
            <button className="mt-2 empire-button text-xs" onClick={onReplay}>
              ▶ Replay Event
            </button>
          )}
        </div>
      )}
    </div>
  );
}