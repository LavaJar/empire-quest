import { useState, type CSSProperties } from 'react';
import kingdoms from '../../data/kingdoms';
import type { KingdomDef } from '../types';
import { useGameStore } from '../store/gameStore';
import { soundManager } from '../sound/SoundManager';

const formatNumber = (value: number) => value.toLocaleString();
const governmentLabel = (government: KingdomDef['government']) => government[0].toUpperCase() + government.slice(1);

function KingdomCard({ kingdom, selected, onSelect }: { kingdom: KingdomDef; selected: boolean; onSelect: () => void }) {
  const gold = kingdom.startingResources.gold ?? 0;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`kingdom-card ${selected ? 'kingdom-card--selected' : ''}`}
      style={{ '--kingdom-color': kingdom.colorLight, '--kingdom-dark': kingdom.colorDark } as CSSProperties}
    >
      <div className="kingdom-card__topline"><span className="kingdom-card__swatch" /><span>{governmentLabel(kingdom.government)}</span>{selected && <b>Chosen</b>}</div>
      <h2 className="empire-heading">{kingdom.name}</h2>
      <p className="kingdom-card__ruler">{kingdom.rulerName} <span>· {kingdom.capital}</span></p>
      <p className="kingdom-card__description">{kingdom.description}</p>
      <div className="kingdom-card__stats">
        <span><small>Population</small>{formatNumber(kingdom.startingPopulation)}</span>
        <span><small>Starting gold</small>{formatNumber(gold)} <em>◈</em></span>
        <span><small>Loyalty</small>70–89%</span>
        <span><small>Stability</small>60–84%</span>
      </div>
      <div className="kingdom-card__resources" aria-label="Starting resources">
        {Object.entries(kingdom.startingResources).filter(([id]) => id !== 'gold').slice(0, 4).map(([id, amount]) => <span key={id}>{id.replace(/_/g, ' ')} <b>{formatNumber(amount)}</b></span>)}
      </div>
      <div className="kingdom-card__traits">
        {kingdom.traits.map(trait => <span key={trait.id} title={trait.description}>✦ {trait.name}</span>)}
      </div>
    </button>
  );
}

export default function KingdomSelection() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const startGame = useGameStore(s => s.startGame);
  const setGameState = useGameStore(s => s.setGameState);

  const beginReign = () => {
    if (!selectedId) return;
    // The simulation contains all realms; this determines the realm commanded by the player.
    startGame({}, selectedId);
    setGameState('playing');
    // Start music on user interaction (browser autoplay policy requires user gesture)
    soundManager.startPlaylist();
  };

  return (
    <main className="kingdom-selection">
      <div className="kingdom-selection__glow" aria-hidden="true" />
      <header className="kingdom-selection__header screen-enter">
        <button className="empire-button kingdom-back" onClick={() => setGameState('title')}>← Back</button>
        <div>
          <p className="title-kicker">A Crown, A Burden, A Legacy</p>
          <h1 className="empire-heading">Choose Your Kingdom</h1>
          <p>Each realm offers a distinct path to power. Select the crown you will bear.</p>
        </div>
      </header>

      <section className="kingdom-grid screen-enter" aria-label="Available kingdoms">
        {kingdoms.map(kingdom => <KingdomCard key={kingdom.id} kingdom={kingdom} selected={kingdom.id === selectedId} onSelect={() => setSelectedId(kingdom.id)} />)}
      </section>

      <footer className="kingdom-selection__footer screen-enter">
        <div>{selectedId ? <><b>{kingdoms.find(k => k.id === selectedId)?.name}</b> awaits your command.</> : 'Select a kingdom to begin your reign.'}</div>
        <button className="title-button title-button--primary kingdom-begin" disabled={!selectedId} onClick={beginReign}>
          <span>Begin Your Reign</span><small>{selectedId ? 'The realm is yours to shape' : 'Choose a kingdom above'}</small>
        </button>
      </footer>
    </main>
  );
}
