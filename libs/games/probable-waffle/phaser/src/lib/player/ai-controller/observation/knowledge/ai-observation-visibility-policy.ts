import type { AiObservationInformationPolicy } from "./contracts/ai-observation-information-policy";
export type { AiObservationInformationPolicy } from "./contracts/ai-observation-information-policy";
import type { SceneWithAiPlayers } from "./contracts/scene-with-ai-players";
import type Phaser from "phaser";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../../../../data/actor-component";
import { getPlayerRelation, type PlayerRelation } from "../../../../data/player-relation";
import { OwnerComponent } from "../../../../entity/components/owner-component";
import { VisionComponent } from "../../../../entity/components/vision-component";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import type { ActorIndexSystem as ActorIndexSystemType } from "../../../../world/services/ActorIndexSystem";
import type { NavigationService } from "../../../../world/services/navigation.service";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { getGameObjectCurrentTile } from "../../../../data/game-object-helper";
import { DistanceHelper } from "../../../../library/distance-helper";
import { isActorConcealedFromPlayer } from "../../../../entity/components/building/trap-visibility.helper";

/** Resolves and applies the one permitted-knowledge policy for observation projections. */
export class AiObservationVisibilityPolicy {
  private visionSources?: readonly { tile: Vector2Simple; height: number; range: number }[];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly playerNumber: PlayerNumber,
    private readonly ownerIndex?: Pick<ActorIndexSystemType, "getOwnedActors">,
    private readonly ownerNavigation?: Pick<NavigationService, "getCenterTileCoordUnderObject">
  ) {}

  get informationPolicy(): AiObservationInformationPolicy {
    const player = (this.scene as SceneWithAiPlayers).baseGameData?.gameInstance?.players?.find(
      (candidate) => candidate.playerNumber === this.playerNumber
    );
    switch (player?.playerController.data.playerDefinition?.campaignFogPolicy) {
      case "omniscient-ai":
        return "campaign_omniscient";
      case "revealed":
        return "campaign_revealed";
      default:
        return "skirmish";
    }
  }

  relationTo(actor: Phaser.GameObjects.GameObject): PlayerRelation {
    return getPlayerRelation(this.scene, this.playerNumber, getActorComponent(actor, OwnerComponent)?.getOwner());
  }

  /**
   * Own actors are always observable. Concealed enemy traps remain unobservable even
   * under revealed/omniscient fog policies; normal skirmish otherwise requires the same
   * owned vision sources as a human.
   */
  mayObserve(actor: Phaser.GameObjects.GameObject): boolean {
    const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
    if (owner === this.playerNumber) return true;
    if (isActorConcealedFromPlayer(actor, this.playerNumber)) return false;
    if (this.informationPolicy !== "skirmish") return true;

    if (!actor.active || actor.scene !== this.scene) return false;
    const sources = this.getVisionSources();
    if (sources.length === 0) return false;
    const tile = getGameObjectCurrentTile(actor);
    if (!tile) return false;
    const height = DistanceHelper.getFlyingHeightInTiles(actor);
    return sources.some((source) => {
      const horizontal = Math.sqrt((source.tile.x - tile.x) ** 2 + (source.tile.y - tile.y) ** 2);
      return Math.floor(Math.sqrt(horizontal ** 2 + (source.height - height) ** 2)) <= source.range;
    });
  }

  /** Applies the same owned vision ranges to a map effect that has no actor handle. */
  mayObserveTile(tile: Vector2Simple): boolean {
    if (this.informationPolicy !== "skirmish") return true;
    return this.getVisionSources().some(
      ({ tile: source, range }) => Math.floor(Math.hypot(source.x - tile.x, source.y - tile.y)) <= range
    );
  }

  /** Uses the same three-dimensional vision distance as observing a ground actor. */
  mayObserveGroundTile(tile: Vector2Simple): boolean {
    if (this.informationPolicy !== "skirmish") return true;
    return this.getVisionSources().some(
      ({ tile: source, height, range }) => Math.floor(Math.hypot(source.x - tile.x, source.y - tile.y, height)) <= range
    );
  }

  /** One policy instance serves one synchronous observation or diagnostic capture. */
  private getVisionSources() {
    this.visionSources ??=
      (this.ownerIndex ?? getSceneService(this.scene, ActorIndexSystem))
        ?.getOwnedActors(this.playerNumber)
        .flatMap((actor) => {
          if (!actor.active || actor.scene !== this.scene) return [];
          const tile = this.ownerNavigation
            ? this.ownerNavigation.getCenterTileCoordUnderObject(actor)
            : getGameObjectCurrentTile(actor);
          const vision = getActorComponent(actor, VisionComponent);
          return tile && vision
            ? [{ tile, height: DistanceHelper.getFlyingHeightInTiles(actor), range: vision.range }]
            : [];
        }) ?? [];
    return this.visionSources;
  }
}
