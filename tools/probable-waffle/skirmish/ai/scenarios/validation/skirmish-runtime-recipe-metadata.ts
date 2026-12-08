const executionKinds = new Set(["focused_preset", "focused_natural", "continuous", "continuous_preset"]);
const variantRoles = new Set(["subject", "control", "standalone"]);
const monotonicAssertionKeys = new Set([
  "maximumTick",
  "minimumDecisions",
  "minimumAppliedCommands",
  "requiredAiFactions",
  "minimumMilitaryCount",
  "minimumMilitaryProducerCount",
  "requireCompositionDemand",
  "requireCapacityDemand",
  "minimumDamageDealt",
  "minimumEnemyLosses",
  "minimumOffensiveLaunchCount"
]);

function nonempty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function variantMaximumTick(recipe, variant) {
  const checkpoints = variant.checkpointTicks ?? recipe.checkpointTicks;
  return Array.isArray(checkpoints) && checkpoints.length ? Math.max(...checkpoints) : 0;
}

/** Follow the runner's selected assertion ceiling when deriving the scheduled checkpoint window. */
export function selectedRuntimeCheckpoints(fixture, variant, scenarioIds: readonly string[]): readonly number[] {
  const recipe = fixture.recipe;
  const ceiling = Math.max(
    ...scenarioIds.map((id) => fixture.assertions?.[id]?.maximumTickByVariant?.[variant.id] ??
      fixture.assertions?.[id]?.maximumTick ?? recipe.checkpointTicks?.at(-1) ?? 0)
  );
  const checkpoints: readonly number[] = variant.checkpointTicks ?? recipe.checkpointTicks ?? [];
  return [...new Set(checkpoints)].filter((tick) => tick <= ceiling).sort((left, right) => left - right);
}

export function runtimeVariantInterventions(variant): { readonly id: string; readonly tick: number }[] {
  return [
    ...(variant.perturbations ?? []),
    ...(variant.presetWorld?.events ?? []),
    ...(variant.presetWorld?.controls ?? []).map((control) => ({
      id: control.id,
      tick: Math.max(control.requestTick, control.applicationTick)
    }))
  ];
}

/** A shortened observation window must still reach every authored intervention in the selected branch. */
export function validateRuntimeScenarioWindow(fixture, scenarioId: string): void {
  const variants = fixture.recipe.variants.filter(
    (variant) => variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId)
  );
  if (!variants.length) throw new Error(`runtime_recipe_window_missing_variant:${scenarioId}`);
  for (const variant of variants) {
    const lastTick = selectedRuntimeCheckpoints(fixture, variant, [scenarioId]).at(-1);
    if (lastTick === undefined) throw new Error(`runtime_recipe_window_empty:${scenarioId}:${variant.id}`);
    const unreachable = runtimeVariantInterventions(variant).find((event) => event.tick > lastTick);
    if (unreachable)
      throw new Error(`runtime_recipe_intervention_outside_window:${scenarioId}:${variant.id}:${unreachable.id}`);
  }
}

