import Phaser from "phaser";
import { BehaviourTree, State } from "mistreevous";
import { Subscription } from "rxjs";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { ObjectNames, ProbableWafflePlayerType } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../data/actor-component";
import { ActorTranslateComponent } from "../../../entity/components/movement/actor-translate-component";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { NavigationService } from "../../../world/services/navigation.service";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { getAmbientTargets } from "../behavior/ambient-targets";
import { nearestActor } from "../behavior/nearest-actor";
import { escapePoint } from "../behavior/escape-point";
import { isPositionedActor } from "../behavior/positioned-actor";
import { reactToNearby } from "../behavior/proximity-behavior";

const SHARK_TREE = `root { selector { action [AvoidBoat] action [ChasePrey] action [Wander] } }`;
const STEP_TICKS = 10;
const MOVE_INTERVAL_TICKS = 40;
const BOAT_RADIUS = 160;
const PREY_RADIUS = 320;
const MIN_CHASE_DISTANCE = 64;

/** Host chooses destinations; the command relay applies each movement to every simulation peer. */
export class SharkBehavior {
  [propertyName: string]: unknown;

  private readonly tree: BehaviourTree;
  private tickSubscription?: Subscription;
  private lastMoveTick = -MOVE_INTERVAL_TICKS;
  private lastKind = "";
  private tick = 0;
  private previousX: number;
  private previousY: number;
  private destroyed = false;

  constructor(private readonly shark: Phaser.GameObjects.Sprite) {
    this.previousX = shark.x;
    this.previousY = shark.y;
    this.tree = new BehaviourTree(SHARK_TREE, this);
    const clock = getSceneService(shark.scene, SimulationTickService);
    this.tickSubscription = clock?.tick$.subscribe((tick) => {
      if (!shark.active) return;
      this.tick = tick;
      this.updateDirection();
      if (tick % STEP_TICKS !== 0) return;
      if (shark.scene instanceof ProbableWaffleScene && shark.scene.isHost) {
        this.tree.reset();
        this.tree.step();
      }
    });
    shark.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    shark.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  AvoidBoat(): State {
    const actors = getSceneService(this.shark.scene, ActorIndexSystem)?.getAllIdActors() ?? [];
    const boats = actors
      .filter(isPositionedActor)
      .filter(
        (actor) =>
          actor.active &&
          actor.name !== ObjectNames.Shark &&
          getActorComponent(actor, ActorTranslateComponent)?.actorTranslateDefinition.movementTerrainType ===
            MovementTerrainType.Water
      );
    return reactToNearby(
      () => nearestActor(this.shark, boats, BOAT_RADIUS, () => true),
      (boat) => {
        const point = escapePoint(this.shark, boat, BOAT_RADIUS);
        this.moveToWorld("avoid", point.x, point.y);
      }
    );
  }

  ChasePrey(): State {
    return reactToNearby(
      () =>
        nearestActor(
          this.shark,
          getAmbientTargets(this.shark.scene),
          PREY_RADIUS,
          // A coincident bird makes a zero-distance MOVE and would otherwise suppress the wander action.
          (bird) => bird.active && Math.hypot(bird.x - this.shark.x, bird.y - this.shark.y) >= MIN_CHASE_DISTANCE
        ),
      (bird) => this.moveToWorld("chase", bird.x, bird.y)
    );
  }

  Wander(): State {
    // Host-local randomness chooses only a command destination; it never consumes shared simulation RNG.
    if (this.tick - this.lastMoveTick >= MOVE_INTERVAL_TICKS || this.lastKind !== "wander") {
      const angle = Math.random() * Math.PI * 2;
      this.moveToWorld("wander", this.shark.x + Math.cos(angle) * 192, this.shark.y + Math.sin(angle) * 192);
    }
    return State.SUCCEEDED;
  }

  /** The atlas contains eight fin directions; face a heading immediately. */
  private setDirection(dx: number, dy: number): void {
    if (Math.hypot(dx, dy) < 1) return;
    const directions = ["e", "se", "s", "sw", "w", "nw", "n", "ne"];
    const index = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
    this.shark.setFrame(`Shark/fin/${directions[index]}.png`);
  }

  /** Keep the fin aligned with actual displacement for non-host peers and mid-route turns. */
  private updateDirection(): void {
    const dx = this.shark.x - this.previousX;
    const dy = this.shark.y - this.previousY;
    this.previousX = this.shark.x;
    this.previousY = this.shark.y;
    this.setDirection(dx, dy);
  }

  private moveToWorld(kind: string, x: number, y: number): void {
    if (this.lastKind === kind && this.tick - this.lastMoveTick < MOVE_INTERVAL_TICKS) return;
    const scene = this.shark.scene;
    if (!(scene instanceof ProbableWaffleScene) || !scene.isHost) return;
    const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
    // The water grid needs integer indices. Keep out-of-bounds indices so the
    // nearby-water search can still resolve destinations just beyond the map edge.
    const rawTile = tilemap?.worldToTileXY(x, y, true);
    const navigation = getSceneService(scene, NavigationService);
    const tile =
      rawTile && navigation?.isTileNavigable(rawTile, MovementTerrainType.Water)
        ? rawTile
        : rawTile && navigation?.findNearestWaterTile(rawTile, 4);
    const id = getActorComponent(this.shark, IdComponent)?.id;
    const playerNumber = scene.isSpectator
      ? scene.players.find(
          (player) => player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.AI
        )?.playerNumber
      : scene.playerOrNull?.playerNumber;
    const bus = getSceneService(scene, CommandBusService);
    if (!tile || !id || playerNumber == null || !bus) return;
    const command = {
      type: "MOVE",
      playerNumber,
      actorIds: [id],
      queue: false,
      tileVec3: { x: tile.x, y: tile.y, z: 0 },
      worldVec3: { x, y, z: 0 }
    } as const;
    const intentId = `ambient-shark:${id}:${this.tick}`;
    const receipt = scene.isSpectator
      ? bus.dispatchAi(command, { intentId, effectId: intentId, commitmentKey: intentId })
      : bus.dispatch(command);
    if (receipt.status !== "dispatched") return;
    this.setDirection(x - this.shark.x, y - this.shark.y);
    this.lastMoveTick = this.tick;
    this.lastKind = kind;
  }

  private destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.tickSubscription?.unsubscribe();
    this.shark.scene?.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.shark.off(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
  }
}
