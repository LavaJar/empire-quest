// ============================================================
// Empire Quest — Tier 1 Toast Notifications
// ============================================================
// Compact, non-disruptive notifications for routine events.
// Slides in from the right, auto-dismisses after 2-3 seconds.
// ============================================================

import { useEffect, useState, useCallback } from 'react';
import type { EmpireEvent } from '../../events/types';

interface ToastProps {
  event: EmpireEvent;
  onDismiss: (id: string) => void;
}

const PRIORITY_ICONS: Record<string, string> = {
  routine: '●',
  important: '◆',
  critical: '⚠',
  historic: '★',
};

const PRIORITY_COLORS: Record<string, string> = {
  routine: 'border-blue-700/60 bg-blue-950/70',
  important: 'border-orange-700/60 bg-orange-950/65',
  critical: 'border-red-700/60 bg-red-950/70',
  historic: 'border-amber-500/80 bg-amber-950/70',
};

function Toast({ event, onDismiss }: ToastProps) {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    // Trigger entrance animation
    requestAnimationFrame(() => setVisible(true));

    // Auto-dismiss progress bar
    const duration = Math.min(event.presentationDuration, 3000);
    const step = 50;
    const decrement = (100 / duration) * step;
    const timer = setInterval(() => {
      setProgress(p => {
        const next = p - decrement;
        if (next <= 0) {
          clearInterval(timer);
          return 0;
        }
        return next;
      });
    }, step);

    // Auto-dismiss
    const timeout = setTimeout(() => {
      setVisible(false);
      setTimeout(() => onDismiss(event.id), 300);
    }, duration);

    return () => {
      clearInterval(timer);
      clearTimeout(timeout);
    };
  }, [event.id, event.presentationDuration, onDismiss]);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    setTimeout(() => onDismiss(event.id), 300);
  }, [event.id, onDismiss]);

  return (
    <div
      className={`toast-enter pointer-events-auto flex w-72 cursor-pointer items-start gap-2 rounded border p-2 text-sm shadow-lg transition-all duration-300 ${PRIORITY_COLORS[event.severity] ?? PRIORITY_COLORS.routine} ${visible ? 'toast-visible' : 'toast-hidden'}`}
      onClick={handleDismiss}
      role="alert"
    >
      <span className="shrink-0 text-lg leading-none">{PRIORITY_ICONS[event.severity] ?? '●'}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-amber-100">{event.title}</p>
        <p className="line-clamp-2 text-xs text-stone-300">{event.description}</p>
      </div>
      {/* Progress bar */}
      <div className="absolute bottom-0 left-0 h-0.5 w-full overflow-hidden rounded-b">
        <div
          className="h-full bg-empire-gold/60 transition-all"
          style={{ width: `${progress}%`, transitionDuration: '50ms' }}
        />
      </div>
    </div>
  );
}

interface ToastQueueProps {
  events: EmpireEvent[];
  onDismiss: (id: string) => void;
  maxVisible?: number;
}

export default function ToastQueue({ events, onDismiss, maxVisible = 4 }: ToastQueueProps) {
  // Sort by severity (highest first), then by tick (newest first)
  const sorted = [...events]
    .sort((a: EmpireEvent, b: EmpireEvent) => {
      const severityOrder: Record<string, number> = { historic: 0, critical: 1, important: 2, routine: 3 };
      return (severityOrder[a.severity] ?? 3) - (severityOrder[b.severity] ?? 3) || b.tick - a.tick;
    })
    .slice(0, maxVisible);

  if (sorted.length === 0) return null;

  return (
    <div className="toast-queue fixed right-3 top-16 z-50 flex flex-col gap-2">
      {sorted.map(event => (
        <Toast key={event.id} event={event} onDismiss={onDismiss} />
      ))}
    </div>
  );
}