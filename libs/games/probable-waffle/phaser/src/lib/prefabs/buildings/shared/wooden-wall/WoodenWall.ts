import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import WoodenWallTopRightBottomLeft from "./WoodenWallTopRightBottomLeft";
/* START-USER-IMPORTS */
import { OwnerComponent } from "../../../../entity/components/owner-component";
import { applyTeamColorToGameObject } from "../../../../world/services/team-color-texture.service";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import {
  getIsometricNeighbourDirectionsByTypes,
  getNeighbourDirectionsByTypes
} from "../../../../data/tile-map-helpers";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { ActorDataChangedEvent, setActorData } from "../../../../data/actor-data";
import { getActorComponent } from "../../../../data/actor-component";
import { NavigableComponent } from "../../../../entity/components/movement/navigable-component";
import type { HeightDirectionPortDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-definition";
import type { NavigablePath } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-path";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { SceneLightingService } from "../../../../world/services/lighting/scene-lighting.service";
import { ActorDepthOverlay } from "../../../../world/services/actor-depth-overlay";
import { BUILDING_DAMAGE_OVERLAY_CONTAINER_NAME } from "../../../../entity/components/building/building-damage-visual-presentation";
import { woodenWallDefinition } from "./wooden-wall.definition";
import { StructureTopologyService } from "../../tivara/navigation-topology.events";
import { getStructureNeighbourTypes, registerStructureNeighbourType } from "../../tivara/structure-neighbour-types";
import {
  buildWallAccessDirections,
  buildWallOpenVisualCorners,
  type StructureNeighborDirections,
  toStructureNeighborDirections
} from "../../tivara/structure-topology.model";
import type { WallPrefabKey } from "../../tivara/wall/Wall";
import {
  resolveWoodenWallPrefabDefinition,
  WOODEN_WALL_PREFAB_DEFINITIONS,
  type WoodenWallPrefabDefinition
} from "./wooden-wall-prefab-definitions";
/* END-USER-IMPORTS */

export default class WoodenWall extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 32, y ?? 80.06815881041706);

    // foundation
    const foundation = scene.add.image(0, 0, "factions", "buildings/shared/wooden_wall/foundation/foundation.png");
    foundation.setInteractive(
      new Phaser.Geom.Polygon(
        "-0.9934205307175148 83.52408318472752 -0.6619106331295725 70.26368728120998 27.51643066184519 51.69913301628543 63.31949960134254 71.92123676914967 62.656479806166665 83.52408318472752 28.510960354609008 97.115988985833"
      ),
      Phaser.Geom.Polygon.Contains
    );
    foundation.setOrigin(0.5, 0.8352819626557144);
    foundation.visible = false;
    this.add(foundation);

    // cursor
    const cursor = scene.add.image(0, 0, "factions", "buildings/shared/wooden_wall/wall_top_right_bottom_left.png");
    cursor.setOrigin(0.5, 0.8352819626557144);
    cursor.visible = false;
    this.add(cursor);

    // editorWall
    const editorWall = new WoodenWallTopRightBottomLeft(scene, 0, 0);
    this.add(editorWall);

    this.foundation = foundation;
    this.cursor = cursor;

    /* START-USER-CTR-CODE */
    editorWall.destroy();
    this.updateWall("full");
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private foundation: Phaser.GameObjects.Image;
  private cursor: Phaser.GameObjects.Image;

  /* START-USER-CODE */
  override name = ObjectNames.WoodenWall;

  private wall?: Phaser.GameObjects.GameObject;
  private currentWallKey?: WallPrefabKey;
  private readonly frontOverlay = new ActorDepthOverlay(this);
  private readonly topologyService = new StructureTopologyService(this, {
    onInitialRefresh: this.refreshWallType.bind(this),
    onAdjacentTopologyChanged: this.refreshWallType.bind(this)
  });

  private updateWall(wallKey: WallPrefabKey) {
    if (this.currentWallKey === wallKey) {
      return;
    }
    this.currentWallKey = wallKey;
    this.wall?.destroy();

    const definition = WOODEN_WALL_PREFAB_DEFINITIONS[wallKey];
    this.wall = new definition.prefab(this.scene, 0, 0);
    this.add(this.wall);
    const owner = getActorComponent(this, OwnerComponent);
    if (owner) applyTeamColorToGameObject(this.wall, owner.getVisualColorHex());
    const damageOverlays = this.getByName(BUILDING_DAMAGE_OVERLAY_CONTAINER_NAME);
    if (damageOverlays) {
      this.bringToTop(damageOverlays);
    }
    getSceneService(this.scene, SceneLightingService)?.syncGameObjectTree(this);
    this.syncFrontOverlay(definition);

    this.updateNavigablePath(definition);
  }

  private syncFrontOverlay(definition: WoodenWallPrefabDefinition) {
    if (!definition.frontTexture) {
      this.frontOverlay.setFrame(null);
      return;
    }
    const wallImage = this.wall as unknown as Partial<Phaser.GameObjects.Image> | undefined;
    this.frontOverlay.setFrame({
      texture: "factions",
      frame: definition.frontTexture,
      originX: wallImage?.originX ?? 0.5,
      originY: wallImage?.originY ?? 0.8269193886139364,
      depthOffset: WOODEN_WALL_FRONT_OVERLAY_DEPTH_OFFSET
    });
  }

  private updateNavigablePath(definition: WoodenWallPrefabDefinition) {
    const navigableComponent = getActorComponent(this, NavigableComponent);
    if (!navigableComponent) return;
    navigableComponent.allowNavigablePath(
      this.getAugmentedNavigablePath(definition),
      this.getAugmentedNavigablePorts(definition)
    );
  }

  private getAugmentedNavigablePath(definition: WoodenWallPrefabDefinition): NavigablePath {
    const basePath = { ...definition.navigablePath };
    const elevatedNeighbors = this.cardinalElevatedNeighbors;
    if (elevatedNeighbors.top) basePath.top = true;
    if (elevatedNeighbors.bottom) basePath.bottom = true;
    if (elevatedNeighbors.left) basePath.left = true;
    if (elevatedNeighbors.right) basePath.right = true;
    return basePath;
  }

  private getAugmentedNavigablePorts(
    definition: WoodenWallPrefabDefinition
  ): Partial<Record<keyof NavigablePath, HeightDirectionPortDefinition>> {
    const high = { enterHeight: 64, exitHeight: 64 };
    const path = this.getAugmentedNavigablePath(definition);
    const ports: Partial<Record<keyof NavigablePath, HeightDirectionPortDefinition>> = {};
    for (const direction of Object.keys(path) as (keyof NavigablePath)[]) {
      if (path[direction]) ports[direction] = high;
    }
    return ports;
  }

  private updateCurrentNavigablePath() {
    this.updateNavigablePath(WOODEN_WALL_PREFAB_DEFINITIONS[this.currentWallKey ?? "full"]);
  }

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.cursor)],
      []
    );
    this.on(ActorDataChangedEvent, this.updateCurrentNavigablePath, this);
    this.topologyService.init();
  }

  private refreshWallType() {
    if (!this.active) return;
    const definition = this.getWallDefinitionAccordingToNeighbors();
    const wall = this.wall as unknown as Phaser.GameObjects.Container;
    if (this.cursor.visible) {
      if (this.currentWallKey !== definition.key) {
        this.updateCursor(definition);
      }
    } else if (wall.visible) {
      this.updateWall(definition.key);
    }
    this.updateNavigablePath(definition);
  }

  private getWallDefinitionAccordingToNeighbors(): WoodenWallPrefabDefinition {
    const openCorners = buildWallOpenVisualCorners(this.visualNeighborDirections);
    return resolveWoodenWallPrefabDefinition(openCorners);
  }

  private updateCursor(definition: WoodenWallPrefabDefinition) {
    this.cursor.setFrame(definition.texture);
  }

  private handlePrefabVisibility = (progress: number | null) => {
    const wall = this.wall as unknown as Phaser.GameObjects.Container;
    const wasCursorVisible = this.cursor.visible;
    const wasWallVisible = wall.visible;
    this.cursor.visible = progress === null;
    wall.visible = progress === 100;
    this.foundation.visible = progress !== null && progress < 100;
    this.frontOverlay.setActive(wall.visible);
    if (!wasWallVisible && wall.visible) {
      this.refreshWallType();
    }
    this.topologyService.notifyIfVisibilityChanged(
      [wasCursorVisible, wasWallVisible],
      [this.cursor.visible, wall.visible]
    );
  };

  private get visualNeighborDirections(): StructureNeighborDirections {
    return toStructureNeighborDirections(
      getIsometricNeighbourDirectionsByTypes(this, getStructureNeighbourTypes(), TilemapComponent.tileWidth)
    );
  }

  private get elevatedNeighborDirections(): StructureNeighborDirections {
    return toStructureNeighborDirections(
      getNeighbourDirectionsByTypes(this, getStructureNeighbourTypes(), TilemapComponent.tileWidth)
    );
  }

  private get wallAccessDirections(): StructureNeighborDirections {
    return buildWallAccessDirections(this.elevatedNeighborDirections);
  }

  private get cardinalElevatedNeighbors() {
    const directions = this.wallAccessDirections;
    return {
      top: directions.top,
      bottom: directions.bottom,
      left: directions.left,
      right: directions.right
    };
  }

  override setVisible(value: boolean): this {
    super.setVisible(value);
    this.frontOverlay.syncFromOwner();
    return this;
  }

  override setAlpha(value?: number): this {
    super.setAlpha(value);
    this.frontOverlay.syncFromOwner();
    return this;
  }

  override destroy(fromScene?: boolean) {
    this.off(ActorDataChangedEvent, this.updateCurrentNavigablePath, this);
    this.topologyService.destroy();
    this.frontOverlay.destroy();
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

/**
 * Units standing on a wooden wall sort at `wallY + navigableHeight * 2` (84).
 * Placing the front palisade overlay at `+10` above that (94) keeps it in front of
 * units on this wall while staying behind units on the next wall tile south (100).
 */
export const WOODEN_WALL_FRONT_OVERLAY_DEPTH_OFFSET = woodenWallDefinition.components.navigable.navigableHeight * 2 + 10;

registerStructureNeighbourType(WoodenWall);
