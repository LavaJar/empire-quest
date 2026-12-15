import { createInitialState, simulationTick } from './src/simulation/engine.ts';
import { createArmyFactory, moveArmy } from './src/simulation/army.ts';

const state = createInitialState();
const army = createArmyFactory(state, 'probe', 'Probe', 'verdant_realm', { x: 630, y: 1030 }, [{ classId: 'infantry', count: 100 }]);
console.log('initial food:', army.supplies.food, 'water:', army.supplies.water, 'fatigue:', army.fatigue, 'order:', army.currentOrder);
const res = moveArmy(state, army.id, { x: 800, y: 900 });
console.log('moveArmy result path length:', res ? res.path.length : 'NULL');
console.log('after moveArmy order:', state.armies['probe'].currentOrder, 'path len:', state.armies['probe'].path.length, 'speed:', state.armies['probe'].movementSpeed);
let s = state;
for (let i = 0; i < 24; i++) s = simulationTick(s);
const a = s.armies['probe'];
console.log('after 24 ticks food:', a.supplies.food, 'water:', a.supplies.water, 'fatigue:', a.fatigue, 'order:', a.currentOrder, 'pos:', a.position);
