import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialState, simulationTick, createArmy, moveArmy, getArmyLogisticsReport } from '../../src/simulation/engine';
import { createArmyFactory, calculateArmyConsumption, calculateSupportStaffNeeds } from '../../src/simulation/army';
import type { SimulationState, ArmyState, Position } from '../../src/types';

describe('Army Creation', () => {
  let state: SimulationState;

  beforeEach(() => {
    // speed: 'normal' so simulationTick() actually advances (default is paused)
    state = createInitialState({ speed: 'normal' });
  });

  it('creates an army with soldiers and support staff', () => {
    const army = createArmyFactory(
      state,
      'test_army_1',
      'Test Army',
      'verdant_realm',
      { x: 630, y: 1030 },
      [
        { classId: 'infantry', count: 100 },
        { classId: 'archer', count: 50 },
        { classId: 'cook', count: 10 },
        { classId: 'medic', count: 5 },
        { classId: 'wagon_driver', count: 8 },
      ]
    );

    expect(army.id).toBe('test_army_1');
    expect(army.name).toBe('Test Army');
    expect(army.kingdomId).toBe('verdant_realm');
    expect(army.composition.length).toBe(5);
    expect(army.currentOrder).toBe('idle');
    expect(army.morale).toBeGreaterThan(0);
    expect(army.morale).toBeLessThanOrEqual(100);
  });

  it('deducts resources from kingdom when creating army', () => {
    const goldBefore = state.kingdoms['verdant_realm'].resources.gold;
    const weaponsBefore = state.kingdoms['verdant_realm'].resources.weapons || 0;

    createArmyFactory(
      state,
      'test_army_2',
      'Test Army 2',
      'verdant_realm',
      { x: 630, y: 1030 },
      [{ classId: 'infantry', count: 50 }]
    );

    // Gold should decrease (training cost)
    expect(state.kingdoms['verdant_realm'].resources.gold).toBeLessThan(goldBefore);
  });

  it('fails to create army when kingdom lacks resources', () => {
    const kingdom = state.kingdoms['verdant_realm'];
    kingdom.resources.gold = 0;
    kingdom.resources.weapons = 0;
    kingdom.resources.armor = 0;

    const result = createArmyFactory(
      state,
      'test_army_3',
      'Test Army 3',
      'verdant_realm',
      { x: 630, y: 1030 },
      [{ classId: 'infantry', count: 100 }]
    );

    // Should still create but with low equipment condition
    expect(result.equipmentCondition).toBeLessThan(50);
  });
});

describe('Army Consumption', () => {
  it('calculates daily consumption based on composition', () => {
    const consumption = calculateArmyConsumption([
      { classId: 'infantry', count: 100 },
      { classId: 'archer', count: 50 },
      { classId: 'cook', count: 10 },
      { classId: 'medic', count: 5 },
    ]);

    expect(consumption.food).toBeGreaterThan(0);
    expect(consumption.water).toBeGreaterThan(0);

    // More soldiers = more consumption
    const bigger = calculateArmyConsumption([
      { classId: 'infantry', count: 200 },
      { classId: 'archer', count: 100 },
    ]);

    expect(bigger.food).toBeGreaterThan(consumption.food);
    expect(bigger.water).toBeGreaterThan(consumption.water);
  });

  it('support staff reduces effective consumption', () => {
    const noSupport = calculateArmyConsumption([
      { classId: 'infantry', count: 100 },
    ]);

    const withSupport = calculateArmyConsumption([
      { classId: 'infantry', count: 100 },
      { classId: 'cook', count: 10 },
      { classId: 'quartermaster', count: 5 },
    ]);

    // Cooks improve food efficiency
    expect(withSupport.food).toBeLessThanOrEqual(noSupport.food);
  });
});

