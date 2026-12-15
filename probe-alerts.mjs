import { createInitialState, simulationTick, resetAlertTracker } from './src/simulation/engine.ts';

resetAlertTracker();
const state = createInitialState({ seed: 42, speed: 'normal' });
const kingdom = Object.values(state.kingdoms)[0];
kingdom.resources.grain = 0; kingdom.resources.bread = 0; kingdom.resources.fish = 0; kingdom.resources.preserved_fish = 0;

let s = state;
for (let i = 0; i < 60; i++) s = simulationTick(s);

const kid = Object.keys(s.kingdoms)[0];
const foodAlerts = s.alerts.filter(a => a.type === 'food_shortage' && a.kingdomId === kid);
console.log('kingdom', kid, 'food_shortage alerts in 60 ticks:', foodAlerts.length);
foodAlerts.forEach(a => console.log('  tick', a.tick, a.id, a.priority));
console.log('total alerts:', s.alerts.length);

// Now the cap test
resetAlertTracker();
let s2 = createInitialState({ seed: 42, speed: 'normal' });
Object.values(s2.kingdoms).forEach(k => { k.resources.grain=0;k.resources.bread=0;k.resources.fish=0;k.resources.preserved_fish=0;k.resources.fresh_water=0; });
s2 = simulationTick(s2);
const thisTick = s2.alerts.filter(a => a.tick === s2.tick);
console.log('CAP TEST — alerts on the single tick:', thisTick.length);
thisTick.forEach(a => console.log('  ', a.type, a.priority));