#!/usr/bin/env node
// Simple test harness for Empire Quest simulation modules
// Run with: node tests/run-tests.mjs

import { createInitialState, simulationTick } from '../src/simulation/engine.js';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${message}`);
  } else {
    failed++;
    console.error(`  ✗ ${message}`);
  }
}

function describe(name, fn) {
  console.log(`\n${name}`);
  fn();
}

function it(name, fn) {
  try {
    fn();
  } catch (e) {
    failed++;
    console.error(`  ✗ ${name}: ${e.message}`);
  }
}

// --- Tests ---

describe('Time Advancement', () => {
  it('starts at day 1, hour 6, season 0, year 1', () => {
    const state = createInitialState();
    assert(state.day === 1, 'day starts at 1');
    assert(state.hour === 6, 'hour starts at 6');
    assert(state.season === 0, 'season starts at 0');
    assert(state.year === 1, 'year starts at 1');
  });

  it('advances hours correctly', () => {
    let state = createInitialState();
    const s1 = simulationTick(state);
    assert(s1.hour === 7, 'hour advances to 7');
    assert(s1.day === 1, 'day stays at 1');
  });

  it('wraps hour from 23 to 0 and advances day', () => {
    let state = createInitialState();
    for (let i = 0; i < 17; i++) state = simulationTick(state);
    assert(state.hour === 23, 'hour is 23');
    const next = simulationTick(state);
    assert(next.hour === 0, 'hour wraps to 0');
    assert(next.day === 2, 'day advances to 2');
  });

  it('respects paused speed', () => {
    const state = createInitialState();
    const paused = { ...state, speed: 'paused' };
    const next = simulationTick(paused);
    assert(next.tick === 0, 'tick stays at 0 when paused');
  });

  it('advances multiple ticks at fast speed', () => {
    const state = createInitialState();
    const fast = { ...state, speed: 'fast' };
    const next = simulationTick(fast);
    assert(next.tick === 3, 'tick advances by 3 at fast speed');
  });

  it('advances multiple ticks at very_fast speed', () => {
    const state = createInitialState();
    const vf = { ...state, speed: 'very_fast' };
    const next = simulationTick(vf);
    assert(next.tick === 10, 'tick advances by 10 at very_fast speed');
  });
});

describe('Simulation State', () => {
  it('creates initial state with kingdoms', () => {
    const state = createInitialState();
    assert(Object.keys(state.kingdoms).length === 6, 'has 6 kingdoms');
    assert(state.kingdoms['verdant_realm'] !== undefined, 'has verdant_realm');
    assert(state.kingdoms['azure_coast'] !== undefined, 'has azure_coast');
  });

  it('kingdoms have starting resources', () => {
    const state = createInitialState();
    const kingdom = state.kingdoms['verdant_realm'];
    assert(kingdom.resources.gold === 8000, 'gold starts at 8000');
    assert(kingdom.resources.grain === 15000, 'grain starts at 15000');
  });

  it('production generates resources', () => {
    let state = createInitialState();
    const grainBefore = state.kingdoms['verdant_realm'].resources.grain;
    for (let i = 0; i < 24; i++) state = simulationTick(state);
    const grainAfter = state.kingdoms['verdant_realm'].resources.grain;
    assert(grainAfter > grainBefore, 'grain increases after production');
  });

  it('consumption reduces food', () => {
    let state = createInitialState();
    const waterBefore = state.kingdoms['verdant_realm'].resources.fresh_water;
    for (let i = 0; i < 24; i++) state = simulationTick(state);
    const waterAfter = state.kingdoms['verdant_realm'].resources.fresh_water;
    assert(waterAfter < waterBefore, 'water decreases after consumption');
  });
});

// --- Summary ---
console.log(`\n${'='.repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);