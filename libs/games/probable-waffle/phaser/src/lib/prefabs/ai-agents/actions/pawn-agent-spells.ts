import Phaser from "phaser";
import { State } from "mistreevous";
import { getActorComponent } from "../../../data/actor-component";
import { VisionComponent } from "../../../entity/components/vision-component";
import { getActorSystem } from "../../../data/actor-system";
import type { CastSpellCommand } from "@fuzzy-waddle/probable-waffle-protocol";
import type { SpellData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-data";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { SpellComponent } from "../../../entity/components/combat/components/spell-component";
import { SpellCastingSystem } from "../../../entity/systems/spell-casting.system";
import { spellDefinitions } from "../../../entity/components/combat/spell-definitions";
import { NavigationService } from "../../../world/services/navigation.service";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";

/** Owns autocast target selection and shared spell command dispatch.
 * Actor-local collaborators own no subscriptions, timers or saved state; the controller owns their lifetime.
 */
export class PawnAgentSpells {
  constructor(private readonly gameObject: Phaser.GameObjects.GameObject) {}

  HasSpellComponent(): boolean {
    return !!getActorComponent(this.gameObject, SpellComponent);
  }

  HasAutocastSpellReady(): boolean {
    return this.findAutocast() !== undefined;
  }

  CastAutocastSpell(): State {
    const candidate = this.findAutocast();
    if (!candidate) return State.FAILED;

    const commandBus = getSceneService(this.gameObject.scene, CommandBusService);
    const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
    const ownerId = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    if (!commandBus || !actorId || ownerId === undefined) return State.FAILED;

    const receipt = commandBus.dispatch({
      type: "CAST_SPELL",
      playerNumber: ownerId,
      actorIds: [actorId],
      ...candidate
    });
    return receipt.status === "dispatched" ? State.SUCCEEDED : State.FAILED;
  }

  /** Readiness and dispatch use the same search so unusable targets cannot occupy the autocast action. */
  private findAutocast(): Pick<CastSpellCommand, "spellType" | "targetObjectId" | "tileVec3"> | undefined {
    const spells = getActorComponent(this.gameObject, SpellComponent);
    const casting = getActorSystem(this.gameObject, SpellCastingSystem);
    const vision = getActorComponent(this.gameObject, VisionComponent);
    const navigation = getSceneService(this.gameObject.scene, NavigationService);
    if (!spells || !casting || !navigation) return undefined;

    for (const spellType of spells.availableSpells) {
      if (!spells.isAutocastEnabled(spellType) || !casting.canCastSpell(spellType)) continue;
      const spell = spellDefinitions[spellType];
      const relation = autocastTargetRelation(spell);
      if (!relation) continue;

      const candidates =
        relation === "enemy"
          ? (vision?.getVisibleEnemiesByDistance() ?? [])
          : relation === "ally"
            ? [...(vision?.getVisibleFriendlies() ?? []), this.gameObject]
            : [this.gameObject];
      for (const actor of candidates) {
        if (!casting.canAffectTarget(spellType, actor)) continue;
        const health = getActorComponent(actor, HealthComponent);
        if (relation !== "enemy" && (!health?.alive || health.healthIsFull)) continue;
        const tile = navigation.getCenterTileCoordUnderObject(actor);
        if (!tile) continue;

        if (spell.targeting.mode === "self" && spell.targeting.radius) {
          const casterTile = navigation.getCenterTileCoordUnderObject(this.gameObject);
          if (!casterTile) continue;
          if (Math.hypot(tile.x - casterTile.x, tile.y - casterTile.y) > spell.targeting.radius) continue;
          const tileVec3 = { ...casterTile, z: 0 };
          if (casting.isValidTarget(spellType, tileVec3)) {
            return { spellType, tileVec3 };
          }
          continue;
        }

        const tileVec3 = { ...tile, z: 0 };
        const targetObjectId = spell.targeting.mode === "unit" ? getActorComponent(actor, IdComponent)?.id : undefined;
        if (casting.isValidTarget(spellType, tileVec3, targetObjectId)) {
          return { spellType, tileVec3, ...(targetObjectId ? { targetObjectId } : {}) };
        }
      }
    }
    return undefined;
  }
}

/** Autocast chooses a candidate from vision. Shared target validation still decides whether it can cast. */
export function autocastTargetRelation(spellData: Pick<SpellData, "targeting">): "enemy" | "ally" | "self" | null {
  const { targeting } = spellData;
  if (targeting.mode === "teleport") return null;
  if (targeting.mode === "self") {
    if (targeting.filter?.enemies) return "enemy";
    if (targeting.filter?.allies) return "ally";
    return "self";
  }
  if (targeting.filter?.enemies) return "enemy";
  if (targeting.filter?.allies) return "ally";
  return targeting.filter?.self ? "self" : null;
}
