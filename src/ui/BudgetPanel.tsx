import { useMemo, useState } from 'react';
import { useGameStore } from '../store/gameStore';

interface BudgetCategory {
  key: string;
  label: string;
  icon: string;
  color: string;
}

const categories: BudgetCategory[] = [
  { key: 'militarySpending', label: 'Army', icon: '⚔️', color: 'text-red-400' },
  { key: 'educationSpending', label: 'Education', icon: '📚', color: 'text-blue-400' },
  { key: 'agriculturalInvestment', label: 'Farming', icon: '🌾', color: 'text-green-400' },
  { key: 'infrastructureSpending', label: 'Infrastructure', icon: '🏗️', color: 'text-amber-400' },
  { key: 'healthcareSpending', label: 'Health', icon: '🏥', color: 'text-pink-400' },
  { key: 'tradeOpenness', label: 'Trade', icon: '⚖️', color: 'text-cyan-400' },
  { key: 'borderSecurity', label: 'Border Security', icon: '🛡️', color: 'text-orange-400' },
  { key: 'merchantFreedom', label: 'Merchant Freedom', icon: '🧳', color: 'text-purple-400' },
];

export default function BudgetPanel() {
  const sim = useGameStore(s => s.simulation);
  const id = useGameStore(s => s.ui.selectedKingdom);
  const setPolicy = useGameStore(s => s.setPolicyAction);
  const kingdom = sim.kingdoms[id];
  const policies = sim.nationalPolicies[id];

  if (!kingdom || !policies) return null;

  // Total daily income for context
  const dailyIncome = kingdom.dailyIncome || 50;
  const dailyExpense = kingdom.dailyExpense || 0;
  const netIncome = dailyIncome - dailyExpense;

  return (
    <section className="empire-panel flex flex-col overflow-hidden">
      {/* Header */}
      <header className="border-b border-empire-border px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="empire-heading text-sm font-bold text-empire-gold">
            📊 Kingdom Budget
          </h2>
          <span className="text-[10px] text-stone-500">
            {sim.year}.{String(sim.day).padStart(2, '0')}
          </span>
        </div>

        {/* Income summary */}
        <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
          <div>
            <span className="text-stone-500">Income</span>
            <div className="text-emerald-400 tabular-nums">+{Math.round(dailyIncome)}/day</div>
          </div>
          <div>
            <span className="text-stone-500">Expense</span>
            <div className="text-red-400 tabular-nums">-{Math.round(dailyExpense)}/day</div>
          </div>
          <div>
            <span className="text-stone-500">Net</span>
            <div className={`tabular-nums ${netIncome >= 0 ? 'text-empire-gold' : 'text-red-400'}`}>
              {netIncome >= 0 ? '+' : ''}{Math.round(netIncome)}/day
            </div>
          </div>
        </div>
      </header>

      {/* Budget sliders */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {categories.map(cat => {
          const value = (policies as any)[cat.key] ?? 50;
          return (
            <div key={cat.key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5">
                  <span>{cat.icon}</span>
                  <span className="text-stone-300">{cat.label}</span>
                </span>
                <span className={`tabular-nums font-medium ${cat.color}`}>
                  {value}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={value}
                onChange={e => {
                  const val = Number(e.target.value);
                  setPolicy(id, cat.key as any, val);
                }}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-stone-700 accent-empire-gold"
              />
            </div>
          );
        })}

        {/* Tax rate */}
        <div className="border-t border-empire-border pt-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-stone-300">💎 Tax Rate</span>
          </div>
          <div className="flex gap-1">
            {(['low', 'moderate', 'high'] as const).map(rate => {
              const isActive = policies.taxRate === rate;
              return (
                <button
                  key={rate}
                  onClick={() => setPolicy(id, 'taxRate' as any, rate)}
                  className={`flex-1 rounded py-1.5 text-xs font-medium transition ${
                    isActive
                      ? 'bg-empire-gold/20 text-empire-gold border border-empire-gold'
                      : 'border border-empire-border/50 text-stone-500 hover:text-stone-300'
                  }`}
                >
                  {rate.charAt(0).toUpperCase() + rate.slice(1)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Conscription level */}
        <div className="border-t border-empire-border pt-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-stone-300">🪖 Conscription</span>
            <span className="tabular-nums text-stone-400">
              {policies.conscriptionLevel}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={policies.conscriptionLevel}
            onChange={e => {
              const val = Number(e.target.value);
              setPolicy(id, 'conscriptionLevel' as any, val);
            }}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-stone-700 accent-empire-gold"
          />
        </div>
      </div>
    </section>
  );
}