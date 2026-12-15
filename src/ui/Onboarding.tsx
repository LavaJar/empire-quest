import { useState, useCallback, useEffect } from 'react';
import { useGameStore } from '../store/gameStore';

const ONBOARDING_KEY = 'empire-quest:onboarding-done';

interface Step {
  id: string;
  title: string;
  body: string;
  icon: string;
  action?: string;
  actionLabel?: string;
  onAction?: () => void;
}

const steps: Step[] = [
  {
    id: 'welcome',
    icon: '👑',
    title: 'Welcome, Your Majesty',
    body: 'You have just inherited a kingdom in need of a steady hand. Your people look to you for leadership — feed them, defend them, and grow your realm into an empire worthy of the ages.',
  },
  {
    id: 'map',
    icon: '🗺️',
    title: 'The Strategic Map',
    body: 'Before you lies the living map of the realm. Scroll to zoom, drag to pan. Cities, castles, villages, mines, and forests mark the land. Each settlement produces resources — but nothing arrives by magic. Everything must be produced, stored, transported, and protected.',
  },
  {
    id: 'resources',
    icon: '📦',
    title: 'Resources Are Physical',
    body: 'Gold, grain, timber, stone, iron — these don\'t appear in your treasury by decree. They exist in vaults, granaries, and warehouses across your kingdom. To spend gold in your capital, it must physically be there. Move it with convoys.',
  },
  {
    id: 'panels',
    icon: '📋',
    title: 'Command Panels',
    body: 'The left panel shows your selected kingdom\'s status. Click "Realm", "Armies", "Settlements", or "Treasury" to manage each aspect. The right panel holds Alerts, Diplomacy, and the Chronicle of events.',
  },
  {
    id: 'armies',
    icon: '⚔️',
    title: 'Armies Need Logistics',
    body: 'Raise an army from your settlements — but remember: soldiers eat, drink, and tire. An army without supplies loses morale and combat readiness. Plan routes carefully; mountains slow marchers, and winter halts campaigns.',
  },
  {
    id: 'trade',
    icon: '🤝',
    title: 'Trade & Diplomacy',
    body: 'No kingdom stands alone. Propose trade deals, form alliances, and watch rival rulers make their own moves. Trust decays without contact, and betrayal is always an option for those who see advantage in it.',
  },
  {
    id: 'time',
    icon: '⏱️',
    title: 'Time & Seasons',
    body: 'The game runs in real time. Use Play, Pause, and speed controls at the bottom. Seasons change — harvest in autumn, prepare for winter. Weather affects movement, production, and morale.',
  },
  {
    id: 'ready',
    icon: '🏰',
    title: 'Your Reign Begins',
    body: 'The realm awaits your command. Assign workers to farms and mines, raise your first army, secure your borders, and begin building your empire. There is no single path to victory — forge your own.',
    actionLabel: 'Begin Your Reign',
  },
];

export default function Onboarding() {
  const [stepIndex, setStepIndex] = useState(0);
  const setGameState = useGameStore(s => s.setGameState);
  const setSpeed = useGameStore(s => s.setSpeed);
  const setActive = useGameStore(s => s.setActivePanel);
  const dismiss = useCallback(() => {
    try { localStorage.setItem(ONBOARDING_KEY, '1'); } catch { /* */ }
    setGameState('playing');
    setSpeed('paused');
  }, [setGameState, setSpeed]);

  const next = useCallback(() => {
    const step = steps[stepIndex];
    if (step.onAction) step.onAction();
    if (stepIndex < steps.length - 1) {
      setStepIndex(i => i + 1);
    } else {
      dismiss();
    }
  }, [stepIndex, dismiss]);

  const prev = useCallback(() => {
    if (stepIndex > 0) setStepIndex(i => i - 1);
  }, [stepIndex]);

  const skip = useCallback(() => {
    dismiss();
  }, [dismiss]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') next();
      if (e.key === 'ArrowLeft') prev();
      if (e.key === 'Escape') skip();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [next, prev, skip]);

  const step = steps[stepIndex];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center tier2-overlay">
      <div className="tier2-card empire-panel max-w-lg w-[90%] rounded-lg p-6 shadow-2xl">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{step.icon}</span>
            <h2 className="empire-heading text-xl text-empire-gold">{step.title}</h2>
          </div>
          <button onClick={skip} className="text-stone-400 hover:text-empire-gold text-sm" title="Skip (Esc)">
            ✕
          </button>
        </div>

        <p className="text-amber-100/90 leading-relaxed mb-6 min-h-[80px]">
          {step.body}
        </p>

        {step.action && (
          <div className="mb-4 p-3 bg-empire-dark/50 rounded border border-empire-border">
            <p className="text-sm text-empire-gold-light">{step.action}</p>
          </div>
        )}

        {/* Progress dots */}
        <div className="flex gap-1.5 mb-5 justify-center">
          {steps.map((_, i) => (
            <button
              key={i}
              onClick={() => setStepIndex(i)}
              className={`h-2 w-2 rounded-full transition-all ${
                i === stepIndex
                  ? 'bg-empire-gold w-5'
                  : i < stepIndex
                  ? 'bg-empire-gold/50'
                  : 'bg-stone-600'
              }`}
              title={`Step ${i + 1}`}
            />
          ))}
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-between">
          <button
            onClick={prev}
            disabled={stepIndex === 0}
            className="empire-button text-sm disabled:opacity-30"
          >
            ← Back
          </button>
          <span className="text-xs text-stone-500">
            {stepIndex + 1} / {steps.length}
          </span>
          {stepIndex < steps.length - 1 ? (
            <button onClick={next} className="empire-button text-sm">
              Next →
            </button>
          ) : (
            <button onClick={dismiss} className="empire-button text-sm border-empire-gold bg-empire-panel-light">
              {step.actionLabel || 'Begin Your Reign'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function needsOnboarding(): boolean {
  try {
    return !localStorage.getItem(ONBOARDING_KEY);
  } catch {
    return true;
  }
}