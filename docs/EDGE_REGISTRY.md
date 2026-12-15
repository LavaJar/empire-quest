# Edge Registry

## Empire Quest — Legal Technique Discovery Log

**Purpose:** Track discovered techniques that could improve Empire Quest.
**Rule:** Every candidate must have license verification, maintenance review, small benchmark, before/after measurements, and integration recommendation.

---

## Discovered Edges

### #1 — Three.js InstancedMesh for Army Formations
- **Source:** Three.js official documentation
- **License:** MIT (permissive)
- **Maintenance:** Active (Three.js r160+)
- **Description:** Render thousands of soldiers using a single draw call via InstancedMesh
- **Potential Impact:** High — enables 1000+ visible soldiers at 60fps
- **Benchmark Status:** Not yet tested
- **Integration Recommendation:** Replace individual soldier meshes in BattleTheater with InstancedMesh formations
- **Risk:** Low — standard Three.js feature

### #2 — Canvas 2D High-DPI Rendering
- **Source:** MDN Web Docs
- **License:** N/A (browser API)
- **Maintenance:** N/A (web standard)
- **Description:** Scale canvas backing store by devicePixelRatio for crisp text and lines
- **Potential Impact:** Medium — fixes blurry map rendering on Retina displays
- **Benchmark Status:** Partially implemented in MapRenderer.ts
- **Integration Recommendation:** Ensure all canvas elements use devicePixelRatio scaling
- **Risk:** Very low — standard technique

### #3 — Web Workers for Simulation Tick
- **Source:** MDN Web Docs
- **License:** N/A (browser API)
- **Maintenance:** N/A (web standard)
- **Description:** Move simulation tick to a Web Worker to prevent UI blocking
- **Potential Impact:** High — eliminates frame drops during heavy simulation
- **Benchmark Status:** Not yet tested
- **Integration Recommendation:** Extract simulationTick to worker, postMessage for state updates
- **Risk:** Medium — requires careful state serialization

### #4 — SDF Text Rendering
- **Source:** Various open-source implementations
- **License:** Varies (need to verify)
- **Maintenance:** Active research area
- **Description:** Signed Distance Field text for crisp scaling at any resolution
- **Potential Impact:** Medium — perfectly sharp text at any zoom level
- **Benchmark Status:** Not yet tested
- **Integration Recommendation:** Evaluate msdf-bmfont or similar for map labels
- **Risk:** Medium — additional tooling complexity

### #5 — Object Pooling for Particles
- **Source:** Game development best practices
- **License:** N/A (pattern)
- **Maintenance:** N/A (pattern)
- **Description:** Pre-allocate particle objects and reuse them to avoid GC pressure
- **Potential Impact:** Medium — reduces frame time spikes during heavy particle effects
- **Benchmark Status:** Not yet tested
- **Integration Recommendation:** Implement object pool in ProjectileEffects.ts and FireDamageSystem.ts
- **Risk:** Low — standard technique

### #6 — Texture Atlases for 3D Assets
- **Source:** Three.js documentation
- **License:** MIT
- **Maintenance:** Active
- **Description:** Combine multiple textures into a single atlas to reduce draw calls
- **Potential Impact:** Medium — improves rendering performance
- **Benchmark Status:** Not yet tested
- **Integration Recommendation:** Create atlas for soldier/armor/weapon textures
- **Risk:** Low — standard technique

---

## Pending Research

- [ ] WebGPU for next-generation rendering (evaluate readiness)
- [ ] KTX2 texture compression for faster loading
- [ ] Meshopt simplification for LOD meshes
- [ ] Draco compression for 3D assets
- [ ] GPU particle systems via compute shaders
- [ ] Rapier physics for collision detection
- [ ] OffscreenCanvas for background rendering

---

*Last updated: 2026-08-06*