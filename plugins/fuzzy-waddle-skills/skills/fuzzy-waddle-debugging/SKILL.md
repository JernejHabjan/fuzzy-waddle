---
name: fuzzy-waddle-debugging
description: Diagnose Fuzzy Waddle regressions, AI loops, lifecycle faults and multiplayer desyncs from causal evidence. Implement repairs only when authorized.
---

# Find the first broken invariant

1. Record observed versus expected behavior and the smallest reproducer/check that can distinguish them. Start with static ownership and recent diffs; compare develop only when investigating a regression.
2. Use the repo/RTS source index to follow input -> owner -> command/state transition -> applied outcome -> cleanup. Inspect adjacent tests before broad searches.
3. Check the first disagreement, not only the final symptom. Distinguish stale observation, rejected application, unresolved acknowledgment, genuine no-progress and slow-but-valid work.
4. Name the responsible invariant and its single authority. A mechanical repair must not silently change intentional balance, UX, persistence, security or multiplayer authority; ask for material unresolved decisions.
5. When a fix is authorized, add the narrow failing-before/passing-after regression and repair that owner. Reuse validators/indexes/recovery paths; do not scatter client/server guards or stack disproven workarounds.
6. Inspect complete errors and establish a baseline before classifying failures as unrelated. Use repo workflow for authorized checks and closure.

## High-value probes

- Initialization: trace the scene registration, readiness callback, and first component or service read. Check the startup path and objects added after startup. For prefab visuals, reproduce in the running scene because the editor canvas can show the authored frame. See the [Phaser lifecycle guidance](../fuzzy-waddle-phaser/SKILL.md#probable-waffle-lifecycle-and-lookups).
- AI loops: demand scope per player/resource/service/type, counted commitments, stale plans, queue readiness and actual delivered/achieved progress. A new plan ID or repeated blocker label is not recovery.
- Realtime/desync: startup order, scheduler ticks, host/owner epoch, shared command identity, delayed/lost outcomes, snapshot generation and restore continuation.
- Repeated scanning/derived state: inspect the existing index and invalidation path before adding another cache or whole-world loop.
- GUI: compare observed projection with its authoritative source; debug tools must not mutate or advance the live game.

Explain a non-obvious repaired invariant near its owner. Capture only relevant diagnostic state, excluding hidden player data and credentials.
