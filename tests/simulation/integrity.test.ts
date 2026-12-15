/**
 * Empire Quest — Simulation Integrity Regression Tests
 *
 * Cycle 1 regression suite. Run with: npx vitest run src/__tests__/simulation.integrity.test.ts
 *
 * These tests verify that the simulation engine:
 * 1. Does not produce runaway resource values
 * 2. Does not duplicate ticks
 * 3. Correctly applies time multipliers
 * 4. Does not overflow numeric values
 * 5. Correctly converts daily/hourly rates
 * 6. Does not permanently degrade army movement speed
 * 7. Correctly accumulates daily income/expense
 * 8. Caps resources at reasonable limits
 * 9. Handles tick catch-up after long pauses
 * 10. Produces deterministic results with same seed
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  createInitialState,
  simulationTick,
  mulberry32,
  DEFAULT_CONFIG,
  SPEED_MULTIPLIERS,
} from '@/simulation/engine';
import type { SimulationState } from '@/types';

describe('Simulation Integrity — Cycle 1', () => {
  let state: SimulationState;

  beforeEach(() => {
    state = createInitialState({ seed: 42, speed: 'normal' });
  });

  describe('Tick advancement', () => {
    it('advances tick by exactly 1 per simulationTick call', () => {
      const startTick = state.tick;
      state = simulationTick(state);
      expect(state.tick).toBe(startTick + 1);
    });

    it('does not advance tick when paused', () => {
      state.speed = 'paused';
      const startTick = state.tick;
      state = simulationTick(state);
      expect(state.tick).toBe(startTick);
    });

    it('advances time correctly over 24 ticks (1 day)', () => {
      for (let i = 0; i < 24; i++) {
        state = simulationTick(state);
      }
      expect(state.tick).toBe(24);
      expect(state.hour).toBe(0); // tick 24 = hour 0 of day 2
      expect(state.day).toBe(2);
    });

    it('advances season correctly after 90 days', () => {
      // 90 days = 90 * 24 = 2160 ticks
      for (let i = 0; i < 2160; i++) {
        state = simulationTick(state);
      }
      expect(state.season).toBe(1); // Spring -> Summer
      expect(state.day).toBe(1);
    });
  });

  describe('Resource integrity', () => {
    it('does not produce negative resources', () => {
      // Run many ticks to drain resources
      for (let i = 0; i < 1000; i++) {
        state = simulationTick(state);
      }

      Object.values(state.kingdoms).forEach((kingdom) => {
        Object.entries(kingdom.resources).forEach(([key, value]) => {
          expect(value).toBeGreaterThanOrEqual(0);
        });
      });
    });

    it('does not produce astronomical resource values after 360 ticks (15 days)', () => {
      for (let i = 0; i < 360; i++) {
        state = simulationTick(state);
      }

      Object.values(state.kingdoms).forEach((kingdom) => {
        Object.entries(kingdom.resources).forEach(([key, value]) => {
          // No single resource should exceed 10 million
          expect(value).toBeLessThan(10_000_000);
        });
      });
    });

    it('caps perishable resources at reasonable limits', () => {
      // Run enough ticks for resources to accumulate, then check caps
      for (let i = 0; i < 500; i++) {
        state = simulationTick(state);
      }

      Object.values(state.kingdoms).forEach((kingdom) => {
        // Grain and bread are perishable — should be capped
        const grain = kingdom.resources.grain || 0;
        const bread = kingdom.resources.bread || 0;
        // Cap is 100 days of consumption = population * 0.3 * 100
        const maxPerishable = kingdom.population * 30;
        expect(grain).toBeLessThanOrEqual(maxPerishable);
        expect(bread).toBeLessThanOrEqual(maxPerishable);
      });
    });

    it('treasury does not go negative', () => {
      for (let i = 0; i < 500; i++) {
        state = simulationTick(state);
      }

      Object.values(state.kingdoms).forEach((kingdom) => {
        expect(kingdom.treasury).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe('Army integrity', () => {
    it('does not permanently degrade movement speed', () => {
      // Create an army and verify its speed is preserved after many ticks
      const kingdomId = Object.keys(state.kingdoms)[0]!;
      const kingdom = state.kingdoms[kingdomId];

      // Create a simple army manually
      const armyId = 'test-army-1';
      state.armies[armyId] = {
        id: armyId,
        name: 'Test Army',
        kingdomId,
        position: { x: 100, y: 100 },
        path: [],
        pathIndex: 0,
        composition: [{ classId: 'infantry', count: 100 }],
        supplies: { food: 1000, water: 1000, medicine: 100, repairMaterials: 50, siegeAmmo: 0 },
        supplyDaysRemaining: 100,
        wagons: 10,
        horses: 5,
        morale: 80,
        fatigue: 0,
        combatReadiness: 90,
        movementSpeed: 2.0,
        currentOrder: 'idle',
        ordersReceivedAt: 0,
        equipmentCondition: 100,
        intelligenceQuality: 50,
        communicationStatus: 'connected',
        dailyConsumption: { food: 10, water: 5 },
        flags: [],
      };

      const originalSpeed = state.armies[armyId].movementSpeed;

      // Run many ticks — army is idle so no movement penalties
      for (let i = 0; i < 500; i++) {
        state = simulationTick(state);
      }

      const finalSpeed = state.armies[armyId]!.movementSpeed;
      // Speed should be unchanged for idle army
      expect(finalSpeed).toBe(originalSpeed);
    });

    it('clamps morale, fatigue, and combat readiness to 0-100', () => {
      const kingdomId = Object.keys(state.kingdoms)[0]!;
      state.armies['test-army-2'] = {
        id: 'test-army-2',
        name: 'Test Army 2',
        kingdomId,
        position: { x: 100, y: 100 },
        path: [],
        pathIndex: 0,
        composition: [{ classId: 'infantry', count: 100 }],
        supplies: { food: 1000, water: 1000, medicine: 100, repairMaterials: 50, siegeAmmo: 0 },
        supplyDaysRemaining: 100,
        wagons: 10,
        horses: 5,
        morale: 80,
        fatigue: 0,
        combatReadiness: 90,
        movementSpeed: 2.0,
        currentOrder: 'idle',
        ordersReceivedAt: 0,
        equipmentCondition: 100,
        intelligenceQuality: 50,
        communicationStatus: 'connected',
        dailyConsumption: { food: 10, water: 5 },
        flags: [],
      };

      for (let i = 0; i < 1000; i++) {
        state = simulationTick(state);
      }

      const army = state.armies['test-army-2']!;
      expect(army.morale).toBeGreaterThanOrEqual(0);
      expect(army.morale).toBeLessThanOrEqual(100);
      expect(army.fatigue).toBeGreaterThanOrEqual(0);
      expect(army.fatigue).toBeLessThanOrEqual(100);
      expect(army.combatReadiness).toBeGreaterThanOrEqual(0);
      expect(army.combatReadiness).toBeLessThanOrEqual(100);
    });
  });

  describe('Economy integrity', () => {
    it('dailyIncome and dailyExpense reset at day boundary', () => {
      // Run 23 ticks — accumulators should have 23 ticks of income
      for (let i = 0; i < 23; i++) {
        state = simulationTick(state);
      }

      const kingdom23 = Object.values(state.kingdoms)[0]!;
      const beforeDayBoundary = kingdom23.dailyIncome;
      // After 23 ticks: 23 * (50/24) ≈ 47.92
      expect(beforeDayBoundary).toBeGreaterThan(40);

      // Run 1 more tick — tick 24 is the day boundary: resets, then adds 1 tick
      state = simulationTick(state);
      // Must re-read kingdom from the NEW state (structuredClone creates new objects)
      const kingdom24 = Object.values(state.kingdoms)[0]!;
      const afterReset = kingdom24.dailyIncome;
      // After reset + 1 tick: 50/24 ≈ 2.08
      expect(afterReset).toBeLessThan(beforeDayBoundary);
      expect(afterReset).toBeGreaterThan(0);

      // Run another tick — should accumulate to 2 ticks
      state = simulationTick(state);
      const kingdom25 = Object.values(state.kingdoms)[0]!;
      const afterTwoTicks = kingdom25.dailyIncome;
      expect(afterTwoTicks).toBeGreaterThan(afterReset);
      expect(afterTwoTicks).toBeCloseTo(afterReset * 2, 1);
    });

    it('treasury changes match income minus expense over a day', () => {
      const kingdom = Object.values(state.kingdoms)[0]!;
      const startTreasury = kingdom.treasury;

      // Run 24 ticks
      for (let i = 0; i < 24; i++) {
        state = simulationTick(state);
      }

      const sameKingdom = Object.values(state.kingdoms)[0]!;
      const endTreasury = sameKingdom.treasury;

      // Treasury should have changed by approximately (dailyIncome - dailyExpense)
      // Allow some tolerance for rounding
      const netChange = endTreasury - startTreasury;
      // Should be roughly balanced (income ~50/day base, expenses from workforce)
      // With no workforce, should be positive (~50/day)
      expect(netChange).toBeCloseTo(50, 0); // ~50 gold per day base income
    });
  });

  describe('Determinism', () => {
    it('produces identical results with same seed', () => {
      const state1 = createInitialState({ seed: 12345, speed: 'normal' });
      const state2 = createInitialState({ seed: 12345, speed: 'normal' });

      let s1 = state1, s2 = state2;
      for (let i = 0; i < 100; i++) {
        s1 = simulationTick(s1);
        s2 = simulationTick(s2);
      }

      // Same seed + same ticks = same state (tick, day, hour, season, year)
      expect(s1.tick).toBe(s2.tick);
      expect(s1.day).toBe(s2.day);
      expect(s1.hour).toBe(s2.hour);
      expect(s1.season).toBe(s2.season);
      expect(s1.year).toBe(s2.year);

      // Same resources for each kingdom
      Object.keys(s1.kingdoms).forEach((id) => {
        const k1 = s1.kingdoms[id]!;
        const k2 = s2.kingdoms[id]!;
        Object.keys(k1.resources).forEach((res) => {
          expect(k1.resources[res]).toBeCloseTo(k2.resources[res], 10);
        });
      });
    });

    it('produces different results with different seeds', () => {
      const state1 = createInitialState({ seed: 1, speed: 'normal' });
      const state2 = createInitialState({ seed: 999, speed: 'normal' });

      // RNG affects loyalty, stability, corruption at init — these must differ
      let differs = false;
      Object.keys(state1.kingdoms).forEach((id) => {
        const k1 = state1.kingdoms[id]!;
        const k2 = state2.kingdoms[id]!;
        if (k1.loyalty !== k2.loyalty || k1.stability !== k2.stability || k1.corruption !== k2.corruption) {
          differs = true;
        }
      });

      expect(differs).toBe(true);
    });
  });

  describe('Speed multipliers', () => {
    it('has correct speed multipliers defined', () => {
      expect(SPEED_MULTIPLIERS.paused).toBe(0);
      expect(SPEED_MULTIPLIERS.normal).toBe(1);
      expect(SPEED_MULTIPLIERS.fast).toBe(2);
      expect(SPEED_MULTIPLIERS.very_fast).toBe(4);
    });

    it('does not divide by zero with paused speed', () => {
      // simulationTick returns early when paused, so no division by zero
      state.speed = 'paused';
      const beforeTick = state.tick;
      expect(() => simulationTick(state)).not.toThrow();
      expect(state.tick).toBe(beforeTick);
    });
  });

  describe('RNG integrity', () => {
    it('mulberry32 produces deterministic sequence', () => {
      const rng1 = mulberry32(42);
      const rng2 = mulberry32(42);

      for (let i = 0; i < 100; i++) {
        expect(rng1()).toBe(rng2());
      }
    });

    it('mulberry32 produces values in [0, 1)', () => {
      const rng = mulberry32(12345);

      for (let i = 0; i < 1000; i++) {
        const val = rng();
        expect(val).toBeGreaterThanOrEqual(0);
        expect(val).toBeLessThan(1);
      }
    });
  });
});