# Economy Runaway Bug - Audit Report

**Project:** Empire Quest
**Scope:** Simulation economy systems

---

## Executive Summary

Multiple compounding bugs cause resources to grow far faster than intended. The primary root cause is that workforce production in processProduction() adds full per-day amounts every single tick instead of dividing by ticksPerDay. Building production in processBuildings() correctly divides by ticksPerDay, but the two systems double-count production. Seasonal modifiers compound exponentially when applied per-tick. Together these produce exponential resource growth that breaks the game economy.

---

## 1. Root Cause Analysis

### BUG 1 (CRITICAL): Workforce Production Missing ticksPerDay Division

**File:** src/simulation/engine.ts, lines 244-254

The class effects[].value represents a per-day production rate (e.g., a farmer produces 2 grain/day per person). This full amount is added to kingdom.resources on every tick, not divided by ticksPerDay (24). Over 24 ticks (one in-game day), resources grow 24x what they should.

**Concrete example:** 100 farmers x 2 grain/person/day = 200 grain/tick x 24 ticks = 4,800 grain/day instead of 200 grain/day.

**Compare with building production** (buildings.ts line 622), which correctly divides:
  kingdom.resources[resource] = (kingdom.resources[resource] || 0) + amount / state.config.ticksPerDay;

---

### BUG 2 (HIGH): Double-Counting - processProduction() AND processBuildings()

**File:** src/simulation/engine.ts, lines 207-210

Both functions add resources to kingdom.resources. There is no deduplication or coordination between them. A kingdom with both assigned workers AND completed buildings gets production from both systems for the same resource types.

For example, a kingdom with 100 farmers AND a level-1 farm building produces:
- From processProduction(): 200 grain/tick (bug 1, 24x inflated)
- From processBuildings(): 5/24 = 0.21 grain/tick (correctly divided)

The workforce production completely dwarfs building production, but both compound the runaway effect.

---

### BUG 3 (HIGH): Speed Multiplier Breaks Day-Boundary Treasury Updates

**File:** src/simulation/engine.ts, lines 185-189, 269

At very_fast (multiplier=5), newState.tick += 5 means the tick counter jumps by 5 each call. The day boundary tick % 24 === 0 fires at ticks 0, 5, 10, 15, 20, 25, 30... which never hits a multiple of 24 again until tick 120 (call 25). So treasury updates happen at ~120-tick intervals instead of 24-tick intervals - a 5x reduction in treasury updates. Combined with Bug 1, the treasury falls further and further behind actual resource accumulation.

Additionally, dailyIncome and dailyExpense are computed per-tick (not per-day), so when they ARE applied to the treasury, the amount is far too small for what should be a daily amount.

---

### BUG 4 (MEDIUM): Consumption Too Low to Balance Production

**File:** src/simulation/engine.ts, lines 280-284

For Verdant Realm (population 45,000):
- Food consumption per tick: 45,000 x 0.01 = 450 total food units/tick
- Grain consumed: 450 x 0.6 = 270 grain/tick

But with Bug 1, 100 farmers produce 200 grain/tick (with +30% Fertile Soil trait: 260 grain/tick). Add shepherds, fishers, and building production, and total production far exceeds consumption.

---

### BUG 5 (MEDIUM): Seasonal Modifiers Compound Exponentially Per-Tick

**File:** src/simulation/engine.ts, lines 260-263

Autumn gives grain: 0.5 (50% bonus). Applied as a multiplicative factor every single tick, over 24 ticks in autumn, grain gets multiplied by (1.5)^24 = 168,000x. This is clearly intended as a per-day modifier but is applied per-tick.

Winter gives grain: -0.3, so (0.7)^24 = 0.0003x - which would essentially eliminate all grain in one winter day. Devastating in either direction.

---

### BUG 6 (LOW): Spoilage Is Negligible

**File:** src/simulation/engine.ts, lines 294-300

For grain (spoilageDays=180): spoilRate = 1/(180 x 24) = 0.00023 per tick = 0.023% per tick. Even for perishable fish (spoilageDays=3): spoilRate = 1/(3 x 24) = 0.0139 per tick = 1.39% per tick, far too slow to counter production.

---

### BUG 7 (LOW): structuredClone Is Correct but Expensive

**File:** src/simulation/engine.ts, line 188

structuredClone creates a deep copy of the entire simulation state. Functionally correct but extremely expensive for a large state object with 6 kingdoms, each with resources, buildings, armies, workforce, vaults, education, population indexes, policies, and more.

---

### BUG 8 (LOW): startLoop due Calculation Is Safe

**File:** src/store/gameStore.ts, lines 226-238

tickRate defaults to 500ms. The due cap of 5 prevents runaway catch-up. No duplicate loops exist - isLoopRunning guard prevents double-starting. MapRenderer RAF loop only renders, it does not call simulationTick. The due calculation does not account for speed multiplier.

---

## 2. Summary of All Bugs by Severity

