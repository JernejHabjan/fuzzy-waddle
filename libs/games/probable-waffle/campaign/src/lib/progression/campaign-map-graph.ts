import {
  CAMPAIGN_MISSION_IDS,
  type CampaignCatalog,
  type CampaignMapEdgeStatus,
  type CampaignMapGraphState,
  type CampaignMapMutationOperation,
  type CampaignMapMutationRecord,
  type CampaignMissionId
} from "@fuzzy-waddle/probable-waffle-protocol";

const VALID_MISSION_IDS = new Set<string>(CAMPAIGN_MISSION_IDS);
const VALID_OPERATIONS = new Set<CampaignMapMutationOperation>([
  "unlock-route",
  "close-route",
  "replace-route",
  "set-world-flag",
  "clear-world-flag"
]);

export interface ResolvedCampaignMapEdge {
  readonly key: string;
  readonly fromMissionId: CampaignMissionId;
  readonly toMissionId: CampaignMissionId;
  readonly status: CampaignMapEdgeStatus;
  readonly dynamic: boolean;
}

export interface ResolvedCampaignMapGraph {
  readonly edges: readonly ResolvedCampaignMapEdge[];
  readonly unlockedMissionIds: readonly CampaignMissionId[];
  readonly closedMissionIds: readonly CampaignMissionId[];
  readonly worldFlags: Readonly<Record<string, string | number | boolean>>;
  isMissionUnlocked(missionId: CampaignMissionId): boolean;
}

export function campaignMapEdgeKey(fromMissionId: CampaignMissionId, toMissionId: CampaignMissionId): string {
  return `${fromMissionId}->${toMissionId}`;
}

export function createEmptyCampaignMapGraphState(): CampaignMapGraphState {
  return {
    routeOverrides: {},
    replacedRoutes: {},
    worldFlags: {},
    appliedMutationIds: []
  };
}

export function isCampaignMapMutationRecord(value: unknown): value is CampaignMapMutationRecord {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<CampaignMapMutationRecord>;
  if (typeof candidate.mutationId !== "string" || candidate.mutationId.trim().length === 0) return false;
  if (!candidate.operation || !VALID_OPERATIONS.has(candidate.operation)) return false;

  if (candidate.operation === "unlock-route" || candidate.operation === "close-route") {
    return isValidMissionId(candidate.fromMissionId) && isValidMissionId(candidate.toMissionId);
  }
  if (candidate.operation === "replace-route") {
    return (
      isValidMissionId(candidate.fromMissionId) &&
      isValidMissionId(candidate.toMissionId) &&
      isValidMissionId(candidate.replacementMissionId)
    );
  }
  if (candidate.operation === "set-world-flag") {
    const validValue =
      candidate.value === undefined ||
      typeof candidate.value === "string" ||
      typeof candidate.value === "number" ||
      typeof candidate.value === "boolean";
    return typeof candidate.flagId === "string" && candidate.flagId.trim().length > 0 && validValue;
  }
  return typeof candidate.flagId === "string" && candidate.flagId.trim().length > 0;
}

export function isCampaignMapGraphState(value: unknown): value is CampaignMapGraphState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<CampaignMapGraphState>;
  if (!candidate.routeOverrides || typeof candidate.routeOverrides !== "object" || Array.isArray(candidate.routeOverrides)) {
    return false;
  }
  if (!candidate.replacedRoutes || typeof candidate.replacedRoutes !== "object" || Array.isArray(candidate.replacedRoutes)) {
    return false;
  }
  if (!candidate.worldFlags || typeof candidate.worldFlags !== "object" || Array.isArray(candidate.worldFlags)) {
    return false;
  }
  if (!Array.isArray(candidate.appliedMutationIds)) return false;
  if (!candidate.appliedMutationIds.every((id) => typeof id === "string")) return false;
  for (const status of Object.values(candidate.routeOverrides)) {
    if (status !== "open" && status !== "closed") return false;
  }
  for (const replacement of Object.values(candidate.replacedRoutes)) {
    if (!isValidMissionId(replacement)) return false;
  }
  for (const flagValue of Object.values(candidate.worldFlags)) {
    if (typeof flagValue !== "string" && typeof flagValue !== "number" && typeof flagValue !== "boolean") return false;
  }
  return true;
}

