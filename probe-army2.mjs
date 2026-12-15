import { createInitialState, simulationTick } from './src/simulation/engine.ts';
import { createArmyFactory, moveArmy } from './src/simulation/army.ts';

// With speed: 'normal' — does the engine work?
const state = createInitialState({ speed: 'normal' });
const army = createArmyFactory(state, 'probe', 'Probe', 'verdant_realm', { x: 630, y: 1030 }, [{ classId: 'infantry', count: 100 }]);
moveArmy(state, army.id, { x: 800, y: 900 });
let s = state;
for (let i = 0; i < 24; i++) s = simulationTick(s);
const a = s.armies['probe'];
console.log('WITH speed=normal — after 24 ticks:');
console.log('  food:', a.supplies.food, '(started 2400)');
console.log('  water:', a.supplies.water, '(started 1500)');
console.log('  fatigue:', a.fatigue);
console.log('  order:', a.currentOrder, 'pos:', a.position);