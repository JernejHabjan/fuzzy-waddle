import Phaser from "phaser";
import { OrderType } from "./order-type";
import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../data/actor-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getSceneService } from "../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../world/services/ActorIndexSystem";
import { SimulationTickService } from "../world/services/simulation-tick.service";
import type { Subscription } from "rxjs";
import type { PatrolOrderState } from "./patrol-order-state";
import { ResourceType, type GameCommandExecution } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ActorId, PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";

export class OrderData {
  constructor(
    public orderType: OrderType,
    public data: {
      targetGameObject?: Phaser.GameObjects.GameObject;
      targetTileLocation?: Vector3Simple;
      /** Selection for a queued air formation, resolved only when this order becomes active. */
      pendingAirFormationActorIds?: readonly ActorId[];
      targetGameObjectId?: string;
      /** Gather target retained while the order's active target is a drop-off building. */
      gatherResume?: { sourceId?: ActorId; resourceType: ResourceType };
      patrol?: PatrolOrderState;
      /** Tile where the current AI pursuit target was first acquired. */
      pursuitTargetOrigin?: Vector3Simple;
      /** Target whose automatic pursuit reached its boundary during this order. */
      pursuitReleasedTargetActorId?: string;
      commandContext?: {
        execution: GameCommandExecution;
        playerNumber: PlayerNumber;
        actorIds: readonly ActorId[];
      };
    } = {}
  ) {}

  static mapFromOrderDataClassToRecord(order: OrderData): Record<string, any> {
    return {
      orderType: order.orderType,
      data: {
        targetTileLocation: order.data.targetTileLocation,
        pendingAirFormationActorIds: order.data.pendingAirFormationActorIds?.slice(),
        ...(order.data.patrol ? { patrol: structuredClone(order.data.patrol) } : {}),
        targetGameObjectId: order.data.targetGameObject
          ? getActorComponent(order.data.targetGameObject, IdComponent)?.id
          : order.data.targetGameObjectId,
        ...(order.data.gatherResume ? { gatherResume: { ...order.data.gatherResume } } : {}),
        ...(order.data.pursuitTargetOrigin ? { pursuitTargetOrigin: { ...order.data.pursuitTargetOrigin } } : {}),
        ...(order.data.pursuitReleasedTargetActorId
          ? { pursuitReleasedTargetActorId: order.data.pursuitReleasedTargetActorId }
          : {}),
        commandContext: order.data.commandContext ? structuredClone(order.data.commandContext) : undefined
      }
    };
  }

  static mapFromRecordToOrderDataClass(record: Record<string, any>, scene: Phaser.Scene): OrderData {
    const orderType = record.orderType as OrderType;
    const data: OrderData["data"] = {};
    if (orderType === OrderType.Patrol && record.data?.patrol) data.patrol = structuredClone(record.data.patrol);
    if (record.data?.targetTileLocation) {
      data.targetTileLocation = record.data.targetTileLocation as Vector3Simple;
    }

    if (
      Array.isArray(record.data?.pendingAirFormationActorIds) &&
      record.data.pendingAirFormationActorIds.every((id: unknown) => typeof id === "string")
    ) {
      data.pendingAirFormationActorIds = [...record.data.pendingAirFormationActorIds];
    }

    if (record.data?.targetGameObjectId) {
      const targetGameObjectId = record.data.targetGameObjectId as string;
      data.targetGameObjectId = targetGameObjectId;
      // Fixes desync from wall-clock restore ordering by resolving actor references on simulation ticks.
      OrderData.resolveTargetGameObjectDeterministic(scene, data, targetGameObjectId);
    }
    const gatherResume = record.data?.gatherResume;
    if (orderType === OrderType.ReturnResources && Object.values(ResourceType).includes(gatherResume?.resourceType)) {
      data.gatherResume = {
        resourceType: gatherResume.resourceType,
        ...(typeof gatherResume.sourceId === "string" ? { sourceId: gatherResume.sourceId } : {})
      };
    }
    if (record.data?.pursuitTargetOrigin) {
      data.pursuitTargetOrigin = record.data.pursuitTargetOrigin as Vector3Simple;
    }
    if (typeof record.data?.pursuitReleasedTargetActorId === "string") {
      data.pursuitReleasedTargetActorId = record.data.pursuitReleasedTargetActorId;
    }
    if (record.data?.commandContext) data.commandContext = structuredClone(record.data.commandContext);
    return new OrderData(orderType, data);
  }

  private static resolveTargetGameObjectDeterministic(
    scene: Phaser.Scene,
    data: { targetGameObject?: Phaser.GameObjects.GameObject; targetTileLocation?: Vector3Simple; targetGameObjectId?: string },
    targetGameObjectId: string
  ): void {
    const actorIndex = getSceneService(scene, ActorIndexSystem);
    const immediateTarget = actorIndex?.getActorById(targetGameObjectId);
    if (immediateTarget) {
      data.targetGameObject = immediateTarget;
      return;
    }

    const simulationTickService = getSceneService(scene, SimulationTickService);
    if (!simulationTickService) {
      return;
    }

    let retries = 0;
    let tickSub: Subscription | undefined;
    const stopResolving = () => {
      tickSub?.unsubscribe();
      tickSub = undefined;
    };

    tickSub = simulationTickService.tick$.subscribe(() => {
      retries++;
      const target = actorIndex?.getActorById(targetGameObjectId);
      if (target) {
        data.targetGameObject = target;
        stopResolving();
        return;
      }
      // Fixes runaway subscriptions when an id never appears after snapshot restore.
      if (retries >= 200) {
        stopResolving();
      }
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stopResolving);
  }
}
