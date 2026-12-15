# Empire Quest v1 — Architecture & Roadmap

## Design Pillars

1. **Deep logistics that remain understandable** — Armies need food, water, wagons, support staff, and communications. Supply chains matter.
2. **Robust economy with military/political consequences** — Production, trade, and resource scarcity drive strategy.
3. **Visually beautiful living map** — Canvas-rendered terrain with weather, seasons, armies, and infrastructure.
4. **Meaningful diplomacy and betrayal** — Trust, fear, dependence, and grievance shape relations.
5. **Weather and seasons determine campaigns** — Winter halts construction, storms block supply lines.
6. **Durable infrastructure** — Castles, bridges, cities, roads, ports, farms — all destructible and repairable.
7. **Fantasy classes in a believable economy** — Mystics, dragons, and titans exist within economic constraints.
8. **Strong single-player with NPC kingdoms** — 6 unique kingdoms with AI-driven decisions.
9. **Counterplay over dominance** — No single strategy is permanently optimal.

## Architecture Overview

```
src/
├── types/              # Core TypeScript interfaces
├── simulation/         # Game logic engine
│   └── engine.ts       # Tick loop, production, consumption, markets, armies, weather, diplomacy, sieges
├── store/              # Zustand state management
│   └── gameStore.ts    # Central store with save/load, camera, UI state
├── renderer/           # Canvas map rendering
│   └── MapRenderer.ts  # Terrain, rivers, territories, features, armies, weather particles
├── ui/                 # React components
│   ├── App.tsx         # Main layout
│   ├── MapCanvas.tsx   # Canvas wrapper
│   ├── ResourceBar.tsx # Top resource display
│   ├── KingdomPanel.tsx # Left kingdom info panel
│   ├── ArmyPanel.tsx   # Army details
│   ├── DiplomacyPanel.tsx # Diplomatic relations
│   ├── AlertQueue.tsx  # Alert notifications
│   ├── TimeControls.tsx # Speed, pause, save/load
│   └── Tooltip.tsx     # Map feature tooltips
├── utils/              # Utilities
│   ├── noise.ts        # Simplex noise for terrain
│   └── pathfinding.ts  # A* pathfinding
├── sound/              # Audio system (NEW)
│   └── SoundManager.ts # Centralized audio management
├── events/             # Event presentation system (NEW)
│   ├── types.ts        # Event type definitions
│   ├── engine.ts       # Event generation and dispatch
│   ├── tiers/          # Presentation tier components
│   │   ├── Tier1Toast.tsx
│   │   ├── Tier2Report.tsx
│   │   └── Tier3Vignette.tsx
│   └── templates/      # Reusable event scene templates
│       └── CastleFall.tsx
├── history/            # Campaign history (NEW)
│   └── CampaignHistory.tsx
└── data/               # Static game data (kingdoms, resources, classes, etc.)
```

## Event Presentation System

### Four Tiers

| Tier | Name | Duration | Interruption | Use |
|------|------|----------|--------------|-----|
| 1 | Toast | 1-2s | No | Routine production, minor weather, training complete |
| 2 | Animated Report | 2-5s | Optional | Caravan raided, bridge damaged, alliance proposal |
| 3 | Major Vignette | 4-8s | Yes (skippable) | Castle falls, city captured, army defeated, betrayal |
| 4 | Historic Event | 8-15s | Yes (skippable) | Capital falls, kingdom eliminated, victory achieved |

### Event Data Flow

```
Simulation Engine → Event Types (severity, category, data)
    → Event Engine (dispatches to correct tier)
    → Presentation Component (renders animation)
    → Campaign History (records event)
    → Sound Manager (plays audio)
    → Simulation State (applies consequences)
```

### Reusable Scene Templates

Each template receives event data and renders:
- Faction banners and colors
- Structural damage states
- Weather effects
- Particle systems (smoke, fire, dust, rain, snow)
- Camera movements (zoom, pan, shake)
- Strategic report overlay

## Sound System Architecture

```
SoundManager (singleton)
├── Master volume
├── Music (dynamic states with crossfade)
├── SFX (interface, battles, notifications, environment)
├── Audio preloading
├── Overlap prevention
└── Tab-inactive pause
```

## Known Bugs to Fix

1. **Time advancement** — Multiplier-based speed skips past hour 6, blocking day/season progression
2. **Deep clone** — `JSON.parse(JSON.stringify(state))` every tick is slow
3. **Build hangs** — Vite build doesn't complete

## Implementation Order

1. ✅ Audit existing project
2. ✅ Document architecture
3. SoundManager — centralized audio
4. Event system core types and engine
5. Tier 1 toast notifications
6. Tier 2 animated reports
7. Tier 3 Northwell Castle vignette prototype
8. Connect vignette to simulation data
9. Campaign history storage and panel
10. Replay/skip controls and audio settings
11. Test build, save/load, performance
12. Document completed work