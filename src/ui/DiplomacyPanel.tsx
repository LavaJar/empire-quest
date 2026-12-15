import { useState } from 'react';
import { useGameStore } from '../store/gameStore';

export default function DiplomacyPanel() {
  const sim = useGameStore(s => s.simulation);
  const selectedKingdom = useGameStore(s => s.ui.selectedKingdom);
  const proposeTrade = useGameStore(s => s.proposeTradeAction);
  const acceptTrade = useGameStore(s => s.acceptTradeAction);
  const rejectTrade = useGameStore(s => s.rejectTradeAction);

  const [tradeTarget, setTradeTarget] = useState('');
  const [givesResource, setGivesResource] = useState('grain');
  const [givesAmount, setGivesAmount] = useState(100);
  const [receivesResource, setReceivesResource] = useState('gold');
  const [receivesAmount, setReceivesAmount] = useState(50);

  const kingdom = sim.kingdoms[selectedKingdom];
  if (!kingdom) return null;

  const otherKingdoms = Object.values(sim.kingdoms).filter(k => k.def.id !== selectedKingdom);

  const handlePropose = () => {
    if (!tradeTarget) return;
    proposeTrade(
      selectedKingdom,
      tradeTarget,
      [{ resourceId: givesResource, amount: givesAmount }],
      [{ resourceId: receivesResource, amount: receivesAmount }],
      { frequency: 'one_time' }
    );
    setTradeTarget('');
  };

  return (
    <section className="empire-panel max-h-full overflow-y-auto p-3">
      <h2 className="empire-heading text-sm text-empire-gold">🤝 Diplomacy & Trade</h2>

      {/* Relations */}
      <h3 className="mt-3 text-xs text-empire-gold-light">Relations</h3>
      <div className="mt-2 space-y-2">
        {otherKingdoms.map(other => {
          const relKey = [selectedKingdom, other.def.id].sort().join('_');
          const rel = sim.diplomaticRelations[relKey];
          const trust = rel?.trust ?? 50;
          const trustColor = trust > 70 ? 'text-green-400' : trust > 40 ? 'text-amber-400' : 'text-red-400';

          return (
            <div key={other.def.id} className="text-xs">
              <div className="flex justify-between">
                <span style={{ color: other.def.colorLight }}>{other.def.name}</span>
                <span className={trustColor}>{Math.round(trust)}% trust</span>
              </div>
              <div className="stat-meter mt-1">
                <span style={{ width: `${trust}%`, backgroundColor: trust > 70 ? '#4CAF50' : trust > 40 ? '#FFC107' : '#F44336' }} />
              </div>
              {rel?.pacts && rel.pacts.length > 0 && (
                <p className="text-stone-500 mt-0.5">{rel.pacts.length} active pact(s)</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Trade Proposal */}
      <h3 className="mt-4 text-xs text-empire-gold-light">Propose Trade</h3>
      <div className="mt-2 space-y-1">
        <select
          value={tradeTarget}
          onChange={e => setTradeTarget(e.target.value)}
          className="w-full bg-empire-dark text-xs px-1 rounded border border-empire-border"
        >
          <option value="">Select kingdom...</option>
          {otherKingdoms.map(k => (
            <option key={k.def.id} value={k.def.id}>{k.def.name}</option>
          ))}
        </select>

        <div className="flex gap-1 items-center text-xs">
          <span>You offer:</span>
          <select
            value={givesResource}
            onChange={e => setGivesResource(e.target.value)}
            className="flex-1 bg-empire-dark px-1 rounded border border-empire-border"
          >
            {Object.keys(kingdom.resources).filter(r => (kingdom.resources[r] || 0) > 0).map(r => (
              <option key={r} value={r}>{r} ({Math.round(kingdom.resources[r])})</option>
            ))}
          </select>
          <input
            type="number"
            value={givesAmount}
            onChange={e => setGivesAmount(Math.max(1, Number(e.target.value)))}
            className="w-16 bg-empire-dark px-1 rounded border border-empire-border"
            min="1"
          />
        </div>

        <div className="flex gap-1 items-center text-xs">
          <span>You receive:</span>
          <select
            value={receivesResource}
            onChange={e => setReceivesResource(e.target.value)}
            className="flex-1 bg-empire-dark px-1 rounded border border-empire-border"
          >
            {['gold', 'grain', 'bread', 'timber', 'stone', 'iron_bars', 'weapons', 'armor', 'medicine', 'cloth', 'horses', 'wagons'].map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <input
            type="number"
            value={receivesAmount}
            onChange={e => setReceivesAmount(Math.max(1, Number(e.target.value)))}
            className="w-16 bg-empire-dark px-1 rounded border border-empire-border"
            min="1"
          />
        </div>

        <button
          className="empire-button w-full text-xs mt-1"
          onClick={handlePropose}
          disabled={!tradeTarget}
        >
          Send Trade Proposal
        </button>
      </div>

      {/* Active Deals */}
      <h3 className="mt-4 text-xs text-empire-gold-light">Active Trade Deals</h3>
      <p className="text-xs text-stone-500 mt-1">Trade deals appear here when established.</p>
    </section>
  );
}