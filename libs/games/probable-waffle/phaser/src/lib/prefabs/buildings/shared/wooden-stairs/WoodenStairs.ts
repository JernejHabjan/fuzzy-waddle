import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import WoodenStairsTopLeft from "./WoodenStairsTopLeft";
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
import type { NavigablePath } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-path";
import type { HeightDirectionPortDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-definition";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { SceneLightingService } from "../../../../world/services/lighting/scene-lighting.service";
import { StructureTopologyService } from "../../tivara/navigation-topology.events";
import { getStructureNeighbourTypes, registerStructureNeighbourType } from "../../tivara/structure-neighbour-types";
import {
  countStructureDirectionMatches,
  type StructureNeighborDirections,
  toStructureNeighborDirections
} from "../../tivara/structure-topology.model";
import type { StairsPrefabKey } from "../../tivara/stairs/Stairs";
import {
  WOODEN_STAIRS_PREFAB_DEFINITIONS,
  WOODEN_STAIRS_PREFAB_LIST,
  type WoodenStairsPrefabDefinition
} from "./wooden-stairs-prefab-definitions";
/* END-USER-IMPORTS */

export default class WoodenStairs extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 32, y ?? 48);

    // cursor
    const cursor = scene.add.image(
      0.03889938974372242,
      -0.04250807446052818,
      "factions",
      "buildings/shared/wooden_stairs/stairs_top_left.png"
    );
    cursor.setOrigin(0.5, 0.75);
    cursor.visible = false;
    this.add(cursor);

    // foundation
    const foundation = scene.add.image(0, -8, "factions", "buildings/shared/wooden_wall/foundation/foundation.png");
    foundation.setInteractive(
      new Phaser.Geom.Polygon(
        "-0.10106595137152397 71.96885109399099 28.877763874655756 54.4686486665849 63.50182029016887 73.47424485118721 63.31364607051934 84.38834959085982 29.06593809430528 97.56054496632676 0.2752824879275302 84.20017537121029"
      ),
      Phaser.Geom.Polygon.Contains
    );
    foundation.setOrigin(0.5, 0.75);
    foundation.visible = false;
    this.add(foundation);

    // editorStairs
    const editorStairs = new WoodenStairsTopLeft(scene, 0.03889938974372242, -0.04250807446052818);
    editorStairs.visible = true;
    this.add(editorStairs);

    this.cursor = cursor;
    this.foundation = foundation;

    /* START-USER-CTR-CODE */
    editorStairs.destroy();
    this.updateStairs("topLeft");
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private cursor: Phaser.GameObjects.Image;
  private foundation: Phaser.GameObjects.Image;

  /* START-USER-CODE */
  override name = ObjectNames.WoodenStairs;
  private stairs?: Phaser.GameObjects.GameObject;
  private currentStairsKey?: StairsPrefabKey;
  private readonly topologyService = new StructureTopologyService(this, {
    onInitialRefresh: this.refreshStairsType.bind(this),
    onAdjacentTopologyChanged: this.refreshStairsType.bind(this)
  });

  private updateStairs(stairsKey: StairsPrefabKey) {
    if (this.currentStairsKey === stairsKey) {
      return;
    }
    this.currentStairsKey = stairsKey;
    this.stairs?.destroy();

    const definition = WOODEN_STAIRS_PREFAB_DEFINITIONS[stairsKey];
    this.stairs = new definition.prefab(this.scene, 0, 0);
    this.add(this.stairs);
    const owner = getActorComponent(this, OwnerComponent);
    if (owner) applyTeamColorToGameObject(this.stairs, owner.getVisualColorHex());
    getSceneService(this.scene, SceneLightingService)?.syncGameObjectTree(this);
    this.updateNavigablePath(definition);
  }

  private updateNavigablePath(definition: WoodenStairsPrefabDefinition) {
    const navigableComponent = getActorComponent(this, NavigableComponent);
    if (!navigableComponent) return;
    navigableComponent.allowNavigablePath(
      this.getAugmentedNavigablePath(definition),
      this.getAugmentedNavigablePorts(definition)
    );
  }

  private getAugmentedNavigablePath(definition: WoodenStairsPrefabDefinition): NavigablePath {
    const basePath = { ...definition.navigablePath };
    const elevatedNeighbors = this.cardinalElevatedNeighbors;
    if (elevatedNeighbors.top) basePath.top = true;
    if (elevatedNeighbors.bottom) basePath.bottom = true;
    if (elevatedNeighbors.left) basePath.left = true;
    if (elevatedNeighbors.right) basePath.right = true;
    return basePath;
  }

  private getAugmentedNavigablePorts(
    definition: WoodenStairsPrefabDefinition
  ): Partial<Record<keyof NavigablePath, HeightDirectionPortDefinition>> {
    const ports = { ...definition.navigablePorts };
    const high = { enterHeight: 64, exitHeight: 64 };
    const elevatedNeighbors = this.cardinalElevatedNeighbors;
    if (elevatedNeighbors.top) ports.top = high;
    if (elevatedNeighbors.bottom) ports.bottom = high;
    if (elevatedNeighbors.left) ports.left = high;
    if (elevatedNeighbors.right) ports.right = high;
    return ports;
  }

  private updateCurrentNavigablePath() {
    this.updateNavigablePath(WOODEN_STAIRS_PREFAB_DEFINITIONS[this.currentStairsKey ?? "topLeft"]);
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

  private refreshStairsType() {
    if (!this.active) return;
    const definition = this.getStairsDefinitionAccordingToNeighbors();
    const stairs = this.stairs as unknown as Phaser.GameObjects.Container;
    if (this.cursor.visible) {
      if (this.currentStairsKey !== definition.key) {
        this.updateCursor(definition);
      }
    } else if (stairs.visible) {
      this.updateStairs(definition.key);
    }
    this.updateNavigablePath(definition);
  }

  private getStairsDefinitionAccordingToNeighbors(): WoodenStairsPrefabDefinition {
    const current = this.currentStairsKey ? WOODEN_STAIRS_PREFAB_DEFINITIONS[this.currentStairsKey] : undefined;
    let bestDefinition = current ?? WOODEN_STAIRS_PREFAB_DEFINITIONS.topLeft;
    let bestScore = 0;

    for (const definition of WOODEN_STAIRS_PREFAB_LIST) {
      const score = countStructureDirectionMatches(this.visualNeighborDirections, definition.upperNeighborCluster);
      if (score > bestScore) {
        bestScore = score;
        bestDefinition = definition;
        continue;
      }
      if (score === bestScore && current?.key === definition.key) {
        bestDefinition = definition;
      }
    }

    return bestScore <= 0 ? WOODEN_STAIRS_PREFAB_DEFINITIONS.topLeft : bestDefinition;
  }

  private updateCursor(definition: WoodenStairsPrefabDefinition) {
    this.cursor.setFrame(definition.texture);
  }

  private handlePrefabVisibility = (progress: number | null) => {
    const stairs = this.stairs as unknown as Phaser.GameObjects.Container;
    const wasCursorVisible = this.cursor.visible;
    const wasStairsVisible = stairs.visible;
    this.cursor.visible = progress === null;
    stairs.visible = progress === 100;
    this.foundation.visible = progress !== null && progress < 100;
    if (!wasStairsVisible && stairs.visible) {
      this.refreshStairsType();
    }
    this.topologyService.notifyIfVisibilityChanged(
      [wasCursorVisible, wasStairsVisible],
      [this.cursor.visible, stairs.visible]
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

  private get cardinalElevatedNeighbors() {
    const directions = this.elevatedNeighborDirections;
    return {
      top: directions.top,
      bottom: directions.bottom,
      left: directions.left,
      right: directions.right
    };
  }

  override destroy(fromScene?: boolean) {
    this.off(ActorDataChangedEvent, this.updateCurrentNavigablePath, this);
    this.topologyService.destroy();
    super.destroy(fromScene);
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

registerStructureNeighbourType(WoodenStairs);
