import type { ProbableWaffleScene } from "../../../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../../../data/actor-component";
import { ScenePlayerHelpers } from "../../../../../data/scene-player-helpers";
import { ConstructionSiteComponent } from "../../../../../entity/components/construction/construction-site-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import type { ActorIndexSystem } from "../../../../../world/services/ActorIndexSystem";

/** Use the same live owned-building predicate as the ordinary loss checker, once at paused setup. */
export function captureAiRuntimeLossBuildings(
  scene: ProbableWaffleScene,
  index: Pick<ActorIndexSystem, "getActorById">
): readonly { readonly playerNumber: number; readonly actorIds: readonly string[] }[] | null {
  try {
    const grouped = ScenePlayerHelpers.getActorsByPlayer(scene).actorsByPlayer;
    if (scene.players.length > 16 || [...grouped.values()].reduce((total, actors) => total + actors.length, 0) > 256)
      throw new Error("loss_building_scope_overflow");
    const players = scene.players.map((player) => {
      const playerNumber = player.playerNumber;
      if (playerNumber === undefined) throw new Error("loss_building_player_missing");
      const ids = (grouped.get(playerNumber) ?? []).flatMap((actor) => {
        if (!getActorComponent(actor, ConstructionSiteComponent)) return [];
        const id = getActorComponent(actor, IdComponent)?.id;
        if (!id || actor.scene !== scene || index.getActorById(id) !== actor)
          throw new Error("loss_building_identity_unavailable");
        return [id];
      });
      if (ids.length > 256 || new Set(ids).size !== ids.length) throw new Error("loss_building_identity_invalid");
      return { playerNumber, actorIds: ids.sort() };
    }).sort((left, right) => left.playerNumber - right.playerNumber);
    if (new Set(players.map((player) => player.playerNumber)).size !== players.length)
      throw new Error("loss_building_player_duplicate");
    return players;
  } catch {
    // Missing legacy or unindexed objects cannot establish the victory premise.
    return null;
  }
}
