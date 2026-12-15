import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { classMap } from '../../data/classes';
import classes from '../../data/classes';

export default function BuildingsPanel() {
  const sim = useGameStore(s => s.simulation);
  const id = useGameStore(s => s.ui.selectedKingdom);
  const selectFeature = useGameStore(s => s.selectFeature);
  const assignWorkforce = useGameStore(s => s.assignWorkforce);
  const kingdom = sim.kingdoms[id];

  if (!kingdom) return null;

  const totalWorkforce = Object.values(kingdom.workforce).reduce((sum, c) => sum + c, 0);
  const availableWorkers = Math.max(0, Math.floor(kingdom.population * 0.4) - totalWorkforce);

  const [selectedClass, setSelectedClass] = useState('farmer');
  const [assignCount, setAssignCount] = useState(10);

  const handleAssign = () => {
    assignWorkforce(id, selectedClass, assignCount);
  };

  const productionClasses = classes.filter(c => !c.isMilitary && !c.isSupport);
  const supportClasses = classes.filter(c => c.isSupport);

  return (
    <section className="empire-panel max-h-full overflow-y-auto p-3">
      <h2 className="empire-heading text-sm text-empire-gold">🏗️ Settlements & Workforce</h2>

      {/* Workforce Overview */}
      <h3 className="mt-3 text-xs text-empire-gold-light">Workforce</h3>
      <p className="text-xs text-stone-400">
        Assigned: {totalWorkforce.toLocaleString()} · Available: {availableWorkers.toLocaleString()} · Max: {Math.floor(kingdom.population * 0.4).toLocaleString()}
      </p>

      {/* Current Assignments */}
      <div className="mt-2 space-y-1">
        {Object.entries(kingdom.workforce)
          .filter(([_, count]) => count > 0)
          .sort((a, b) => b[1] - a[1])
          .map(([classId, count]) => {
            const cls = classMap[classId];
            if (!cls) return null;
            return (
              <div key={classId} className="flex justify-between text-xs">
                <span>{cls.icon} {cls.name}</span>
                <b>{count}</b>
              </div>
            );
          })}
      </div>

      {/* Assign Workers */}
      <h3 className="mt-3 text-xs text-empire-gold-light">Assign Workers</h3>
      <div className="mt-1 flex gap-1">
        <select
          value={selectedClass}
          onChange={e => setSelectedClass(e.target.value)}
          className="flex-1 bg-empire-dark text-xs px-1 rounded border border-empire-border"
        >
          {productionClasses.map(cls => (
            <option key={cls.id} value={cls.id}>{cls.icon} {cls.name}</option>
          ))}
        </select>
        <input
          type="number"
          value={assignCount}
          onChange={e => setAssignCount(Math.max(1, Number(e.target.value)))}
          className="w-16 bg-empire-dark text-xs px-1 rounded border border-empire-border"
          min="1"
          max={availableWorkers}
        />
        <button
          className="empire-button text-xs"
          onClick={handleAssign}
          disabled={assignCount > availableWorkers}
        >
          Assign
        </button>
      </div>

      {/* Quick Assign Buttons */}
      <div className="mt-2 grid grid-cols-3 gap-1">
        {['farmer', 'fisher', 'miner', 'lumber_worker', 'blacksmith', 'merchant'].map(clsId => {
          const cls = classMap[clsId];
          if (!cls) return null;
          const current = kingdom.workforce[clsId] || 0;
          return (
            <button
              key={clsId}
              onClick={() => { setSelectedClass(clsId); setAssignCount(10); }}
              className="text-xs px-1 py-0.5 bg-empire-darker rounded hover:bg-empire-dark border border-empire-border flex justify-between"
            >
              <span>{cls.icon} {cls.name}</span>
              <span className="text-stone-400">{current}</span>
            </button>
          );
        })}
      </div>

      {/* Buildings */}
      <h3 className="mt-3 text-xs text-empire-gold-light">Buildings</h3>
      <div className="mt-2 space-y-1">
        {kingdom.buildings.length === 0 ? (
          <p className="text-xs text-stone-500">No buildings yet. Select a feature on the map to construct.</p>
        ) : (
          kingdom.buildings.map(b => (
            <div
              key={b.id}
              className="flex justify-between text-xs cursor-pointer hover:bg-empire-darker px-1 rounded"
              onClick={() => selectFeature(b.id)}
            >
              <span>{b.underConstruction ? '🔨' : '🏛️'} {b.name}</span>
              <span className="text-stone-400">
                {b.underConstruction ? `${Math.round(b.constructionProgress)}%` : `Lv.${b.level}`}
              </span>
            </div>
          ))
        )}
      </div>

      {/* Resources */}
      <h3 className="mt-3 text-xs text-empire-gold-light">Resources</h3>
      <div className="mt-1 grid grid-cols-2 gap-1 text-xs">
        {Object.entries(kingdom.resources)
          .filter(([_, amount]) => amount > 0)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12)
          .map(([resourceId, amount]) => {
            const def = Object.values(classMap).find(c => c.effects.some(e => e.target === resourceId));
            return (
              <span key={resourceId}>
                {resourceId}: <b>{Math.round(amount).toLocaleString()}</b>
              </span>
            );
          })}
      </div>
    </section>
  );
}