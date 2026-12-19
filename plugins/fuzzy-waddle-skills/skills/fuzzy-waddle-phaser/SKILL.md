---
name: fuzzy-waddle-phaser
description: Implement or review Fuzzy Waddle Phaser gameplay, scenes, entities and debug GUI. Use the current workspace libraries and package version, not historical client-app paths.
---

# Phaser ownership and discovery

Read [RTS source routes](./references/rts-source-index.md) for Probable Waffle work. For another game, use the repo source index and its existing neighbours. Read package.json for the installed Phaser major; the former phaser3 skill name and apps/client paths are historical, not implementation guidance. No framework migration is implied.

For a manual Probable Waffle multiplayer check without Supabase or other players, use the [local two-player walkthrough](./references/local-multiplayer.md).

## Runtime rules

- Keep pure gameplay/contracts separate from Phaser adapters and presentation. Follow existing scene/system/service ownership before adding another manager or shared abstraction.
- Reuse TechTreeService, pwActorDefinitions and ActorIndexSystem. Capabilities, costs, faction eligibility, housing, movement and weapon domains come from runtime definitions, not unit names or copied balance tables.
- Keep economy/production, targeting, intelligence and placement responsibilities narrow. Use per-player/resource/service/type accounting where needed; avoid a god blackboard or repeated whole-scene scans.
- Throughput, queue utilization, delivered income and useful demand justify capacity. Same-type units/buildings are legal; object-count uniqueness is not idempotence.
- Trace gameplay commands through their shared validation/application path. Dispatch acceptance does not prove application. Human and AI actions must obey the same applicable authority/rules.
- Use simulation time and deterministic ordering for gameplay. Rendering/tweens/debug UI must not decide outcomes. Save restartable phases and stable IDs, not live object references or Promises.
- Own and dispose timers, listeners, scene subscriptions, async generations and caches. Review restart, save/load, host replacement and hidden/shown debug where affected.
- Read [coding/documentation contracts](../fuzzy-waddle-repo-workflow/references/coding-contracts.md) for changed public/private contracts. Explain non-obvious ownership, persistence, ordering and cleanup; do not duplicate generic comments.

## Probable Waffle lifecycle and lookups

- Use `onSceneInitialized` from [game-object-helper.ts](../../../../libs/games/probable-waffle/phaser/src/lib/data/game-object-helper.ts) for one-time runtime setup that needs scene registrations. Use `onObjectReady` when setup also needs the object on the display list. Handle late creation because the scene may already be initialized when you register. Cancel a pending subscription if its owner can be destroyed first. Use a placement hook for behavior that must run on every placement.
- Read dependencies through [scene-component-helpers.ts](../../../../libs/games/probable-waffle/phaser/src/lib/world/services/scene-component-helpers.ts). Use `getSceneComponent` for scene components such as `TilemapComponent`, `getSceneService` for services, and `getSceneSystem` for systems. Use `getActorComponent` from [actor-component.ts](../../../../libs/games/probable-waffle/phaser/src/lib/data/actor-component.ts) for actor-owned components. Check optional registrations and keep scene lookups within Probable Waffle scenes.
- Reserve `scene-awake` for Phaser Editor wiring that belongs before runtime registration. Constructors can configure the object and subscribe to the appropriate readiness hook.
- Use `Tree1` as the pattern for collidable map prefabs. Keep the prefab's `ObjectNames` identity on the placed object and declare its collider in `pwActorDefinitions`. `SceneActorCreator` attaches definition-backed components to map actors and recreates them when restoring saved actors. Keep the prefab origin and scale for map actors so restored instances match editor placements.

## Editor and validation boundaries

Inspect adjacent .scene and generated sections before editing GUI/prefabs. Keep comments accurate and preserve authored/generated ownership. Use tools/phaser-editor/validate-project.mjs when editor wiring is affected, with verification authority from the task.

## Placeholder / AI-generated assets

- When generating temporary AI placeholder images (e.g., loading screens or backdrops) for Probable Waffle, keep them thematic pixel art, at most `1920x1080` pixels, and quantized to at most `30` colors.
- Stamp `"AI GENERATED"` visibly in the bottom-right corner of the image itself so it is obvious in-game that the asset must be replaced.
- List every AI-generated placeholder asset in the tracking `assets-needed` GitHub issue (currently `#951`) and add a `TODO(#951)` comment at the code reference site.

Pure fixtures do not prove movement/combat/topology or multiplayer correctness. Select affected runtime tests from the repo verification routes; use the browser-playtest skill when actual game UI/playtesting is requested. The selected issue and current user scope own acceptance; the source index maps existing code.
