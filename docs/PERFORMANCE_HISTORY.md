# Performance History

## Empire Quest — Performance Metrics Over Time

**Purpose:** Track performance measurements across improvement cycles.

---

## Baseline (2026-08-06)

### Build Metrics
| Metric | Value |
|--------|-------|
| Bundle size | ~1,017 KB JS (gzip: ~274 KB) |
| Modules transformed | 108 |
| Build time | ~2m 11s |
| TypeScript errors | 3 (non-blocking) |
| Tests | 0 |

---

## Cycle 1 — Simulation Integrity (2026-08-06)

### Build Metrics
| Metric | Value | Change |
|--------|-------|--------|
| Bundle size | ~1,018 KB JS (gzip: ~274 KB) | +1 KB (negligible) |
| Modules transformed | 108 | Stable |
| Build time | ~2m | Stable |
| TypeScript errors | 0 | -3 (all fixed) |
| Tests | 18 passed, 0 failed | +18 new regression tests |

### Simulation Metrics
| Metric | Value | Change |
|--------|-------|--------|
| 100-tick simulation time | ~200ms | Baseline measured |
| Army speed after 500 ticks | 2.0 (preserved) | Fixed (was ~0.001) |
| Resource caps | Enforced | New system |
| Treasury updates | Every tick | Fixed (was once/day) |
| Tab-switch catch-up | 30s cap | New limit |

---

*Subsequent cycles will add performance measurements below.*

---

*Last updated: 2026-08-06*