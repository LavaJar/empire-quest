// ============================================================
// Empire Quest — Event Engine
// ============================================================
// Data-driven event dispatcher. Routes EmpireEvents to the correct
// presentation tier, manages the queue, handles skip/replay, and
// records every event in campaign history.
// ============================================================

import type {
  EmpireEvent,
  EventEngineCallbacks,
  EventDispatchOptions,
  EventHistoryEntry,
  EventSettings,
  EventSeverity,
  EventTier,
  FollowUpDecision,
} from './types';
import { DEFAULT_EVENT_SETTINGS, SEVERITY_TO_TIER } from './types';

let idCounter = 0;
const nextId = () => `evt_${Date.now()}_${idCounter++}`;

export class EventEngine {
  private queue: EmpireEvent[] = [];
  private playing: EmpireEvent | null = null;
  private history: EmpireEvent[] = [];
  private callbacks: EventEngineCallbacks = {};
  private settings: EventSettings = { ...DEFAULT_EVENT_SETTINGS };
  private recurringTracker: Map<string, number> = new Map(); // eventId → last tick
  private skipTimeout: ReturnType<typeof setTimeout> | null = null;
  private onSkip: (() => void) | null = null;

  // --- Configuration ---

  public setCallbacks(cbs: EventEngineCallbacks): void {
    this.callbacks = { ...this.callbacks, ...cbs };
  }

  public setSettings(settings: Partial<EventSettings>): void {
    this.settings = { ...this.settings, ...settings };
  }

  public getSettings(): EventSettings {
    return { ...this.settings };
  }

  // --- Dispatch ---

  /**
   * Dispatch a new event. The engine determines the tier, checks
   * skip conditions, queues or plays immediately, and records it.
   */
  public dispatch(event: EmpireEvent, options: EventDispatchOptions = {}): void {
    // Assign tier if not set
    if (!event.tier) {
      event.tier = SEVERITY_TO_TIER[event.severity];
    }
    if (options.forceTier) {
      event.tier = options.forceTier;
    }

    // Check skip conditions
    if (this.shouldSkip(event)) {
      // Still record it, but mark as skipped
      event.viewed = true;
      this.recordHistory(event);
      return;
    }

    // Set defaults
    if (!event.interrupts) {
      event.interrupts = event.tier >= 3;
    }
    if (!event.presentationDuration) {
      event.presentationDuration = this.defaultDuration(event.tier);
    }
    if (!event.replayable) {
      event.replayable = event.tier >= 3;
    }

    // For record-only dispatch, skip presentation
    if (options.recordOnly) {
      event.viewed = true;
      this.recordHistory(event);
      return;
    }

    // Queue or play immediately
    if (this.playing && event.tier > this.playing.tier) {
      // Preempt lower-tier event
      this.stopPlaying();
      this.playEvent(event);
    } else if (this.playing) {
      this.queue.push(event);
    } else {
      this.playEvent(event);
    }
  }

  /** Dispatch multiple events at once */
  public dispatchBatch(events: EmpireEvent[], options: EventDispatchOptions = {}): void {
    // Sort by tier (highest first), then by tick (newest first)
    const sorted = [...events].sort((a, b) => b.tier - a.tier || b.tick - a.tick);
    for (const event of sorted) {
      this.dispatch(event, options);
    }
  }

  // --- Playback ---

  private playEvent(event: EmpireEvent): void {
    // Check if reports-only mode
    if (this.settings.reportsOnly && event.tier >= 2) {
      event.viewed = true;
      this.recordHistory(event);
      this.callbacks.onEventQueued?.(event);
      this.processQueue();
      return;
    }

    this.playing = event;
    event.viewed = true;
    this.callbacks.onEventPlaying?.(event);

    // Auto-advance timeout
    this.scheduleAutoAdvance(event.presentationDuration);
  }

  private scheduleAutoAdvance(duration: number): void {
    this.clearAutoAdvance();
    this.skipTimeout = setTimeout(() => {
      this.finishPlaying();
    }, duration);
  }

  private clearAutoAdvance(): void {
    if (this.skipTimeout) {
      clearTimeout(this.skipTimeout);
      this.skipTimeout = null;
    }
  }