export function applyCampaignMapMutations(
  current: CampaignMapGraphState | undefined,
  mutations: readonly CampaignMapMutationRecord[]
): CampaignMapGraphState {
  const base = current ?? createEmptyCampaignMapGraphState();
  const routeOverrides: Record<string, CampaignMapEdgeStatus> = { ...base.routeOverrides };
  const replacedRoutes: Record<string, CampaignMissionId> = { ...base.replacedRoutes };
  const worldFlags: Record<string, string | number | boolean> = { ...base.worldFlags };
  const applied = new Set<string>(base.appliedMutationIds);

  for (const mutation of mutations) {
    if (!isCampaignMapMutationRecord(mutation) || applied.has(mutation.mutationId)) continue;
    applied.add(mutation.mutationId);

    switch (mutation.operation) {
      case "unlock-route": {
        if (mutation.fromMissionId && mutation.toMissionId) {
          routeOverrides[campaignMapEdgeKey(mutation.fromMissionId, mutation.toMissionId)] = "open";
        }
        break;
      }
      case "close-route": {
        if (mutation.fromMissionId && mutation.toMissionId) {
          routeOverrides[campaignMapEdgeKey(mutation.fromMissionId, mutation.toMissionId)] = "closed";
        }
        break;
      }
      case "replace-route": {
        if (mutation.fromMissionId && mutation.toMissionId && mutation.replacementMissionId) {
          const originalKey = campaignMapEdgeKey(mutation.fromMissionId, mutation.toMissionId);
          replacedRoutes[originalKey] = mutation.replacementMissionId;
          routeOverrides[originalKey] = "closed";
          routeOverrides[campaignMapEdgeKey(mutation.fromMissionId, mutation.replacementMissionId)] = "open";
        }
        break;
      }
      case "set-world-flag": {
        if (mutation.flagId) {
          worldFlags[mutation.flagId] = mutation.value ?? true;
        }
        break;
      }
      case "clear-world-flag": {
        if (mutation.flagId) {
          delete worldFlags[mutation.flagId];
        }
        break;
      }
    }
  }

  return canonicalizeMapGraphState({
    routeOverrides,
    replacedRoutes,
    worldFlags,
    appliedMutationIds: [...applied]
  });
}

export function mergeCampaignMapGraphStates(
  left: CampaignMapGraphState | undefined,
  right: CampaignMapGraphState | undefined
): CampaignMapGraphState | undefined {
  if (!left && !right) return undefined;
  const a = left ?? createEmptyCampaignMapGraphState();
  const b = right ?? createEmptyCampaignMapGraphState();
  return canonicalizeMapGraphState({
    routeOverrides: { ...a.routeOverrides, ...b.routeOverrides },
    replacedRoutes: { ...a.replacedRoutes, ...b.replacedRoutes },
    worldFlags: { ...a.worldFlags, ...b.worldFlags },
    appliedMutationIds: [...new Set([...a.appliedMutationIds, ...b.appliedMutationIds])]
  });
}

/**
 * Single authoritative campaign map-graph evaluator shared by Angular UI and NestJS server.
 * When no authored `mapGraph` or dynamic `mapGraphState` exists, edges are synthesized from
 * mission `prerequisites`, preserving exact linear unlock semantics.
 */
