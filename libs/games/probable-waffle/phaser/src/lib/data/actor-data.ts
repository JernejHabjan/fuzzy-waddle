import Phaser from "phaser";
import { getPwActorDefinition } from "../prefabs/definitions/actor-definitions";
import { type ActorDefinition } from "@fuzzy-waddle/probable-waffle-protocol";
import { VisionComponent } from "../entity/components/vision-component";
import { InfoComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/info-component";
import { ObjectDescriptorComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/object-descriptor-component";
import { OwnerComponent } from "../entity/components/owner-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { SelectableComponent } from "../entity/components/selectable-component";
import { HealthComponent } from "../entity/components/combat/components/health-component";
import { AttackComponent } from "../entity/components/combat/components/attack-component";
import { ProductionCostComponent } from "../entity/components/production/production-cost-component";
import { ContainableComponent } from "../entity/components/building/containable-component";
import { RequirementsComponent } from "../entity/components/requirements-component";
import { BuilderComponent } from "../entity/components/construction/builder-component";
import { GathererComponent } from "../entity/components/resource/gatherer-component";
import { ActorTranslateComponent } from "../entity/components/movement/actor-translate-component";
import { MovementSystem } from "../entity/systems/movement.system";
import { ColliderComponent } from "../entity/components/movement/collider-component";
import { ContainerComponent } from "../entity/components/building/container-component";
import { ResourceDrainComponent } from "../entity/components/resource/resource-drain-component";
import { ProductionComponent } from "../entity/components/production/production-component";
import { ResourceSourceComponent } from "../entity/components/resource/resource-source-component";
import { PawnAiController } from "../prefabs/ai-agents/controller/pawn-ai-controller";
import { ConstructionSiteComponent } from "../entity/components/construction/construction-site-component";
import { getActorComponent } from "./actor-component";
import { DepthHelper } from "../world/services/depth.helper";
import { ActionSystem } from "../entity/systems/action.system";
import { HealingComponent } from "../entity/components/combat/components/healing-component";
import { AudioActorComponent } from "../entity/components/actor-audio/audio-actor-component";
import { AnimationActorComponent } from "../entity/components/animation/animation-actor-component";
import { ShipAnimationComponent } from "../entity/components/animation/ship-animation-component";
import { applyCampaignLook } from "../prefabs/characters/campaign/campaign-looks";
import { RepresentableComponent } from "../entity/components/representable-component";
import { FlyingComponent } from "../entity/components/movement/flying-component";
import { NavigableComponent } from "../entity/components/movement/navigable-component";
import { HousingComponent } from "../entity/components/building/housing-component";
import { HousingCostComponent } from "../entity/components/building/housing-cost-component";
import { MovementDecalCursorService } from "../entity/components/movement/movement-decal-cursor.service";
import { getSceneService } from "../world/services/scene-component-helpers";
import { SceneActorCreator } from "../world/services/scene-actor-creator";
import { StatusEffectComponent } from "../entity/components/status-effect/status-effect-component";
import { StatusEffectVisualComponent } from "../entity/components/status-effect/status-effect-visual-component";
import { StatusEffectUiComponent } from "../entity/components/status-effect/status-effect-ui-component";
import { SpellComponent } from "../entity/components/combat/components/spell-component";
import { SpellCastingSystem } from "../entity/systems/spell-casting.system";
import { ResearchComponent } from "../entity/components/research/research-component";
import { QueueComponent } from "../entity/components/queue/queue-component";
import { LevelComponent } from "../entity/components/level/level-component";
import { TendableComponent } from "../entity/components/tendable/tendable-component";
import { QueueCommandSystem } from "../entity/systems/queue-command.system";
import { ScenarioActorReferenceComponent } from "../campaign/scenario/scenario-actor-reference.component";
import { HealthRegenerationComponent } from "../entity/components/combat/components/health-regeneration-component";
import { GateComponent } from "../entity/components/building/gate-component";
import { TrapComponent } from "../entity/components/building/trap-component";
import { DrawbridgeComponent } from "../entity/components/building/drawbridge-component";
import { createDrawbridgeSnappable } from "../entity/components/building/drawbridge-placement-helper";
import { SnappableComponent } from "../entity/components/building/snappable-component";
import { MoatComponent } from "../entity/components/building/moat-component";
import { TunnelHoleComponent } from "../entity/components/building/tunnel-hole-component";
import { TunnelTransitGroupComponent } from "../entity/components/building/tunnel-transit-group-component";
import { TerritoryEmitterComponent } from "../entity/components/building/territory-emitter-component";
/**
 * Defines the game object alias used by this module. Keep values in this named domain so linked APIs and
 * storage boundaries do not drift into an unconstrained primitive.
 */
type GameObject = Phaser.GameObjects.GameObject;

import { ConvertibleComponent } from "../entity/components/convertible-component";
import { fenceSceneResourceHistory } from "./scene-resource-observation";
export const ActorDataKey = "actorData";
export class ActorData {
  constructor(
    public readonly components: Map<new (...args: any[]) => any, any>,
    public readonly systems: Map<new (...args: any[]) => any, any>
  ) {}
}

/**
 * Sets the actor data - appends the components and systems to the actor.
 */
export function setActorData(
  actor: Phaser.GameObjects.GameObject,
  components: any[],
  systems: any[],
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  let actorData = actor.getData(ActorDataKey) as ActorData;
  if (actorData) {
    components.forEach((component) => actorData.components.set(component.constructor, component));
    systems.forEach((system) => actorData.systems.set(system.constructor, system));
  } else {
    const componentMap = new Map(components.map((c) => [c.constructor, c]));
    const systemMap = new Map(systems.map((s) => [s.constructor, s]));
    actorData = new ActorData(componentMap, systemMap);
    actor.setData(ActorDataKey, actorData);
  }
  applyActorDefinitionToActor(actor, actorDefinition);
  actor.emit(ActorDataChangedEvent, actorData);
}

export function applyActorDefinitionToActor(
  actor: Phaser.GameObjects.GameObject,
  actorDefinition?: Partial<ActorDefinition>
) {
  if (!actorDefinition) return;
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  if (actorDefinition.id) getActorComponent(actor, IdComponent)?.setData(actorDefinition.id);
  if (actorDefinition.scenario)
    getActorComponent(actor, ScenarioActorReferenceComponent)?.setData(actorDefinition.scenario);
  if (actorDefinition.representable)
    getActorComponent(actor, RepresentableComponent)?.setData(actorDefinition.representable);
  if (actorDefinition.owner) getActorComponent(actor, OwnerComponent)?.setData(actorDefinition.owner);
  if (actorDefinition.selected) getActorComponent(actor, SelectableComponent)?.setData(actorDefinition.selected);
  if (actorDefinition.constructionSite)
    getActorComponent(actor, ConstructionSiteComponent)?.setData(actorDefinition.constructionSite);
  if (actorDefinition.housing) getActorComponent(actor, HousingComponent)?.setData(actorDefinition.housing);
  // Restore the loadout before restoring any pending attack, whose index belongs to that loadout.
  const look = actorDefinition.campaignLook;
  if (typeof look === "string") applyCampaignLook(actor, look);
  if (actorDefinition.health) getActorComponent(actor, HealthComponent)?.setData(actorDefinition.health);
  if (actorDefinition.vision) getActorComponent(actor, VisionComponent)?.setData(actorDefinition.vision);
  if (actorDefinition.attack) getActorComponent(actor, AttackComponent)?.setData(actorDefinition.attack);
  if (actorDefinition.healing) getActorComponent(actor, HealingComponent)?.setData(actorDefinition.healing);
  if (actorDefinition.builder) getActorComponent(actor, BuilderComponent)?.setData(actorDefinition.builder);
  if (actorDefinition.gatherer) getActorComponent(actor, GathererComponent)?.setData(actorDefinition.gatherer);
  if (actorDefinition.container) getActorComponent(actor, ContainerComponent)?.setData(actorDefinition.container);
  if (actorDefinition.gate) getActorComponent(actor, GateComponent)?.setData(actorDefinition.gate);
  if (actorDefinition.trap) getActorComponent(actor, TrapComponent)?.setData(actorDefinition.trap);
  if (actorDefinition.snappable) getActorComponent(actor, SnappableComponent)?.setData(actorDefinition.snappable);
  if (actorDefinition.moat) getActorComponent(actor, MoatComponent)?.setData(actorDefinition.moat);
  if (actorDefinition.territoryEmitter)
    getActorComponent(actor, TerritoryEmitterComponent)?.setData(actorDefinition.territoryEmitter);
  if (actorDefinition.resourceDrain)
    getActorComponent(actor, ResourceDrainComponent)?.setData(actorDefinition.resourceDrain);
  if (actorDefinition.resourceSource)
    getActorComponent(actor, ResourceSourceComponent)?.setData(actorDefinition.resourceSource);
  if (actorDefinition.production)
    getActorComponent(actor, ProductionComponent)?.setData(
      actorDefinition.production,
      actorDefinition.sharedQueue === undefined
    );
  if (actorDefinition.research)
    getActorComponent(actor, ResearchComponent)?.setData(
      actorDefinition.research,
      actorDefinition.sharedQueue === undefined
    );
  if (actorDefinition.sharedQueue) QueueComponent.createSharedQueue(actor).setSnapshotData(actorDefinition.sharedQueue);
  if (actorDefinition.representable)
    getActorComponent(actor, RepresentableComponent)?.setData(actorDefinition.representable);
  if (actorDefinition.blackboard) getActorComponent(actor, PawnAiController)?.setData(actorDefinition.blackboard);
  if (actorDefinition.spell) getActorComponent(actor, SpellComponent)?.setData(actorDefinition.spell);
  if (actorDefinition.statusEffects)
    getActorComponent(actor, StatusEffectComponent)?.setData(actorDefinition.statusEffects);
  if (actorDefinition.level) getActorComponent(actor, LevelComponent)?.setData(actorDefinition.level);
  if (actorDefinition.tendable) getActorComponent(actor, TendableComponent)?.setData(actorDefinition.tendable);
  if (actorDefinition.convertible) getActorComponent(actor, ConvertibleComponent)?.setData(actorDefinition.convertible);

  DepthHelper.setActorDepth(actor);
}

function gatherCoreActorData(actor: Phaser.GameObjects.GameObject): { components: any[]; systems: any[] } {
  const definition = getPwActorDefinition(actor.name, null);
  if (!definition) {
    throw new Error(`Actor definition for ${actor.name} not found.`);
  }

  const componentDefinitions = definition.components;
  const bridge = componentDefinitions?.drawbridge && new DrawbridgeComponent(actor, componentDefinitions.drawbridge);
  const components = [
    new IdComponent(),
    new ScenarioActorReferenceComponent(),
    ...(componentDefinitions?.objectDescriptor
      ? [new ObjectDescriptorComponent(componentDefinitions.objectDescriptor)]
      : []),
    ...(componentDefinitions?.representable
      ? [new RepresentableComponent(actor, componentDefinitions.representable)]
      : []),
    ...(componentDefinitions?.requirements
      ? [new RequirementsComponent(actor, componentDefinitions.requirements)]
      : []),
    ...(componentDefinitions?.productionCost
      ? [new ProductionCostComponent(actor, componentDefinitions.productionCost)]
      : []),
    ...(componentDefinitions?.housingCost ? [new HousingCostComponent(actor, componentDefinitions.housingCost)] : []),
    ...(componentDefinitions?.housing ? [new HousingComponent(actor, componentDefinitions.housing)] : []),
    ...(componentDefinitions?.gate ? [new GateComponent(actor, componentDefinitions.gate)] : []),
    ...(bridge ? [bridge, createDrawbridgeSnappable(actor, bridge)] : []),
    ...(componentDefinitions?.moat ? [new MoatComponent(actor, componentDefinitions.moat)] : []),
    ...(componentDefinitions?.audio ? [new AudioActorComponent(actor, componentDefinitions.audio)] : [])
  ];

  return { components, systems: [] };
}

function gatherConstructingActorData(actor: Phaser.GameObjects.GameObject): { components: any[]; systems: any[] } {
  const definition = getPwActorDefinition(actor.name, null);
  if (!definition) {
    throw new Error(`Actor definition for ${actor.name} not found.`);
  }

  const componentDefinitions = definition.components;
  const components = [
    ...(componentDefinitions?.owner ? [new OwnerComponent(actor, componentDefinitions.owner)] : []),
    ...(componentDefinitions?.vision ? [new VisionComponent(actor, componentDefinitions.vision)] : []),
    ...(componentDefinitions?.info ? [new InfoComponent(componentDefinitions.info)] : []),
    ...(componentDefinitions?.constructable
      ? [new ConstructionSiteComponent(actor, componentDefinitions.constructable)]
      : []),
    ...(componentDefinitions?.trap ? [new TrapComponent(actor, componentDefinitions.trap)] : []),
    ...(componentDefinitions?.territoryEmitter
      ? [new TerritoryEmitterComponent(actor, componentDefinitions.territoryEmitter)]
      : []),
    ...(componentDefinitions?.production ? [new ProductionComponent(actor, componentDefinitions.production)] : []),
    ...(componentDefinitions?.research ? [new ResearchComponent(actor, componentDefinitions.research)] : []),
    ...(componentDefinitions?.selectable ? [new SelectableComponent(actor, componentDefinitions.selectable)] : []),
    ...(componentDefinitions?.health ? [new HealthComponent(actor, componentDefinitions.health)] : []),
    ...(componentDefinitions?.collider ? [new ColliderComponent(actor, componentDefinitions.collider)] : [])
  ];

  return { components, systems: [] };
}

function gatherCompletedActorData(actor: Phaser.GameObjects.GameObject): { components: any[]; systems: any[] } {
  const definition = getPwActorDefinition(actor.name, null);
  if (!definition) {
    throw new Error(`Actor definition for ${actor.name} not found.`);
  }

  const componentDefinitions = definition.components;
  const components = [
    ...(componentDefinitions?.attack ? [new AttackComponent(actor, componentDefinitions.attack)] : []),
    ...(componentDefinitions?.containable ? [new ContainableComponent(actor)] : []),
    ...(componentDefinitions?.container ? [new ContainerComponent(actor, componentDefinitions.container)] : []),
    ...(componentDefinitions?.resourceDrain
      ? [new ResourceDrainComponent(actor, componentDefinitions.resourceDrain)]
      : []),
    ...(componentDefinitions?.resourceSource
      ? [new ResourceSourceComponent(actor, componentDefinitions.resourceSource)]
      : []),
    ...(componentDefinitions?.healing ? [new HealingComponent(actor, componentDefinitions.healing)] : []),
    ...(componentDefinitions?.healthRegeneration
      ? [new HealthRegenerationComponent(actor, componentDefinitions.healthRegeneration)]
      : []),
    ...(componentDefinitions?.health && !componentDefinitions?.trap
      ? [new StatusEffectComponent(actor), new StatusEffectVisualComponent(actor), new StatusEffectUiComponent(actor)]
      : []),
    ...(componentDefinitions?.spell ? [new SpellComponent(actor, componentDefinitions.spell)] : []),
    ...(componentDefinitions?.builder ? [new BuilderComponent(actor, componentDefinitions.builder)] : []),
    ...(componentDefinitions?.gatherer ? [new GathererComponent(actor, componentDefinitions.gatherer)] : []),
    ...(componentDefinitions?.translatable
      ? [new ActorTranslateComponent(actor, componentDefinitions.translatable), new MovementDecalCursorService(actor)]
      : []),
    ...(componentDefinitions?.flying ? [new FlyingComponent(actor, componentDefinitions.flying)] : []),
    ...(componentDefinitions?.navigable ? [new NavigableComponent(actor, componentDefinitions.navigable)] : []),
    ...(componentDefinitions?.animatable ? [new AnimationActorComponent(actor, componentDefinitions.animatable)] : []),
    ...(componentDefinitions?.shipAnimatable
      ? [new ShipAnimationComponent(actor, componentDefinitions.shipAnimatable)]
      : []),
    ...(componentDefinitions?.aiControlled ? [new PawnAiController(actor, componentDefinitions.aiControlled)] : []),
    ...(componentDefinitions?.level ? [new LevelComponent(actor, componentDefinitions.level)] : []),
    ...(componentDefinitions?.tendable ? [new TendableComponent(actor, componentDefinitions.tendable)] : []),
    ...(componentDefinitions?.tunnelHole ? [new TunnelHoleComponent(actor, componentDefinitions.tunnelHole)] : []),
    ...(componentDefinitions?.tunnelTransitGroup
      ? [new TunnelTransitGroupComponent(actor, componentDefinitions.tunnelTransitGroup)]
      : [])
  ];

  const systemDefinitions = definition.systems;
  const systems = [
    ...(componentDefinitions?.production || componentDefinitions?.research ? [new QueueCommandSystem(actor)] : []),
    ...(systemDefinitions?.movement ? [new MovementSystem(actor)] : []),
    ...(systemDefinitions?.action ? [new ActionSystem(actor)] : []),
    ...(systemDefinitions?.spellCasting ? [new SpellCastingSystem(actor)] : [])
  ];
  return { components, systems };
}

function gatherFullActorData(actor: Phaser.GameObjects.GameObject): { components: any[]; systems: any[] } {
  const coreData = gatherCoreActorData(actor);
  const mandatoryData = gatherConstructingActorData(actor);
  const completedActorData = gatherCompletedActorData(actor);
  return {
    components: [...coreData.components, ...mandatoryData.components, ...completedActorData.components],
    systems: [...coreData.systems, ...mandatoryData.systems, ...completedActorData.systems]
  };
}

export function setCoreActorDataFromName(
  actor: Phaser.GameObjects.GameObject,
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  const { components, systems } = gatherCoreActorData(actor);
  setActorData(actor, components, systems, actorDefinition);
}

export function setConstructingActorDataFromName(
  actor: Phaser.GameObjects.GameObject,
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  const { components, systems } = gatherConstructingActorData(actor);
  setActorData(actor, components, systems, actorDefinition);
}

export function setFullActorDataFromName(
  actor: Phaser.GameObjects.GameObject,
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  const actorData = gatherFullActorData(actor);
  if (actorDefinition?.convertible) {
    actorData.components.push(
      new ConvertibleComponent(actor, {
        detectionRange: actorDefinition.convertible.detectionRange ?? 8,
        checkInterval: actorDefinition.convertible.checkInterval ?? 500
      })
    );
  }
  setActorData(actor, actorData.components, actorData.systems, actorDefinition);
}

export function upgradeFromCoreToConstructingActorData(
  actor: Phaser.GameObjects.GameObject,
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  const actorData = actor.getData(ActorDataKey) as ActorData;
  if (!actorData) {
    setConstructingActorDataFromName(actor, actorDefinition);
    return;
  }

  const upgradeData = gatherConstructingActorData(actor);
  for (const component of upgradeData.components) {
    actorData.components.set(component.constructor, component);
  }
  for (const system of upgradeData.systems) {
    actorData.systems.set(system.constructor, system);
  }

  applyActorDefinitionToActor(actor, actorDefinition);
  const sceneActorCreator = getSceneService(actor.scene, SceneActorCreator);
  if (!sceneActorCreator) {
    throw new Error("SceneActorCreator not found in scene");
  }
  sceneActorCreator.registerAndSaveNewActor(actor);

  actor.emit(ActorDataChangedEvent, actorData);
}

export function upgradeFromConstructingToFullActorData(
  actor: Phaser.GameObjects.GameObject,
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  const actorData = actor.getData(ActorDataKey) as ActorData;
  if (!actorData) {
    setFullActorDataFromName(actor, actorDefinition);
    return;
  }

  const upgradeData = gatherCompletedActorData(actor);
  for (const component of upgradeData.components) {
    actorData.components.set(component.constructor, component);
  }
  for (const system of upgradeData.systems) {
    actorData.systems.set(system.constructor, system);
  }

  applyActorDefinitionToActor(actor, actorDefinition);

  actor.emit(ActorDataChangedEvent, actorData);
}

export function addActorComponent(
  actor: Phaser.GameObjects.GameObject,
  component: any,
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  const actorData = actor.getData(ActorDataKey) as ActorData;
  actorData.components.set(component.constructor, component);
  applyActorDefinitionToActor(actor, actorDefinition);
  actor.emit(ActorDataChangedEvent, actorData);
}

export function addActorSystem(
  actor: Phaser.GameObjects.GameObject,
  system: any,
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  const actorData = actor.getData(ActorDataKey) as ActorData;
  actorData.systems.set(system.constructor, system);
  applyActorDefinitionToActor(actor, actorDefinition);
  actor.emit(ActorDataChangedEvent, actorData);
}

export function removeActorComponent(
  actor: Phaser.GameObjects.GameObject,
  component: any,
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  const actorData = actor.getData(ActorDataKey) as ActorData;
  // Callers may pass either a component class constructor (e.g. ColliderComponent) or an instance.
  const componentKey = typeof component === "function" ? component : component.constructor;
  actorData.components.delete(componentKey);
  applyActorDefinitionToActor(actor, actorDefinition);
  actor.emit(ActorDataChangedEvent, actorData);
}

export function removeActorSystem(
  actor: Phaser.GameObjects.GameObject,
  system: any,
  actorDefinition?: Partial<ActorDefinition>
) {
  fenceSceneResourceHistory(actor.scene, "resource_actor_components_change");
  const actorData = actor.getData(ActorDataKey) as ActorData;
  const systemKey = typeof system === "function" ? system : system.constructor;
  actorData.systems.delete(systemKey);
  applyActorDefinitionToActor(actor, actorDefinition);
  actor.emit(ActorDataChangedEvent, actorData);
}

export const ActorDataChangedEvent = "actorDataChanged";