  /** Skip the current event */
  public skip(): void {
    if (!this.playing) return;
    this.clearAutoAdvance();
    this.onSkip?.();
    this.onSkip = null;
    this.finishPlaying();
  }

  /** Set a callback for skip confirmation */
  public setSkipCallback(cb: () => void): void {
    this.onSkip = cb;
  }

  private finishPlaying(): void {
    const event = this.playing;
    if (!event) return;

    this.clearAutoAdvance();
    this.callbacks.onEventFinished?.(event);
    this.recordHistory(event);
    this.playing = null;
    this.processQueue();
  }

  private stopPlaying(): void {
    const event = this.playing;
    if (!event) return;
    this.clearAutoAdvance();
    this.playing = null;
  }

  private processQueue(): void {
    if (this.queue.length > 0 && !this.playing) {
      const next = this.queue.shift()!;
      this.playEvent(next);
    }
  }

  // --- Skip Logic ---

  private shouldSkip(event: EmpireEvent): boolean {
    // Player-related-only filter for major events
    if (this.settings.playerRelatedOnly && event.tier >= 3) {
      const isPlayerRelated = event.kingdoms.some(k => k === 'verdant_realm');
      if (!isPlayerRelated) return true;
    }

    // Skip recurring events
    if (this.settings.skipRecurring) {
      const lastTick = this.recurringTracker.get(event.eventId);
      if (lastTick !== undefined && event.tick - lastTick < 48) {
        return true; // Skip if same event type within 2 days
      }
    }

    // Track recurring events
    this.recurringTracker.set(event.eventId, event.tick);
    return false;
  }

  // --- History ---

  public recordHistory(event: EmpireEvent): void {
    this.history.push({ ...event });
    this.callbacks.onHistoryEntry?.({
      eventId: event.id,
      event,
      viewedAt: Date.now(),
      replayCount: 0,
    });
  }

  /** Get all history entries, sorted by tick descending */
  public getHistory(): EmpireEvent[] {
    return [...this.history].sort((a, b) => b.tick - a.tick);
  }

  /** Get history filtered by category */
  public getHistoryByCategory(category: string): EmpireEvent[] {
    return this.getHistory().filter(e => e.category === category);
  }

  /** Get history filtered by kingdom */
  public getHistoryByKingdom(kingdomId: string): EmpireEvent[] {
    return this.getHistory().filter(e => e.kingdoms.includes(kingdomId));
  }

  /** Replay an event from history */
  public replay(eventId: string): void {
    const event = this.history.find(e => e.id === eventId);
    if (!event || !event.replayable) return;

    // Create a replay copy
    const replay = { ...event, id: `${event.id}_replay_${Date.now()}` };
    this.callbacks.onEventPlaying?.(replay);

    // Auto-finish after duration
    setTimeout(() => {
      this.callbacks.onEventFinished?.(replay);
    }, replay.presentationDuration);
  }

  // --- Decisions ---

  /** Get pending decisions from active events */
  public getPendingDecisions(): FollowUpDecision[] {
    const pending: FollowUpDecision[] = [];
    for (const event of this.history) {
      if (event.decisions) {
        for (const decision of event.decisions) {
          if (!decision.expiresAt || decision.expiresAt > 0) {
            pending.push(decision);
          }
        }
      }
    }
    return pending;
  }

  /** Resolve a decision */
  public resolveDecision(eventId: string, optionId: string): void {
    this.callbacks.onDecisionMade?.(eventId, optionId);
  }

  // --- State ---

  public getPlaying(): EmpireEvent | null {
    return this.playing;
  }

  public getQueue(): EmpireEvent[] {
    return [...this.queue];
  }

  public getQueueLength(): number {
    return this.queue.length;
  }

  public isPlaying(): boolean {
    return this.playing !== null;
  }

  /** Default duration by tier */
  private defaultDuration(tier: EventTier): number {
    switch (tier) {
      case 1: return 1500;
      case 2: return 3000;
      case 3: return 6000;
      case 4: return 12000;
      default: return 3000;
    }
  }

  // --- Cleanup ---

  public clearHistory(): void {
    this.history = [];
    this.recurringTracker.clear();
  }
}

// Singleton instance
export const eventEngine = new EventEngine();