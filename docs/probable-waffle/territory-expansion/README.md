# Faction Territory Expansion (Sand & Snow)

Interactive preview: open [`territory-expansion-demo.html`](./territory-expansion-demo.html) directly in a browser.

## Mechanics Overview

- **Tivara (`Sandhold`, `Olival`)** spreads **Sand** territory outward.
- **Skaduwee (`FrostForge`, `Emberstone`)** spreads **Snow** territory outward.
- Pre-placed main bases start settled at full radius (`10` tiles). Newly constructed main bases (`10` tiles) and extenders (`Olival` / `Emberstone`, `7` tiles) seed a small radius during construction and expand organically outward on completion.
- Destroying an emitter recedes its uncovered territory inward back to the map's original ground tiles without damaging already-built structures.
- Water, moats, and triggered broken-ice trap tiles are never overwritten.

## Placement Rules

| Category | Structures | Territory Rule |
| --- | --- | --- |
| **Territory Extenders** | `Olival`, `Emberstone` | **Edge-Chained (`alliedTerritoryEdge`)** — must be placed inside or adjacent to non-contested allied territory (Creep Tumor style) |
| **Military & Tech Production** | `AnkGuard`, `Temple`, `TivaraSiegeWorkshop`, `InfantryInn`, `Owlery`, `SkaduweeSiegeWorkshop` | **Required (`alliedTerritory`)** — every footprint tile must lie in non-contested allied territory |
| **Exempt Structures** | `Sandhold`, `FrostForge`, `WorkMill`, `MiningCamp`, `TivaraGranary`, `SkaduweeGranary`, `Field`, `TivaraDock`, `SkaduweeDock`, `Moat`, `Drawbridge`, `Wall`, `WoodenWall`, `WatchTower`, `WoodenTower`, `Stairs`, `WoodenStairs`, `StoneGate`, `WoodenGate`, `SpikeTrap`, `ThinIcePiranhasTrap` | **Exempt (`none`)** — standard terrain rules only (`ThinIcePiranhasTrap` still requires `TerrainType.Snow`, unlocked wherever Skaduwee snow spreads) |

## Allied & Enemy Overlap

- **Allies (Shared Team Territory + First-Claim Wins)**:
  - Tivara and Skaduwee teammates share buildable territory across both Sand and Snow (except `ThinIcePiranhasTrap`, which still requires actual Snow).
  - Visually, allies never overwrite each other's already-painted tiles; if the first-claiming emitter is destroyed while an allied emitter still covers those tiles, ownership and biome flip seamlessly to the remaining ally.
- **Enemies (Contested Neutral Zone)**:
  - Overlapping enemy territory becomes contested and unbuildable for territory-gated buildings until one side destroys the competing emitter.

## Allied Territory Buffs

Active on any non-contested allied territory (own or teammate's Sand/Snow):
- **+20% construction speed** (`1.2x`) for friendly construction sites (`ConstructionSiteComponent`).
- **+15% ground movement speed** (`1.15x`) for friendly ground units (`MovementTween`).
- **+2 HP/s passive regeneration** on deterministic 1-second simulation ticks for completed, damaged friendly structures (`TerritoryService`).

## Live World Reaction & Determinism

- Existing rocks and trees dynamically toggle snowy variants on `TERRAIN_TILES_CHANGED_EVENT` as snow spreads or recedes (`terrain-scenery-placement.ts`).
- `TerritoryGrid` advances strictly on fixed `SimulationTickService` ticks, persists emitter progress in `ActorDefinition.territoryEmitter`, and contributes a canonical digest to `StateHashProjection`.