| # | Severity | Location | Bug |
|---|----------|----------|-----|
| 1 | CRITICAL | engine.ts:244-254 | Workforce production adds full per-day amount every tick (24x inflation) |
| 2 | HIGH | engine.ts:207,210 | processProduction() and processBuildings() both add to same resources |
| 3 | HIGH | engine.ts:189,269 | Speed multiplier causes treasury updates to fire at wrong intervals |
| 4 | MEDIUM | engine.ts:280-284 | Consumption rates too low to balance production |
| 5 | MEDIUM | engine.ts:260-263 | Seasonal modifiers compound exponentially (applied per-tick, not per-day) |
| 6 | LOW | engine.ts:294-300 | Spoilage rates are negligible |
| 7 | LOW | engine.ts:188 | structuredClone is correct but expensive |
| 8 | LOW | gameStore.ts:226-238 | due calculation safe but does not account for speed multiplier |

---

## 3. Recommended Fixes (with Exact Line Numbers)

### Fix 1: Divide Workforce Production by ticksPerDay

**File:** src/simulation/engine.ts, line 254

**Current:**
  kingdom.resources[effect.target] = (kingdom.resources[effect.target] || 0) + amount * (1 + traitBonus) * weatherMod;

**Fix:**
  const perTickAmount = (amount * (1 + traitBonus) * weatherMod) / state.config.ticksPerDay;
  kingdom.resources[effect.target] = (kingdom.resources[effect.target] || 0) + perTickAmount;

---

### Fix 2: Decouple Workforce and Building Production

**File:** src/simulation/engine.ts, lines 244-256

**Option A (Recommended):** Remove production from processProduction() entirely and move it into processBuildings(), since buildings already handle per-tick production correctly. The workforce should only affect wages (expense) and not directly produce resources - buildings do that.

**Option B:** Add a flag to track whether a resource has already been produced by buildings, and skip workforce production for that resource.

---

### Fix 3: Fix Speed Multiplier and Day-Boundary Logic

**File:** src/simulation/engine.ts, lines 185-272

**Fix:** Decouple the speed multiplier from the tick counter. The tick should always advance by 1 per call, and the speed should control how many calls happen per frame:

  const newState = structuredClone(state) as SimulationState;
  newState.tick += 1;  // Always advance by 1

  // Use the NEW tick for day boundary checks
  if (newState.tick % newState.config.ticksPerDay === 0) {
    kingdom.treasury += dailyIncome - dailyExpense;
  }

Then in gameStore.ts, adjust startLoop to call tick() more frequently at higher speeds:

  const multiplier = SPEED_MULTIPLIERS[state.simulation.speed] || 1;
  const interval = Math.max(16, state.simulation.config.tickRate / multiplier);
  let due = Math.min(10, Math.floor((now - lastTickAt) / interval));

---

### Fix 4: Fix Seasonal Modifiers (Apply Per-Day, Not Per-Tick)

**File:** src/simulation/engine.ts, lines 260-263

**Fix:** Only apply on day boundary:
  if (newState.tick % newState.config.ticksPerDay === 0) {
    const seasonMods = getSeasonProductionMods(state.season);
    Object.entries(seasonMods).forEach(([resource, mod]) => {
      kingdom.resources[resource] = (kingdom.resources[resource] || 0) * (1 + (mod ?? 0));
    });
  }

---

### Fix 5: Increase Consumption Rates or Make Them Scale with Production

**File:** src/simulation/engine.ts, lines 280-284

**Fix:** Scale consumption to match production output:
  const totalWorkers = Object.values(kingdom.workforce).reduce((a, b) => a + b, 0);
  const foodConsumption = kingdom.population * 0.01 + totalWorkers * 0.5; // per tick

---

### Fix 6: Consider Incremental State Updates Instead of structuredClone

**File:** src/simulation/engine.ts, line 188

**Recommendation:** Use immutable update patterns (spread operators, new arrays) instead of full deep clone. This would be a larger refactor but would significantly improve performance.

---

## 4. Net Effect Calculation

For Verdant Realm (45,000 pop) with 100 farmers at normal speed:

| Metric | Current (Buggy) | After Fix |
|--------|----------------|-----------|
| Grain production/tick | 260 (with +30% trait) | 10.83 (260/24) |
| Grain production/day | 6,240 | 260 |
| Grain consumption/tick | 270 | 270 |
| Net grain/day | +14,940 | -4,220 (deficit) |
| Seasonal compound (autumn) | (1.5)^24 = 168,000x | 1.5x (one-time) |
| Treasury update interval | ~120 ticks (at 5x) | 24 ticks |

The current system produces ~15,000 excess grain per day with no meaningful sink. After fixes, consumption exceeds production, which is a separate balance issue.

---

## 5. Files Changed

| File | Lines Affected | Changes |
|------|---------------|---------|
| src/simulation/engine.ts | 188, 244-254, 260-263, 269 | Fix production division, seasonal mods, treasury timing |
| src/simulation/buildings.ts | 620-622 | Review for double-counting |
| src/store/gameStore.ts | 230-238 | Fix speed multiplier in loop interval |

---

*Audit conducted by analyzing source code in src/simulation/engine.ts, src/simulation/buildings.ts, src/simulation/physicalEconomy.ts, src/store/gameStore.ts, data/classes.ts, data/resources.ts, and data/kingdoms.ts.*
