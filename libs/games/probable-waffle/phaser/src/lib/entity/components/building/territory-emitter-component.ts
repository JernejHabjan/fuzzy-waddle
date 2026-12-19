import Phaser from "phaser";
import type { Subscription } from "rxjs";
import {
  ConstructionStateEnum,
  type TerritoryEmitterComponentData
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { TerritoryEmitterDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/territory-emitter-definition";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectCurrentTile, onObjectReady } from "../../../data/game-object-helper";
import { HealthComponent } from "../combat/components/health-component";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { OwnerComponent } from "../owner-component";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { TerritoryService } from "../../../world/services/territory/territory.service";

const DEFAULT_SPREAD_RATE = 1.4;
const DEFAULT_RECEDE_RATE = 1.8;
const DEFAULT_CONSTRUCTION_SEED_RADIUS = 1.0;

/**
 * Actor component that projects faction Sand/Snow territory from an owning structure
 * (`Sandhold`, `Olival`, `FrostForge`, `Emberstone`) and recedes it on destruction.
 */
export class TerritoryEmitterComponent {
  private constructionSubscription?: Subscription;
  private emitterId?: string;
  private savedData?: Partial<TerritoryEmitterComponentData>;
  private attached = false;
  private registered = false;
  private receding = false;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public readonly definition: TerritoryEmitterDefinition
  ) {
    // Wait until both scene initialization and ADDED_TO_SCENE complete so sibling components
    // (OwnerComponent, ConstructionSiteComponent, IdComponent, RepresentableComponent) are attached.
    onObjectReady(this.gameObject, this.attachToTerritoryService, this, null);

    this.gameObject.once(HealthComponent.KilledEvent, this.handleKilled);
    this.gameObject.once(Phaser.GameObjects.Events.DESTROY, this.handleDestroy);
  }

  getData(): TerritoryEmitterComponentData {
    const territoryService = this.gameObject.scene
      ? getSceneService(this.gameObject.scene, TerritoryService)
      : undefined;
    const record = this.emitterId ? territoryService?.grid.getEmitter(this.emitterId) : undefined;
    if (record) {
      return {
        currentRadius: record.currentRadius,
        settled: Math.abs(record.currentRadius - record.maxRadius) <= 0.01,
        claimOrder: record.claimOrder
      };
    }
    return {
      currentRadius: this.savedData?.currentRadius,
      settled: this.savedData?.settled,
      claimOrder: this.savedData?.claimOrder
    };
  }

  setData(data: Partial<TerritoryEmitterComponentData>): void {
    this.savedData = { ...data };
    if (this.registered) {
      this.syncRegistration();
    }
  }

  private attachToTerritoryService(): void {
    if (this.attached || this.receding || !this.gameObject.active || !this.gameObject.scene) return;
    if (getActorComponent(this.gameObject, HealthComponent)?.killed) return;
    this.attached = true;

    const construction = getActorComponent(this.gameObject, ConstructionSiteComponent);
    const constructionState = construction?.getData().state;
    if (construction && constructionState !== ConstructionStateEnum.Finished) {
      this.constructionSubscription = construction.constructionStateChanged.subscribe((state) => {
        if (state === ConstructionStateEnum.Constructing && !this.registered) {
          this.syncRegistration();
        } else if (state === ConstructionStateEnum.Finished) {
          this.onConstructionFinished();
        }
      });
      // Do not paint territory for unvalidated NotStarted sites that may be immediately rejected.
      if (constructionState === ConstructionStateEnum.NotStarted && !this.savedData?.currentRadius) {
        return;
      }
    }

    this.syncRegistration();
  }

  private syncRegistration(): void {
    const territoryService = getSceneService(this.gameObject.scene, TerritoryService);
    const owner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    const tile = getGameObjectCurrentTile(this.gameObject);
    if (!territoryService || owner === undefined || !tile) return;

    const id = getActorComponent(this.gameObject, IdComponent)?.id ?? `emitter:${tile.x}:${tile.y}:${this.gameObject.name}`;
    if (this.emitterId && this.emitterId !== id) {
      territoryService.removeEmitterImmediate(this.emitterId);
    }
    this.emitterId = id;

    const construction = getActorComponent(this.gameObject, ConstructionSiteComponent);
    const isFinished = !construction || construction.getData().state === ConstructionStateEnum.Finished;
    const seedRadius = this.definition.constructionSeedRadius ?? DEFAULT_CONSTRUCTION_SEED_RADIUS;
    const targetRadius = isFinished ? this.definition.radius : seedRadius;

    let initialRadius: number;
    if (this.savedData?.currentRadius !== undefined) {
      initialRadius = this.savedData.currentRadius;
    } else if (this.savedData?.settled) {
      initialRadius = this.definition.radius;
    } else if (isFinished) {
      // Pre-placed bases on map start settle immediately; freshly completed buildings grow from seed.
      initialRadius = this.registered ? seedRadius : this.definition.radius;
    } else {
      initialRadius = 0.25;
    }

    territoryService.registerEmitter({
      id,
      ownerPlayerNumber: owner,
      biome: this.definition.biome,
      centerX: tile.x + 0.5,
      centerY: tile.y + 0.5,
      maxRadius: this.definition.radius,
      currentRadius: initialRadius,
      targetRadius,
      spreadRateTilesPerSecond: this.definition.spreadRateTilesPerSecond ?? DEFAULT_SPREAD_RATE,
      recedeRateTilesPerSecond: this.definition.recedeRateTilesPerSecond ?? DEFAULT_RECEDE_RATE,
      claimOrder: this.savedData?.claimOrder
    });
    this.registered = true;
  }

  private onConstructionFinished(): void {
    if (this.receding || !this.gameObject.scene) return;
    const territoryService = getSceneService(this.gameObject.scene, TerritoryService);
    if (!territoryService) return;

    if (!this.registered) {
      this.syncRegistration();
    }
    if (this.emitterId) {
      territoryService.setEmitterTargetRadius(this.emitterId, this.definition.radius);
    }
    this.constructionSubscription?.unsubscribe();
    this.constructionSubscription = undefined;
  }

  private readonly handleKilled = (): void => {
    this.beginReceding();
  };

  private readonly handleDestroy = (): void => {
    this.constructionSubscription?.unsubscribe();
    this.constructionSubscription = undefined;
    this.beginReceding();
  };

  private beginReceding(): void {
    if (this.receding || !this.emitterId || !this.gameObject.scene) return;
    this.receding = true;
    const territoryService = getSceneService(this.gameObject.scene, TerritoryService);
    territoryService?.startReceding(this.emitterId);
  }
}