/** Validate declared test purpose separately from Phaser's legal-world fixture checks. */
export function validateRuntimeRecipeMetadata(recipe) {
  const pairs = new Map();
  for (const variant of recipe?.variants ?? []) {
    const kind = variant.executionKind;
    const deadline = variantMaximumTick(recipe, variant);
    if (!executionKinds.has(kind) || !variantRoles.has(variant.role))
      throw new Error(`runtime_recipe_metadata_missing:${variant.id}`);
    if (variant.role !== "standalone") {
      if (!nonempty(variant.pairId)) throw new Error(`runtime_recipe_pair_missing:${variant.id}`);
      const members = pairs.get(variant.pairId) ?? [];
      members.push(variant);
      pairs.set(variant.pairId, members);
    } else if (variant.pairId !== undefined) throw new Error(`runtime_recipe_standalone_pair:${variant.id}`);
    const expectsPreset = kind === "focused_preset" || kind === "continuous_preset";
    if (expectsPreset && !variant.presetWorld) throw new Error(`runtime_recipe_preset_missing:${variant.id}`);
    if (!expectsPreset && variant.presetWorld) throw new Error(`runtime_recipe_unexpected_preset:${variant.id}`);
    if (kind === "focused_natural" && !nonempty(variant.setupRationale))
      throw new Error(`runtime_recipe_natural_rationale_missing:${variant.id}`);
    if (kind !== "continuous" && deadline > 2000 && !nonempty(variant.deadlineRationale))
      throw new Error(`runtime_recipe_deadline_rationale_missing:${variant.id}`);
    if (variant.deadlineRationale !== undefined && !nonempty(variant.deadlineRationale))
      throw new Error(`runtime_recipe_deadline_rationale_invalid:${variant.id}`);
    const stop = variant.evidenceStop;
    if (
      stop &&
      (variant.role === "control" ||
        !Number.isSafeInteger(stop.earliestTick) ||
        stop.earliestTick < 0 ||
        !Number.isSafeInteger(stop.stableForTicks) ||
        stop.stableForTicks < 0 ||
        stop.earliestTick + stop.stableForTicks > deadline)
    ) {
      throw new Error(`runtime_recipe_evidence_stop_invalid:${variant.id}`);
    }
  }
  for (const [pairId, members] of pairs) {
    const subject = members.find((variant) => variant.role === "subject");
    const control = members.find((variant) => variant.role === "control");
    const sameRows = JSON.stringify(subject?.scenarioIds ?? null) === JSON.stringify(control?.scenarioIds ?? null);
    if (
      members.length !== 2 ||
      !subject ||
      !control ||
      subject.seed !== control.seed ||
      !sameRows ||
      (subject.mapLabel ?? recipe.mapLabel) !== (control.mapLabel ?? recipe.mapLabel)
    ) {
      throw new Error(`runtime_recipe_pair_mismatch:${pairId}`);
    }
  }
}

/** Assert the Node fixture reader and browser driver agree on the fail-closed opt-in. */
export function validateEvidenceStopAssertions(fixture) {
  for (const variant of fixture.recipe.variants) {
    if (!variant.evidenceStop) continue;
    const selected = fixture.scenarioIds.filter(
      (id) => variant.scenarioIds === undefined || variant.scenarioIds.includes(id)
    );
    if (
      selected.length === 0 ||
      selected.some((id) => Object.keys(fixture.assertions[id] ?? {}).some((key) => !monotonicAssertionKeys.has(key)))
    ) {
      throw new Error(`runtime_recipe_evidence_stop_unsafe:${variant.id}`);
    }
  }
}

function countActors(actors) {
  const counts = new Map();
  for (const actor of actors ?? []) counts.set(actor.actorName, (counts.get(actor.actorName) ?? 0) + 1);
  return (
    [...counts]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([name, count]) => `${name}×${count}`)
      .join(",") || "none"
  );
}

function resourceSummary(entries) {
  return (
    (entries ?? [])
      .map((entry) => {
        const amounts = Object.entries(entry.amounts ?? {})
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([name, amount]) => `${name}:${amount}`)
          .join(",");
        return `P${entry.playerNumber}[${amounts}]`;
      })
      .join(",") || "none"
  );
}

/** Derive navigation metadata from the actual authored variant, never requirement prose. */
export function describeRuntimeVariant(recipe, variant) {
  const preset = variant.presetWorld;
  return {
    id: variant.id,
    kind: variant.executionKind ?? "missing",
    role: variant.role ?? "missing",
    pairId: variant.pairId ?? null,
    map: variant.mapLabel ?? recipe.mapLabel,
    runs: variant.repetitions ?? 1,
    maximumTick: variantMaximumTick(recipe, variant),
    setup: preset
      ? `actors=${countActors(preset.actors)}; starts=${resourceSummary(preset.resourceStarts)}; ` +
        `grants=${resourceSummary(preset.resourceGrants)}; queues=${preset.queues?.length ?? 0}; ` +
        `research=${preset.researchQueues?.length ?? 0}; ` +
        `orders=${preset.initialOrders?.length ?? 0}; events=${preset.events?.length ?? 0}`
      : "lobby defaults",
    rationale:
      [
        variant.setupRationale ? `setup: ${variant.setupRationale}` : null,
        variant.deadlineRationale ? `deadline: ${variant.deadlineRationale}` : null,
        variant.evidenceStop
          ? `evidence stop: ≥${variant.evidenceStop.earliestTick}, stable ${variant.evidenceStop.stableForTicks} ticks`
          : null
      ]
        .filter(Boolean)
        .join("; ") || null
  };
}
