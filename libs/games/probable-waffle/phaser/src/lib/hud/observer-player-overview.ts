import type Phaser from "phaser";
import {
  GameSetupHelpers,
  getEffectiveMaxHousing,
  getMapMaxPlayers,
  resolveUnitCap,
  type ObjectNames,
  type ObserverPlayerOverview
} from "@fuzzy-waddle/probable-waffle-protocol";
import {
  QueueItemType,
  type UnifiedQueueItem
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/queue/queue-item";
import { researchDefinitions } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/research/research-definitions";
import type { ProbableWaffleScene } from "../core/probable-waffle.scene";
import { getActorComponent } from "../data/actor-component";
import { getCanonicalActorNameCached } from "../data/tech-tree/canonical-actor-name";
import { HealthComponent } from "../entity/components/combat/components/health-component";
import { ActorTranslateComponent } from "../entity/components/movement/actor-translate-component";
import { QueueComponent } from "../entity/components/queue/queue-component";
import { getPwActorDefinition } from "../prefabs/definitions/actor-definitions";
import type { ActorIndexSystem } from "../world/services/ActorIndexSystem";

type ProductionRow = Omit<ObserverPlayerOverview["production"][number], "progress" | "queued"> & {
  progress: number[];
  queued?: number;
};

function actorDetails(actorName: ObjectNames) {
  const info = getPwActorDefinition(actorName, null)?.components?.info;
  return { name: info?.name ?? actorName, icon: info?.smallImage };
}

function productionRow(item: UnifiedQueueItem): ProductionRow | undefined {
  if (item.type === QueueItemType.Production && item.productionData) {
    const actorName = getCanonicalActorNameCached(item.productionData.actorName);
    return { id: `unit:${actorName}`, kind: "unit", ...actorDetails(actorName), progress: [], queued: 0 };
  }
  if (item.type === QueueItemType.Research && item.researchData) {
    const research = researchDefinitions[item.researchData];
    return {
      id: `research:${item.researchData}`,
      kind: research?.unlocksSpell ? "spell research" : "research",
      name: research?.name ?? item.researchData,
      icon: research?.icon,
      progress: []
    };
  }
  return undefined;
}

function summarizeOwnedActors(
  scene: ProbableWaffleScene,
  actors: ReadonlySet<Phaser.GameObjects.GameObject> | undefined
) {
  const counts = new Map<ObjectNames, number>();
  const production = new Map<string, ProductionRow>();
  for (const actor of actors ?? []) {
    if (actor.scene !== scene || getActorComponent(actor, HealthComponent)?.killed) continue;
    if (getActorComponent(actor, ActorTranslateComponent)) {
      const name = getCanonicalActorNameCached(actor.name);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }

    const queueComponent = getActorComponent(actor, QueueComponent);
    for (const lane of queueComponent?.queues ?? []) {
      lane.queuedItems.forEach((item, index) => {
        const row = productionRow(item);
        if (!row) return;
        const entry = production.get(row.id) ?? row;
        if (index === 0) {
          const progress = queueComponent?.getQueueProgress(lane) ?? 0;
          entry.progress.push(Math.max(0, Math.min(100, Math.floor(progress))));
        } else if (entry.queued !== undefined) {
          entry.queued++;
        }
        production.set(entry.id, entry);
      });
    }
  }

  return {
    army: Array.from(counts, ([id, count]) => ({ id, count, ...actorDetails(id) })).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
    production: Array.from(production.values(), (row) => ({
      ...row,
      progress: row.progress.sort((a, b) => b - a)
    })).sort((a, b) => a.name.localeCompare(b.name))
  };
}

/** Project each roster slot from the authoritative economy and ownership index. */
export function readObserverPlayerOverviews(
  scene: ProbableWaffleScene,
  actorIndex: ActorIndexSystem
): readonly ObserverPlayerOverview[] {
  const owned = actorIndex.getOwnedActorsByPlayers();
  const gameMode = scene.baseGameData.gameInstance.gameMode;
  const maxPlayers = getMapMaxPlayers(scene.mapInfo.mapInfo);
  const cap = resolveUnitCap(gameMode?.data.mapTuning?.unitCap);

  return scene.players
    .flatMap((player) => {
      const number = player.playerNumber;
      if (number === undefined || number <= 0) return [];
      const { resources, housing } = player.playerState.data;
      return [
        {
          playerNumber: number,
          name: player.playerController.data.playerDefinition?.player.playerName || `Player ${number}`,
          color: GameSetupHelpers.getHexColorForPlayer(number, maxPlayers, scene.gameInstanceId),
          resources: { ...resources },
          supply: { used: housing.currentHousing, capacity: getEffectiveMaxHousing(housing.maxHousing, cap) },
          ...summarizeOwnedActors(scene, owned.get(number))
        }
      ];
    })
    .sort((a, b) => a.playerNumber - b.playerNumber);
}