export function resolveCampaignMapGraph(
  catalog: CampaignCatalog,
  completedMissionIds: ReadonlySet<CampaignMissionId>,
  mapGraphState?: CampaignMapGraphState
): ResolvedCampaignMapGraph {
  const allMissions = catalog.chapters.flatMap((chapter) => chapter.missions);
  const edgeMap = new Map<string, ResolvedCampaignMapEdge>();
  const baseIncomingCount = new Map<CampaignMissionId, number>();

  if (catalog.mapGraph?.edges.length) {
    for (const edge of catalog.mapGraph.edges) {
      const key = campaignMapEdgeKey(edge.fromMissionId, edge.toMissionId);
      edgeMap.set(key, {
        key,
        fromMissionId: edge.fromMissionId,
        toMissionId: edge.toMissionId,
        status: edge.initialStatus ?? "open",
        dynamic: false
      });
      baseIncomingCount.set(edge.toMissionId, (baseIncomingCount.get(edge.toMissionId) ?? 0) + 1);
    }
  } else {
    for (const mission of allMissions) {
      for (const prerequisite of mission.prerequisites) {
        const key = campaignMapEdgeKey(prerequisite, mission.id);
        edgeMap.set(key, {
          key,
          fromMissionId: prerequisite,
          toMissionId: mission.id,
          status: "open",
          dynamic: false
        });
        baseIncomingCount.set(mission.id, (baseIncomingCount.get(mission.id) ?? 0) + 1);
      }
    }
  }

  const state = mapGraphState ?? createEmptyCampaignMapGraphState();
  for (const [originalKey, replacementMissionId] of Object.entries(state.replacedRoutes)) {
    const parsed = parseEdgeKey(originalKey);
    if (!parsed) continue;
    const existing = edgeMap.get(originalKey);
    if (existing) {
      edgeMap.set(originalKey, { ...existing, status: "closed", dynamic: true });
    }
    const replacementKey = campaignMapEdgeKey(parsed.fromMissionId, replacementMissionId);
    edgeMap.set(replacementKey, {
      key: replacementKey,
      fromMissionId: parsed.fromMissionId,
      toMissionId: replacementMissionId,
      status: "open",
      dynamic: true
    });
  }

  for (const [edgeKey, status] of Object.entries(state.routeOverrides)) {
    const parsed = parseEdgeKey(edgeKey);
    if (!parsed) continue;
    edgeMap.set(edgeKey, {
      key: edgeKey,
      fromMissionId: parsed.fromMissionId,
      toMissionId: parsed.toMissionId,
      status,
      dynamic: true
    });
  }

  const edges = [...edgeMap.values()].sort((a, b) => a.key.localeCompare(b.key));
  const incomingByTarget = new Map<CampaignMissionId, ResolvedCampaignMapEdge[]>();
  for (const edge of edges) {
    const list = incomingByTarget.get(edge.toMissionId) ?? [];
    list.push(edge);
    incomingByTarget.set(edge.toMissionId, list);
  }

  const unlocked = new Set<CampaignMissionId>();
  const closed = new Set<CampaignMissionId>();

  for (const mission of allMissions) {
    const incoming = incomingByTarget.get(mission.id) ?? [];
    const hadBaseIncoming = (baseIncomingCount.get(mission.id) ?? 0) > 0;
    const openIncoming = incoming.filter((edge) => edge.status === "open");

    if (incoming.length === 0 && !hadBaseIncoming) {
      unlocked.add(mission.id);
      continue;
    }

    if (openIncoming.length === 0) {
      closed.add(mission.id);
      continue;
    }

    const dynamicOpenCompleted = openIncoming.some(
      (edge) => edge.dynamic && completedMissionIds.has(edge.fromMissionId)
    );
    const allOpenBaseCompleted = openIncoming.every((edge) => completedMissionIds.has(edge.fromMissionId));
    if (dynamicOpenCompleted || allOpenBaseCompleted) {
      unlocked.add(mission.id);
    }
  }

  return {
    edges,
    unlockedMissionIds: allMissions.map((m) => m.id).filter((id) => unlocked.has(id)),
    closedMissionIds: allMissions.map((m) => m.id).filter((id) => closed.has(id)),
    worldFlags: { ...state.worldFlags },
    isMissionUnlocked: (missionId) => unlocked.has(missionId)
  };
}

function canonicalizeMapGraphState(state: CampaignMapGraphState): CampaignMapGraphState {
  return {
    routeOverrides: Object.fromEntries(
      Object.entries(state.routeOverrides).sort(([left], [right]) => left.localeCompare(right))
    ),
    replacedRoutes: Object.fromEntries(
      Object.entries(state.replacedRoutes).sort(([left], [right]) => left.localeCompare(right))
    ),
    worldFlags: Object.fromEntries(
      Object.entries(state.worldFlags).sort(([left], [right]) => left.localeCompare(right))
    ),
    appliedMutationIds: [...new Set(state.appliedMutationIds)].sort()
  };
}

function isValidMissionId(value: unknown): value is CampaignMissionId {
  return typeof value === "string" && VALID_MISSION_IDS.has(value);
}

function parseEdgeKey(
  edgeKey: string
): { readonly fromMissionId: CampaignMissionId; readonly toMissionId: CampaignMissionId } | null {
  const parts = edgeKey.split("->");
  if (parts.length !== 2) return null;
  const [fromMissionId, toMissionId] = parts;
  if (!isValidMissionId(fromMissionId) || !isValidMissionId(toMissionId)) return null;
  return { fromMissionId, toMissionId };
}
