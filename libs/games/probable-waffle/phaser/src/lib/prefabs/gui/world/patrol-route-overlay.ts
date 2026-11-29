import Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { OrderData } from "../../../ai/OrderData";
import { getActorComponent } from "../../../data/actor-component";
import { isFlyingUnit } from "../../../data/game-object-helper";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { PawnAiController } from "../../ai-agents/controller/pawn-ai-controller";
import { NavigationService } from "../../../world/services/navigation.service";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { drawDashedPath } from "./draw-dashed-path";

const RALLY_DEPTH = 100_000;
const RALLY_FRAME = "buildings/misc/rally.png";

/** Draws the primary selected unit’s full patrol leg using its terrain’s navigable route. */
export class PatrolRouteOverlay {
  private readonly startFlag: Phaser.GameObjects.Image;
  private readonly destinationFlag: Phaser.GameObjects.Image;
  private readonly line: Phaser.GameObjects.Graphics;
  private actor?: Phaser.GameObjects.GameObject;
  private order?: OrderData;
  private returning?: boolean;
  private navigationRevision?: number;
  private generation = 0;
  private destroyed = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.line = scene.add.graphics().setDepth(RALLY_DEPTH).setVisible(false);
    this.startFlag = this.createFlag();
    this.destinationFlag = this.createFlag();
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.refresh, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  track(actor: Phaser.GameObjects.GameObject | undefined): void {
    if (this.destroyed || this.actor === actor) return;
    this.actor = actor;
    this.order = undefined;
    this.clear();
    this.refresh();
  }

  /** Only selection, leg changes and completed topology updates invalidate the display path. */
  private refresh(): void {
    const actor = this.actor;
    if (!actor?.active || getActorComponent(actor, HealthComponent)?.killed) {
      if (this.order) this.track(undefined);
      return;
    }
    const order = getActorComponent(actor, PawnAiController)?.blackboard.getCurrentOrder();
    const state = order?.data.patrol;
    if (!state) {
      if (this.order) this.clear();
      this.order = undefined;
      return;
    }

    const navigation = getSceneService(this.scene, NavigationService);
    if (!navigation) return;
    const revision = navigation.getNativeNavigationBoundary()?.completedRebuild;
    if (this.order === order && this.returning === state.returning && this.navigationRevision === revision) return;

    this.order = order;
    this.returning = state.returning;
    this.navigationRevision = revision;
    this.clear();
    const from = state.returning ? state.destination : state.start;
    const to = state.returning ? state.start : state.destination;
    const start = this.toWorld(navigation, from);
    const end = this.toWorld(navigation, to);
    if (!start || !end) return;
    this.startFlag.setPosition(start.x, start.y).setVisible(true);
    this.destinationFlag.setPosition(end.x, end.y).setVisible(true);

    const request = this.generation;
    // Flying units use the movement system's direct route. Ground and water never draw a fallback segment.
    const path = isFlyingUnit(actor)
      ? Promise.resolve([from, to])
      : navigation.findPathForActorBetweenTiles(actor, from, to);
    void path.then(
      (tiles) => {
        if (!tiles?.length || request !== this.generation) return;
        const points = tiles.map((tile) => this.toWorld(navigation, tile));
        if (!points.every((point) => point !== undefined)) return;
        this.line.setVisible(true).lineStyle(2, 0xf1c96c, 0.95);
        drawDashedPath(this.line, points);
      },
      () => {
        // Keep the endpoints visible if a topology change invalidates an in-flight path.
      }
    );
  }

  private toWorld(navigation: NavigationService, tile: Vector2Simple): Vector2Simple | undefined {
    const center = navigation.getTileWorldCenter(tile);
    if (!center) return;
    return { x: center.x, y: center.y - navigation.getNavigableHeightAtTile(tile) };
  }

  private createFlag(): Phaser.GameObjects.Image {
    return this.scene.add
      .image(0, 0, "factions", RALLY_FRAME)
      .setOrigin(0.5, 1)
      .setDepth(RALLY_DEPTH)
      .setVisible(false);
  }

  private clear(): void {
    this.generation++;
    this.line.clear().setVisible(false);
    this.startFlag.setVisible(false);
    this.destinationFlag.setVisible(false);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.generation++;
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.refresh, this);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.line.destroy();
    this.startFlag.destroy();
    this.destinationFlag.destroy();
  }
}
