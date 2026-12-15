// ============================================================
// Empire Quest — Event Dispatcher Component
// ============================================================
// React component that bridges the EventEngine with the UI.
// Watches for playing events and renders the correct tier
// presentation. Manages the toast queue for Tier 1 events.
// ============================================================

import { useEffect, useState, useCallback, useRef } from 'react';
import { eventEngine } from './engine';
import type { EmpireEvent } from './types';
import ToastQueue from './tiers/Tier1Toast';
import Tier2Report from './tiers/Tier2Report';
import Tier3Vignette from './tiers/Tier3Vignette';
import { addHistoryEntry } from '../history/CampaignHistory';
import { soundManager } from '../sound/SoundManager';

interface EventDispatcherProps {
  /** Callback when a decision is made */
  onDecisionMade?: (eventId: string, optionId: string) => void;
  /** Callback when camera should move to event location */
  onEventLocation?: (event: EmpireEvent) => void;
}

export default function EventDispatcher({ onDecisionMade, onEventLocation }: EventDispatcherProps) {
  const [playingEvent, setPlayingEvent] = useState<EmpireEvent | null>(null);
  const [tier1Queue, setTier1Queue] = useState<EmpireEvent[]>([]);
  const [history, setHistory] = useState<EmpireEvent[]>([]);
  const prevPlayingRef = useRef<EmpireEvent | null>(null);

  // Wire up the event engine callbacks
  useEffect(() => {
    eventEngine.setCallbacks({
      onEventQueued: (event) => {
        // Tier 1 events go to toast queue
        if (event.tier === 1) {
          setTier1Queue(prev => [...prev, event]);
        }
      },
      onEventPlaying: (event) => {
        // Tier 2+ events play as overlays
        if (event.tier >= 2) {
          setPlayingEvent(event);
          prevPlayingRef.current = event;
          onEventLocation?.(event);

          // Play sound
          if (event.soundProfile && !eventEngine.getSettings().reportsOnly) {
            for (const sfx of event.soundProfile.sfx) {
              soundManager.play(sfx, 'notifications', 1);
            }
          }
        }
      },
      onEventFinished: (event) => {
        if (event.tier >= 2 && prevPlayingRef.current?.id === event.id) {
          setPlayingEvent(null);
          prevPlayingRef.current = null;
        }
      },
      onDecisionMade,
      onHistoryEntry: (entry) => {
        addHistoryEntry(entry.event);
        setHistory(prev => [...prev, entry.event]);
      },
    });
  }, [onDecisionMade, onEventLocation]);

  // Toast dismiss
  const handleToastDismiss = useCallback((id: string) => {
    setTier1Queue(prev => prev.filter(e => e.id !== id));
  }, []);

  // Tier 2 dismiss
  const handleTier2Dismiss = useCallback(() => {
    eventEngine.skip();
  }, []);

  // Tier 3 skip
  const handleTier3Skip = useCallback(() => {
    eventEngine.skip();
  }, []);

  // Replay handler
  const handleReplay = useCallback((eventId: string) => {
    eventEngine.replay(eventId);
  }, []);

  // Determine which overlay to show
  if (playingEvent?.tier === 3) {
    return (
      <>
        <Tier3Vignette
          event={playingEvent}
          onDismiss={handleTier3Skip}
          onSkip={handleTier3Skip}
        />
        <ToastQueue events={tier1Queue} onDismiss={handleToastDismiss} />
      </>
    );
  }

  if (playingEvent?.tier === 2) {
    return (
      <>
        <Tier2Report
          event={playingEvent}
          onDismiss={handleTier2Dismiss}
          onSkip={handleTier2Dismiss}
        />
        <ToastQueue events={tier1Queue} onDismiss={handleToastDismiss} />
      </>
    );
  }

  // No overlay — just toasts
  return <ToastQueue events={tier1Queue} onDismiss={handleToastDismiss} />;
}

export { eventEngine };
export type { EmpireEvent };