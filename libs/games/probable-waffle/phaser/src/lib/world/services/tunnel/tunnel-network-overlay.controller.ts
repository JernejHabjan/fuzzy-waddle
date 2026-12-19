import type Phaser from "phaser";
import type { Subscription } from "rxjs";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectCurrentTile } from "../../../data/game-object-helper";
import { getCurrentPlayerNumber, getSelectedActors, listenToSelectionEvents } from "../../../data/scene-data";
import { getSceneService } from "../scene-component-helpers";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { NavigationService } from "../navigation.service";
import { TunnelHoleComponent } from "../../../entity/components/building/tunnel-hole-component";
import { TunnelTransitGroupComponent } from "../../../entity/components/building/tunnel-transit-group-component";
import { canPlayerUseTunnelHole, findTunnelPath } from "./tunnel-network-actor-helpers";

/**
 * Renders dashed underground connecting lines between all land-connected allied
 * tunnel holes whenever at least one allied tunnel hole or transit group is selected.
 */
export class TunnelNetworkOverlayController {
  private selectionSubscription?: Subscription;
  private overlayGraphics?: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene) {}

  bind(): void {
    if (this.selectionSubscription) return;
    if (!(this.scene instanceof ProbableWaffleScene) || !this.scene.communicator?.playerChanged) return;
    this.selectionSubscription = listenToSelectionEvents(this.scene)?.subscribe(() => this.refresh());
    this.refresh();
  }

  refresh(): void {
    if (!(this.scene instanceof ProbableWaffleScene) || !this.scene.add?.graphics) return;
    const viewerPlayer = getCurrentPlayerNumber(this.scene);
    if (viewerPlayer === undefined) {
      this.clearGraphics();
      return;
    }

    const selectedActors = getSelectedActors(this.scene);
    const hasSelectedTunnel = selectedActors.some(
      (actor) =>
        canPlayerUseTunnelHole(this.scene, viewerPlayer, actor) ||
        !!getActorComponent(actor, TunnelTransitGroupComponent)
    );
    if (!hasSelectedTunnel) {
      this.clearGraphics();
      return;
    }

    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    const nav = getSceneService(this.scene, NavigationService);
    if (!actorIndex || !nav) {
      this.clearGraphics();
      return;
    }

    const holes: Array<{ id: string; tile: Vector2Simple }> = [];
    for (const actor of actorIndex.getAllIdActors()) {
      if (!canPlayerUseTunnelHole(this.scene, viewerPlayer, actor)) continue;
      const holeComp = getActorComponent(actor, TunnelHoleComponent);
      if (!holeComp || holeComp.isDestructionHandled()) continue;
      const id = getActorComponent(actor, IdComponent)?.id;
      const tile = getGameObjectCurrentTile(actor);
      if (id && tile) {
        holes.push({ id, tile });
      }
    }

    if (holes.length < 2) {
      this.clearGraphics();
      return;
    }

    const graphics = this.ensureGraphics();
    graphics.clear();

    for (let i = 0; i < holes.length; i++) {
      for (let j = i + 1; j < holes.length; j++) {
        const path = findTunnelPath(this.scene, holes[i]!.tile, holes[j]!.tile);
        if (!path || path.length < 2) continue;
        this.drawTunnelPath(graphics, nav, path);
      }
    }
    graphics.setVisible(true);
  }

  destroy(): void {
    this.selectionSubscription?.unsubscribe();
    this.selectionSubscription = undefined;
    this.overlayGraphics?.destroy();
    this.overlayGraphics = undefined;
  }

  private ensureGraphics(): Phaser.GameObjects.Graphics {
    if (!this.overlayGraphics) {
      this.overlayGraphics = this.scene.add.graphics();
      this.overlayGraphics.setDepth(5);
    }
    return this.overlayGraphics;
  }

  private clearGraphics(): void {
    this.overlayGraphics?.clear();
    this.overlayGraphics?.setVisible(false);
  }

  private drawTunnelPath(
    graphics: Phaser.GameObjects.Graphics,
    nav: NavigationService,
    pathTiles: Vector2Simple[]
  ): void {
    const points = pathTiles.map((tile) => nav.getTileWorldCenter(tile)).filter((pt): pt is Vector2Simple => !!pt);
    if (points.length < 2) return;

    graphics.lineStyle(5, 0xd99b43, 0.22);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      graphics.lineBetween(a.x, a.y, b.x, b.y);
    }

    graphics.lineStyle(2, 0xf2c166, 0.7);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const midX = a.x + (b.x - a.x) * 0.65;
      const midY = a.y + (b.y - a.y) * 0.65;
      graphics.lineBetween(a.x, a.y, midX, midY);
    }
  }
}
