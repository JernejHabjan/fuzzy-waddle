---
name: fuzzy-waddle-phaser
description: Implement or review Fuzzy Waddle Phaser gameplay, scenes, entities, debug UI, sprite atlases, and tilesheets.
---

# Phaser ownership and discovery

Read [RTS source routes](./references/rts-source-index.md) for Probable Waffle work. For another game, use the repo source index and adjacent code. Check the workspace package version when Phaser behavior depends on it.

For a manual Probable Waffle multiplayer check without Supabase or other players, use the [local two-player walkthrough](./references/local-multiplayer.md).

## Runtime rules

- Keep pure gameplay/contracts separate from Phaser adapters and presentation. Follow existing scene/system/service ownership before adding another manager or shared abstraction.
- Reuse TechTreeService, pwActorDefinitions and ActorIndexSystem. Capabilities, costs, faction eligibility, housing, movement and weapon domains come from runtime definitions, not unit names or copied balance tables.
- Keep economy/production, targeting, intelligence and placement responsibilities narrow. Use per-player/resource/service/type accounting where needed; avoid a god blackboard or repeated whole-scene scans.
- Throughput, queue utilization, delivered income and useful demand justify capacity. Same-type units/buildings are legal; object-count uniqueness is not idempotence.
- Trace gameplay commands through their shared validation/application path. Dispatch acceptance does not prove application. Human and AI actions must obey the same applicable authority/rules.
- Use simulation time and deterministic ordering for gameplay. Rendering/tweens/debug UI must not decide outcomes. Save restartable phases and stable IDs, not live object references or Promises.
- Own and dispose timers, listeners, scene subscriptions, async generations and caches. Review restart, save/load, host replacement and hidden/shown debug where affected.

## Probable Waffle lifecycle and lookups

- Use `onSceneInitialized` from [game-object-helper.ts](../../../../libs/games/probable-waffle/phaser/src/lib/data/game-object-helper.ts) for one-time runtime setup that needs scene registrations. Use `onObjectReady` when setup also needs the object on the display list. Handle late creation because the scene may already be initialized when you register. Cancel a pending subscription if its owner can be destroyed first. Use a placement hook for behavior that must run on every placement.
- Read dependencies through [scene-component-helpers.ts](../../../../libs/games/probable-waffle/phaser/src/lib/world/services/scene-component-helpers.ts). Use `getSceneComponent` for scene components such as `TilemapComponent`, `getSceneService` for services, and `getSceneSystem` for systems. Use `getActorComponent` from [actor-component.ts](../../../../libs/games/probable-waffle/phaser/src/lib/data/actor-component.ts) for actor-owned components. Check optional registrations and keep scene lookups within Probable Waffle scenes.
- Reserve `scene-awake` for Phaser Editor wiring that belongs before runtime registration. Constructors can configure the object and subscribe to the appropriate readiness hook.
- Use `Tree1` as the pattern for collidable map prefabs. Keep the prefab's `ObjectNames` identity on the placed object and declare its collider in `pwActorDefinitions`. `SceneActorCreator` attaches definition-backed components to map actors and recreates them when restoring saved actors. Keep the prefab origin and scale for map actors so restored instances match editor placements.

## Editor and validation boundaries

Inspect adjacent `.scene` files and generated sections before editing GUI or prefabs. Preserve authored and generated ownership. Use `pnpm phaser-editor:check` when editor wiring is affected.

For source sprites, atlas projects or Tiled sheets, follow the [sprite atlas workflow](../../../../docs/sprite-atlases.md). Rebuild with `pnpm assets:generate` from the workspace root.

Use the [verification routes](../fuzzy-waddle-repo-workflow/references/verification.md) to choose runtime evidence for movement, combat, topology, or multiplayer changes. Exercise actual gameplay when the change depends on rendering, player interaction or realtime behavior.

## Placeholder / AI-generated assets

- When generating temporary AI placeholder images (e.g., loading screens or backdrops) for Probable Waffle, keep them thematic pixel art, at most `1920x1080` pixels, and quantized to at most `30` colors.
- Stamp `"AI GENERATED"` visibly in the bottom-right corner of the image itself so it is obvious in-game that the asset must be replaced.
- List every AI-generated placeholder asset in the [placeholder asset inventory](../../../../docs/placeholder-assets.md) and add a TODO comment referencing that inventory at the code reference site. Update the inventory and remove the corresponding TODO when replacing an asset.
