import Phaser from "phaser";
import { Subscription } from "rxjs";
import type { ActorId, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import type { OrderData } from "../../ai/OrderData";
import { getActorComponent } from "../../data/actor-component";
import { getGameObjectRenderedTransform, getGameObjectVisibility } from "../../data/game-object-helper";
import { getCurrentPlayerNumber, getPlayer, isSnapshotApplyInProgress } from "../../data/scene-data";
import { ContainableComponent } from "../../entity/components/building/containable-component";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { OwnerComponent } from "../../entity/components/owner-component";
import { VisionComponent } from "../../entity/components/vision-component";
import { PawnAiController } from "../../prefabs/ai-agents/controller/pawn-ai-controller";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { getFlatViewAdapter } from "../../world/services/flat-view/flat-view-owner";
import { markGameObjectIgnoreSceneLighting } from "../../world/services/lighting/lighting-game-object-meta";
import { NavigationService } from "../../world/services/navigation.service";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { projectMovementOrderRoute, type MovementOrderSegment } from "./movement-order-route";

const postUpdate = Phaser.Scenes.Events.POST_UPDATE ?? "postupdate";
const colors = { move: 0x94ffc8, attack: 0xff916f, action: 0x9de8ff };
const segmentKey = ({ from, to, kind, queued }: MovementOrderSegment): string =>
  `${kind}:${queued}:${from.x},${from.y}:${to.x},${to.y}`;

/** Draws one client-only overlay for the selected player's locally accepted orders. */
export class MovementOrderLinesController {
  private graphics?: Phaser.GameObjects.Graphics;
  private actorIndex?: ActorIndexSystem;
  private selectedIds?: ActorId[];
  private actorIndexSubscriptions = new Subscription();
  private selection: Phaser.GameObjects.GameObject[] = [];
  private renderedKey = "";

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.on(postUpdate, this.render, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private render(): void {
    const playerNumber = getCurrentPlayerNumber(this.scene);
    if (playerNumber === undefined || isSnapshotApplyInProgress(this.scene)) {
      this.selectedIds = undefined;
      this.selection = [];
      this.draw([]);
      return;
    }

    const ids = getPlayer(this.scene)?.getSelection() ?? [];
    if (!ids.length) {
      this.selectedIds = undefined;
      this.selection = [];
      this.draw([]);
      return;
    }
    const nav = getSceneService(this.scene, NavigationService);
    const index = getSceneService(this.scene, ActorIndexSystem);
    if (!nav || !index) {
      this.draw([]);
      return;
    }

    this.bindActorIndex(index);
    if (ids.length !== this.selectedIds?.length || ids.some((id, i) => id !== this.selectedIds?.[i])) {
      this.selectedIds = [...ids];
      this.selection = index.getActorsByIds(this.selectedIds);
    }

    const segments = new Map<string, MovementOrderSegment>();
    for (const actor of this.selection) {
      if (getActorComponent(actor, OwnerComponent)?.getOwner() !== playerNumber) continue;
      const board = getActorComponent(actor, PawnAiController)?.blackboard;
      if (!board) continue;
      const active = board.getCurrentOrder();
      if (!active && !board.anyOrderInQueue()) continue;
      const start = this.visiblePosition(actor);
      if (!start) continue;

      for (const segment of projectMovementOrderRoute(start, active, board.getQueuedOrders(), (order) =>
        this.destination(order, nav)
      )) {
        // Selected units often share waypoints. Draw each shared segment once to prevent overdraw.
        segments.set(segmentKey(segment), segment);
      }
    }
    this.draw([...segments.values()]);
  }

  private bindActorIndex(index: ActorIndexSystem): void {
    if (index === this.actorIndex) return;
    this.actorIndexSubscriptions.unsubscribe();
    this.actorIndexSubscriptions = new Subscription();
    this.actorIndex = index;
    this.selectedIds = undefined;
    this.actorIndexSubscriptions.add(index.actorRegistered.subscribe(this.invalidateSelectedActor));
    this.actorIndexSubscriptions.add(index.actorUnregistered.subscribe(this.invalidateSelectedActor));
  }

  private readonly invalidateSelectedActor = (actor: Phaser.GameObjects.GameObject): void => {
    const id = getActorComponent(actor, IdComponent)?.id;
    if (id && this.selectedIds?.includes(id)) this.selectedIds = undefined;
  };

  private visiblePosition(actor: Phaser.GameObjects.GameObject): Vector2Simple | undefined {
    if (
      actor.scene !== this.scene ||
      !actor.active ||
      getActorComponent(actor, HealthComponent)?.killed ||
      getActorComponent(actor, ContainableComponent)?.isContained() ||
      getActorComponent(actor, VisionComponent)?.visibilityByCurrentPlayer === false
    )
      return undefined;

    const proxy = getFlatViewAdapter(this.scene)?.getFlatProxyVisualBounds(actor);
    if (proxy) return this.roundPoint({ x: proxy.centerX, y: proxy.centerY });
    if (getGameObjectVisibility(actor)?.visible === false) return undefined;
    return this.roundPoint(getGameObjectRenderedTransform(actor));
  }

  private destination(order: OrderData, nav: NavigationService): Vector2Simple | undefined {
    const patrol = order.data.patrol;
    // Attack-move retains its destination while the pawn engages a transient nearby enemy.
    const tile = patrol ? (patrol.returning ? patrol.start : patrol.destination) : order.data.targetTileLocation;
    if (!tile) return order.data.targetGameObject ? this.visiblePosition(order.data.targetGameObject) : undefined;

    const world = nav.getTileWorldCenter(tile);
    return this.roundPoint(world);
  }

  private roundPoint(point: Vector2Simple | null | undefined): Vector2Simple | undefined {
    return point ? { x: Math.round(point.x), y: Math.round(point.y) } : undefined;
  }

  private draw(segments: MovementOrderSegment[]): void {
    // At rest nothing is redrawn. In motion, snapped coordinates avoid subpixel churn.
    const zoom = Math.max(this.scene.cameras.main.zoom, 0.3);
    const key = segments.length ? `${zoom}|${segments.map(segmentKey).join("|")}` : "";
    if (key === this.renderedKey) return;
    this.renderedKey = key;

    if (!segments.length) {
      this.graphics?.clear();
      this.graphics?.setVisible(false);
      return;
    }

    if (!this.graphics) {
      this.graphics = this.scene.add.graphics().setName("movement-order-lines").setDepth(999);
      markGameObjectIgnoreSceneLighting(this.graphics);
    }
    const graphics = this.graphics.clear().setVisible(true);
    for (const segment of segments) {
      this.drawSegment(graphics, segment, zoom);
    }
  }

  private drawSegment(graphics: Phaser.GameObjects.Graphics, segment: MovementOrderSegment, zoom: number): void {
    const { from, to, kind, queued } = segment;
    const width = (queued ? 1 : 2) / zoom;
    if (queued) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dashes = Math.min(32, Math.max(1, Math.ceil((Math.hypot(dx, dy) * zoom) / 12)));
      graphics.lineStyle(width, colors[kind], 0.62);
      for (let i = 0; i < dashes; i++) {
        const a = i / dashes;
        const b = (i + 0.64) / dashes;
        graphics.lineBetween(from.x + dx * a, from.y + dy * a, from.x + dx * b, from.y + dy * b);
      }
      graphics.fillStyle(colors[kind], 0.7).fillCircle(to.x, to.y, 2 / zoom);
    } else {
      graphics.lineStyle(width + 2 / zoom, 0x18202b, 0.6).lineBetween(from.x, from.y, to.x, to.y);
      graphics.lineStyle(width, colors[kind], 0.87).lineBetween(from.x, from.y, to.x, to.y);
    }
  }

  private destroy(): void {
    this.scene.events.off(postUpdate, this.render, this);
    this.actorIndexSubscriptions.unsubscribe();
    this.graphics?.destroy();
    this.graphics = undefined;
    this.selection = [];
    this.selectedIds = undefined;
  }
}
