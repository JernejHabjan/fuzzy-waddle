# Stable maps for skirmish AI tests

## Current boundary

Test-owned open-economy, bridge-crossing and three-spawn multiplayer maps are committed. Their scenes, tilemaps and asset packs are pinned in `tools/probable-waffle/skirmish/ai/testing/fixtures/maps/frozen-skirmish-test-map-topology.json`. SHA-256 hashes use UTF-8 text with CRLF normalized to LF, matching Git's stored representation; changed JSON content still fails. Static topology contracts check the pinned files, legal spawn structure, resources and absence of inherited campaign actors. A separate regression verifies line-ending parity and rejects changed content.

`MapAiOpenEconomy` has two owned spawns, neutral Tree6 wood/stone/minerals and flat grass tiles; food comes from normal faction construction. Ordinary map browsing and matchmaking exclude test maps; the explicit local runtime-test lobby can select them. Some recipes still use mutable shipped maps. The manifest and
identify each actual selection; [coverage status](./coverage-status.md) records executed outcomes and their limits. Static contracts alone do not prove physical path, placement or transport outcomes. Natural playtests on the latest shipped maps remain a separate compatibility signal.

`MapAiFocusedEconomy` is a 16×16 grass map with two spawn markers and no map-authored resources. Focused economy fixtures supply their own actors and sources. ECO-04 is a planner case; retained labor integrations cover applied gather orders and physical delivery. The map and authored runtime cases still need their own execution evidence.

## Target map set

| Test map           | Preserve                                                                                                    | Main uses                                                                                  |
|--------------------|-------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------|
| Open economy       | Small buildable area, two legal spawns, accessible food/wood/stone/minerals and room for multiple buildings | Opening, labor, supply, production, counters and ordinary economy recovery                 |
| Bridge crossing    | Two banks, one verified ground bridge, water access and legal base sites; no campaign actors                | Land-route choice, scouting, raids, attack/regroup/recovery and bounded full-match victory |
| Fortified approach | Legal wall/stair/tower surfaces, a deliberate friendly opening and alternate attack approaches              | Placement, rampart defense, breach, withdrawal and friendly clearance                      |
| Island crossing    | A genuinely unreachable-by-land objective, usable water route and landing sites                             | Optional #822 transport-required runtime cases; not a #759 merge dependency                |

Reuse the existing open-economy and bridge maps. Author a fortified map only when a specific wall/rampart invariant needs topology that existing worlds cannot provide. Each new map needs its own frozen topology contract and legal preset/outcome review. Island crossing remains optional #822 content.

The bridge map can begin as an editor-authored copy of River Crossing with unrelated scene objects removed. Copy its tilemap and relevant navigation/tileset metadata into test-owned assets too; referencing the live product tilemap would make the supposedly frozen map drift. Keep the test `.scene`, generated `.ts`, asset-pack registration and map definition synchronized. A later cropped tilemap is worthwhile only if measured runtime cost justifies it and the required movement/height edges remain intact. The existing dev-only Sandbox scene is not a substitute for victory tests because its game-mode behavior differs. Test maps should be unavailable as ordinary public skirmish choices while remaining launchable through the normal test-lobby/game bootstrap. Map selection and exact coordinates belong in the runtime recipe, not hidden planner state.

## Map and fixture contract

- Freeze a digest of the test scene, tilemap and tile/tileset navigation metadata for CI. Continue using the current shared actor definitions so gameplay changes are actually tested. A deliberate test-map edit updates its contract and affected recipes together; an incidental product-map edit must not change scenario topology.
- Assert both spawn regions, relevant route connectivity, resource access, buildable footprints, wall-top access where applicable, and absence of incidental campaign/starting actors. In particular, ground units must cross the bridge without a boat; island-only objectives must not be reachable by ground.
- Use the existing before-tick preset bridge for legal actors, balances, queues and deterministic opponent events. It must not inject AI decisions, hidden knowledge or success flags. The AI's orders and actual world effects are observed independently through the real command, production, movement, combat and scoring paths.
- Choose a map per invariant: pure Jest needs no map; focused browser cases use the smallest map with the necessary topology; continuous matches use the frozen bridge or open-economy map from a legal start. A test of product-map compatibility may run separately against mutable shipped maps and must report the exact map/source digest.
- Replace broad 12,000-tick production recipes with focused legal preset worlds where the assertion concerns a producer, queue, unit mix or replacement rather than the whole match. Target 200–2,000 ticks per focused case and document measured exceptions. Keep a small, separate number of finite continuous matches to prove opening-to-victory integration; those can run longer when real terminal play requires it. Derive deadlines from actual construction, travel and combat costs, then measure wall time; do not shorten a deadline by skipping the authoritative game path.
- Preserve a fresh game/world per variant even when a CI shard reuses one browser/server process. Failed map setup or missing required topology is an infrastructure failure, never a passing AI behavior result.