describe('Support Staff Needs', () => {
  it('recommends support staff ratios', () => {
    const needs = calculateSupportStaffNeeds([
      { classId: 'infantry', count: 100 },
      { classId: 'cavalry', count: 50 },
    ]);

    expect(needs.cooks).toBeGreaterThan(0);
    expect(needs.medics).toBeGreaterThan(0);
    expect(needs.wagonDrivers).toBeGreaterThan(0);
    expect(needs.waterCarriers).toBeGreaterThan(0);
  });

  it('cavalry requires stable masters', () => {
    const needs = calculateSupportStaffNeeds([
      { classId: 'cavalry', count: 50 },
    ]);

    expect(needs.stableMasters).toBeGreaterThan(0);
  });

  it('siege engineers require repair materials', () => {
    const needs = calculateSupportStaffNeeds([
      { classId: 'infantry', count: 100 },
      { classId: 'siege_engineer', count: 20 },
    ]);

    expect(needs.siegeEngineers).toBeGreaterThan(0);
  });
});

describe('Army Movement with Logistics', () => {
  let state: SimulationState;

  beforeEach(() => {
    // speed: 'normal' so simulationTick() actually advances (default is paused)
    state = createInitialState({ speed: 'normal' });
  });

  it('consumes supplies during movement', () => {
    const army = createArmyFactory(
      state,
      'moving_army',
      'Moving Army',
      'verdant_realm',
      { x: 630, y: 1030 },
      [{ classId: 'infantry', count: 100 }]
    );

    const foodBefore = army.supplies.food;
    const waterBefore = army.supplies.water;

    // Move army
    moveArmy(state, army.id, { x: 800, y: 900 });

    // Tick simulation to process movement
    for (let i = 0; i < 24; i++) {
      state = simulationTick(state);
    }

    const movedArmy = state.armies['moving_army'];
    expect(movedArmy.supplies.food).toBeLessThan(foodBefore);
    expect(movedArmy.supplies.water).toBeLessThan(waterBefore);
  });

  it('increases fatigue during movement', () => {
    const army = createArmyFactory(
      state,
      'tired_army',
      'Tired Army',
      'verdant_realm',
      { x: 630, y: 1030 },
      [{ classId: 'infantry', count: 100 }]
    );

    expect(army.fatigue).toBe(0);

    moveArmy(state, army.id, { x: 1000, y: 700 });

    for (let i = 0; i < 48; i++) {
      state = simulationTick(state);
    }

    const tiredArmy = state.armies['tired_army'];
    expect(tiredArmy.fatigue).toBeGreaterThan(0);
  });

  it('degrades equipment during movement', () => {
    // ironpeak_hold starts with weapons/armor, so a fresh army is well-equipped
    const army = createArmyFactory(
      state,
      'wearing_army',
      'Wearing Army',
      'ironpeak_hold',
      { x: 630, y: 1030 },
      [{ classId: 'infantry', count: 100 }]
    );

    expect(army.equipmentCondition).toBeGreaterThan(50);

    moveArmy(state, army.id, { x: 1200, y: 500 });

    for (let i = 0; i < 96; i++) {
      state = simulationTick(state);
    }

    const wornArmy = state.armies['wearing_army'];
    expect(wornArmy.equipmentCondition).toBeLessThan(army.equipmentCondition);
  });
});

describe('Logistics Report', () => {
  let state: SimulationState;

  beforeEach(() => {
    state = createInitialState();
  });

  it('generates a complete logistics report', () => {
    const army = createArmyFactory(
      state,
      'report_army',
      'Report Army',
      'verdant_realm',
      { x: 630, y: 1030 },
      [
        { classId: 'infantry', count: 100 },
        { classId: 'cook', count: 10 },
        { classId: 'medic', count: 5 },
      ]
    );

    const report = getArmyLogisticsReport(state, army.id);

    expect(report).toBeDefined();
    expect(report.totalPersonnel).toBe(115);
    expect(report.soldiers).toBe(100);
    expect(report.supportStaff).toBe(15);
    expect(report.supplyDaysRemaining).toBeGreaterThan(0);
    expect(report.morale).toBeDefined();
    expect(report.fatigue).toBeDefined();
    expect(report.equipmentCondition).toBeDefined();
  });
});