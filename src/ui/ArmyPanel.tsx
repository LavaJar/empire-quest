import { useState } from 'react';
import classes, { classMap } from '../../data/classes';
import { useGameStore } from '../store/gameStore';

const Meter = ({ name, value }: { name: string; value: number }) => (
  <div>
    <div className="flex justify-between text-xs">
      <span>{name}</span>
      <b>{Math.round(value)}%</b>
    </div>
    <div className="stat-meter">
      <span style={{ width: `${value}%` }} />
    </div>
  </div>
);

interface ArmyDraftUnit {
  classId: string;
  count: number;
}

export default function ArmyPanel() {
  const sim = useGameStore(s => s.simulation);
  const selected = useGameStore(s => s.ui.selectedArmy);
  const createArmy = useGameStore(s => s.createArmy);
  const moveArmyTo = useGameStore(s => s.moveArmyTo);
  const cancelArmyOrder = useGameStore(s => s.cancelArmyOrderAction);
  const army = selected ? sim.armies[selected] : undefined;

  // Army creation state
  const [draftUnits, setDraftUnits] = useState<ArmyDraftUnit[]>([
    { classId: 'infantry', count: 50 },
  ]);
  const [armyName, setArmyName] = useState('');
  const [wagons, setWagons] = useState(5);
  const [horses, setHorses] = useState(0);

  // Movement state
  const [target, setTarget] = useState('');
  const [orderType, setOrderType] = useState<'move' | 'march' | 'forced_march'>('move');

  if (!army) {
    // Army creation panel
    const totalPersonnel = draftUnits.reduce((sum, u) => sum + u.count, 0);
    const soldiers = draftUnits.filter(u => classMap[u.classId]?.isMilitary).reduce((sum, u) => sum + u.count, 0);
    const support = draftUnits.filter(u => classMap[u.classId]?.isSupport).reduce((sum, u) => sum + u.count, 0);

    const addUnit = (classId: string) => {
      setDraftUnits(prev => {
        const existing = prev.find(u => u.classId === classId);
        if (existing) {
          return prev.map(u => u.classId === classId ? { ...u, count: u.count + 10 } : u);
        }
        return [...prev, { classId, count: 10 }];
      });
    };

    const removeUnit = (classId: string) => {
      setDraftUnits(prev => {
        const existing = prev.find(u => u.classId === classId);
        if (existing && existing.count <= 10) {
          return prev.filter(u => u.classId !== classId);
        }
        return prev.map(u => u.classId === classId ? { ...u, count: Math.max(0, u.count - 10) } : u).filter(u => u.count > 0);
      });
    };

    const handleCreate = () => {
      if (!armyName.trim()) return;
      const kingdomId = useGameStore(s => s.ui.selectedKingdom);
      const capital = Object.values(sim.mapFeatures).find(f => f.kingdomId === kingdomId && f.type === 'city');
      const position = capital?.position || { x: 630, y: 1030 };

      const result = createArmy(
        `army_${Date.now()}`,
        armyName,
        kingdomId,
        position,
        draftUnits,
        { initialFoodDays: 30, initialWaterDays: 15, wagons, horses }
      );

      if (result.success) {
        setArmyName('');
        setDraftUnits([{ classId: 'infantry', count: 50 }]);
      }
    };

    return (
      <section className="empire-panel max-h-full overflow-y-auto p-3">
        <h2 className="empire-heading text-sm text-empire-gold">⚔ Army Recruitment</h2>
        <p className="mt-2 text-xs text-stone-400">
          Armies require soldiers AND support staff. Cooks, medics, wagon drivers, scouts, and quartermasters determine campaign success.
        </p>

        {/* Army Name */}
        <div className="mt-3">
          <label className="block text-xs text-empire-gold-light">Army Name</label>
          <input
            type="text"
            value={armyName}
            onChange={e => setArmyName(e.target.value)}
            placeholder="e.g., Northern Levy"
            className="w-full bg-empire-dark border border-empire-border rounded px-2 py-1 text-sm"
          />
        </div>

        {/* Composition */}
        <h3 className="mt-3 text-xs text-empire-gold-light">Composition · {totalPersonnel} personnel ({soldiers} combat, {support} support)</h3>

        <div className="mt-2 space-y-1 max-h-40 overflow-y-auto">
          {draftUnits.map(unit => {
            const cls = classMap[unit.classId];
            if (!cls) return null;
            return (
              <div key={unit.classId} className="flex items-center justify-between text-xs">
                <span>{cls.icon} {cls.name}</span>
                <div className="flex items-center gap-1">
                  <button onClick={() => removeUnit(unit.classId)} className="px-1 bg-empire-darker rounded">-</button>
                  <b>{unit.count}</b>
                  <button onClick={() => addUnit(unit.classId)} className="px-1 bg-empire-darker rounded">+</button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Units */}
        <div className="mt-2 grid grid-cols-2 gap-1">
          {classes.filter(c => c.isMilitary || c.isSupport).map(cls => (
            <button
              key={cls.id}
              onClick={() => addUnit(cls.id)}
              className="text-xs px-1 py-0.5 bg-empire-darker rounded hover:bg-empire-dark border border-empire-border"
            >
              +{cls.icon} {cls.name}
            </button>
          ))}
        </div>

        {/* Logistics */}
        <h3 className="mt-3 text-xs text-empire-gold-light">Logistics</h3>
        <div className="mt-1 grid grid-cols-2 gap-2 text-xs">
          <label>
            🛒 Wagons: <input type="number" value={wagons} onChange={e => setWagons(Number(e.target.value))} className="w-16 bg-empire-dark px-1 rounded" min="0" />
          </label>
          <label>
            🐴 Horses: <input type="number" value={horses} onChange={e => setHorses(Number(e.target.value))} className="w-16 bg-empire-dark px-1 rounded" min="0" />
          </label>
        </div>

        {/* Support Staff Warning */}
        {soldiers > 0 && support === 0 && (
          <p className="mt-2 text-xs text-red-400">
            ⚠ No support staff! Army will starve and lose morale rapidly.
          </p>
        )}

        <button
          className="empire-button mt-3 w-full"
          onClick={handleCreate}
          disabled={!armyName.trim() || totalPersonnel === 0}
        >
          Raise Army ({totalPersonnel} personnel)
        </button>
      </section>
    );
  }

  // Selected army panel
  const soldiers = army.composition.reduce((n, c) => n + c.count, 0);
  const support = army.composition.filter(c => classMap[c.classId]?.isSupport).reduce((n, c) => n + c.count, 0);
  const needed = Math.ceil(soldiers / 15);
  const destination = target && sim.mapFeatures[target];
  const eta = destination
    ? Math.ceil(Math.hypot(destination.position.x - army.position.x, destination.position.y - army.position.y) / Math.max(0.1, army.movementSpeed))
    : 0;

  const handleMove = () => {
    if (!destination) return;
    const result = moveArmyTo(army.id, destination.position, orderType);
    if (result.success && result.warnings) {
      // Warnings are shown in alerts
    }
    setTarget('');
  };

  return (
    <section className="empire-panel max-h-full overflow-y-auto p-3">
      <h2 className="empire-heading text-sm text-empire-gold">⚔ {army.name}</h2>
      <p className="text-xs text-stone-400">
        {army.currentOrder} · ({Math.round(army.position.x)}, {Math.round(army.position.y)})
        {army.currentOrder === 'moving' && ` · ETA: ${Math.ceil(eta / 24)}d`}
      </p>

      {/* Composition */}
      <h3 className="mt-3 text-xs text-empire-gold-light">Composition · {soldiers + support} personnel</h3>
      {army.composition.map(c => (
        <div className="flex justify-between text-xs" key={c.classId}>
          <span>{classMap[c.classId]?.icon} {classMap[c.classId]?.name ?? c.classId}</span>
          <b>{c.count}</b>
        </div>
      ))}

      {/* Campaign Condition */}
      <h3 className="mt-3 text-xs text-empire-gold-light">Campaign Condition</h3>
      <div className="space-y-1">
        <Meter name="Morale" value={army.morale} />
        <Meter name="Rest" value={100 - army.fatigue} />
        <Meter name="Combat Readiness" value={army.combatReadiness} />
        <Meter name="Equipment" value={army.equipmentCondition} />
      </div>

      {/* Supplies */}
      <h3 className="mt-3 text-xs text-empire-gold-light">Supplies</h3>
      <div className="mt-1 grid grid-cols-2 gap-1 text-xs">
        <span>🍞 Food: <b>{Math.round(army.supplies.food)}</b></span>
        <span>💧 Water: <b>{Math.round(army.supplies.water)}</b></span>
        <span>💊 Medicine: <b>{Math.round(army.supplies.medicine)}</b></span>
        <span>🔧 Repair: <b>{Math.round(army.supplies.repairMaterials)}</b></span>
        <span>Supply: <b>{Math.round(army.supplyDaysRemaining)} days</b></span>
        <span>🛒 {army.wagons} · 🐴 {army.horses}</span>
        <span>Speed: <b>{army.movementSpeed.toFixed(1)}</b></span>
        <span>Weather: <b>{sim.weather.movementModifier.toFixed(1)}×</b></span>
      </div>

      {/* Support Staff Status */}
      <p className="mt-2 text-xs text-stone-400">
        Support: {support}/{needed} recommended · Comms: {army.communicationStatus} · Intel: {Math.round(army.intelligenceQuality)}%
      </p>

      {/* Flags */}
      {army.flags.length > 0 && (
        <p className="mt-1 text-xs text-amber-400">
          ⚠ {army.flags.join(', ')}
        </p>
      )}

      {/* Movement */}
      <h3 className="mt-3 text-xs text-empire-gold-light">Movement Orders</h3>
      <div className="mt-1 flex gap-1">
        <select
          value={target}
          onChange={e => setTarget(e.target.value)}
          className="min-w-0 flex-1 bg-empire-dark text-xs px-1 rounded border border-empire-border"
        >
          <option value="">Choose destination</option>
          {Object.values(sim.mapFeatures).map(f => (
            <option value={f.id} key={f.id}>{f.name}</option>
          ))}
        </select>
      </div>

      <div className="mt-1 flex gap-1">
        <select
          value={orderType}
          onChange={e => setOrderType(e.target.value as typeof orderType)}
          className="flex-1 bg-empire-dark text-xs px-1 rounded border border-empire-border"
        >
          <option value="move">Normal March</option>
          <option value="march">Forced March (faster, more fatigue)</option>
          <option value="forced_march">Double-Time (fastest, exhausting)</option>
        </select>
      </div>

      <div className="mt-1 flex gap-1">
        <button
          className="empire-button flex-1 text-xs"
          onClick={handleMove}
          disabled={!target || army.currentOrder === 'moving'}
        >
          {destination ? `Send · ${Math.ceil(eta / 24)}d` : 'Send'}
        </button>
        {army.currentOrder === 'moving' && (
          <button
            className="empire-button text-xs bg-red-900 hover:bg-red-800"
            onClick={() => cancelArmyOrder(army.id)}
          >
            Cancel
          </button>
        )}
      </div>

      {destination && (
        <p className="mt-1 text-xs text-stone-500">
          Distance: {Math.round(Math.hypot(destination.position.x - army.position.x, destination.position.y - army.position.y))} units
        </p>
      )}
    </section>
  );
}