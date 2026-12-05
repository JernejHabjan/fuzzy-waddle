import ActorActions from "./ActorActions";
import ActorAction from "./ActorAction";
import type { ActorActionSetup } from "./actor-action-setup";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import * as actorComponents from "../../../data/actor-component";
import * as sceneComponents from "../../../world/services/scene-component-helpers";
import * as selection from "../../../data/selection-helpers";
import * as sceneData from "../../../data/scene-data";
import { PlayerActionsHandler } from "../../../player/human-controller/player-actions-handler";
import { SpellComponent } from "../../../entity/components/combat/components/spell-component";
import { OwnerComponent } from "../../../entity/components/owner-component";

describe("spell action availability", () => {
  it("suppresses the cooldown overlay while locked and restores it on unlock", () => {
    const button = Object.create(ActorAction.prototype) as any;
    button.setDisabled = jest.fn();
    button.setVisible = jest.fn();
    button.setShortcutLabel = jest.fn();
    button.setLockIndicator = jest.fn();
    button.setCooldownProgress = jest.fn();
    button.setAutocastIndicator = jest.fn();

    button.setup({ visible: true, availability: "locked", cooldownProgress: 40, cooldownRemaining: 3000 });
    expect(button.setLockIndicator).toHaveBeenLastCalledWith(true);
    expect(button.setCooldownProgress).toHaveBeenLastCalledWith(undefined, 3000);
    button.setup({ visible: true, availability: "cooldown", cooldownProgress: 40, cooldownRemaining: 3000 });
    expect(button.setLockIndicator).toHaveBeenLastCalledWith(false);
    expect(button.setCooldownProgress).toHaveBeenLastCalledWith(40, 3000);
  });

  it("routes the displayed key through the selected spell button and its availability guards", () => {
    const actor = {};
    const cast = jest.fn();
    let researched = false;
    let canCast = false;
    const spell = {
      availableSpells: [SpellType.Snowstorm],
      isSpellResearched: () => researched,
      canCastSpell: () => canCast,
      getCooldownProgress: () => 100,
      getCooldownRemaining: () => 0,
      isAutocastEnabled: () => false
    };
    jest.spyOn(actorComponents, "getActorComponent").mockImplementation((_, type) => {
      if (type === SpellComponent) return spell as never;
      if (type === OwnerComponent) return { getOwner: () => 1 } as never;
      return undefined;
    });
    jest.spyOn(sceneData, "getCurrentPlayerNumber").mockReturnValue(1);
    jest.spyOn(selection, "getPrimarySelectedActor").mockReturnValue({
      selectedActors: [actor],
      actorsByPriority: [actor],
      primaryActor: actor
    } as never);
    jest.spyOn(sceneComponents, "getSceneService").mockReturnValue({ startCastingSpell: { emit: cast } } as never);

    let setup: ActorActionSetup | undefined;
    const button = {
      visible: true,
      setup: (value: ActorActionSetup) => (setup = value),
      triggerAction: () => setup?.action?.()
    };
    const hud = Object.create(ActorActions.prototype) as any;
    hud.actor_actions = [button];
    hud.spellShortcuts = new Map();
    hud.playerActionsHandler = { getListHotkeys: () => ["q"] };
    hud.mainSceneWithActors = {};
    hud.showSpellIcons(actor, [], 0);

    const handler = Object.create(PlayerActionsHandler.prototype) as any;
    handler.HOTKEYS = ["q"];
    handler.scene = {
      isSpectator: false,
      baseGameData: { gameInstance: { gameInstanceMetadata: { isReplay: () => false } } },
      events: { emit: (_event: string, selected: object, index: number) => hud.onSpellShortcut(selected, index) }
    };
    handler.primarySelectedActor = actor;
    const event = { code: "KeyQ", preventDefault: jest.fn() };
    handler.onKeyDown(event);
    expect(cast).not.toHaveBeenCalled();
    researched = true;
    handler.onKeyDown(event);
    expect(cast).not.toHaveBeenCalled();
    canCast = true;
    handler.onKeyDown(event);
    expect(cast).toHaveBeenCalledWith(SpellType.Snowstorm);
    expect(event.preventDefault).toHaveBeenCalledTimes(3);
    handler.externalModalOpen = true;
    handler.onKeyDown(event);
    expect(cast).toHaveBeenCalledTimes(1);
    hud.onSpellShortcut({}, 0);
    expect(cast).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });

  it("keeps slots stable and guards casting and autocast through research and cooldown transitions", () => {
    let researched = false;
    let canCast = false;
    const toggleAutocast = jest.fn();
    const cast = jest.fn();
    const spell = {
      availableSpells: [SpellType.Snowstorm, SpellType.Firestorm],
      isSpellResearched: (type: SpellType) => type === SpellType.Firestorm || researched,
      canCastSpell: (type: SpellType) => type === SpellType.Firestorm || canCast,
      getCooldownProgress: () => 40,
      getCooldownRemaining: () => 3000,
      isAutocastEnabled: () => false,
      toggleAutocast
    };
    jest.spyOn(actorComponents, "getActorComponent").mockReturnValue(spell as never);
    jest.spyOn(sceneComponents, "getSceneService").mockReturnValue({ startCastingSpell: { emit: cast } } as never);
    const setups: ActorActionSetup[] = [];
    const actions = [0, 1].map((i) => ({
      setup: (setup: ActorActionSetup) => (setups[i] = setup),
      setAutocastIndicator: jest.fn()
    }));
    const hud = Object.create(ActorActions.prototype) as any;
    hud.actor_actions = actions;
    hud.spellShortcuts = new Map();
    hud.mainSceneWithActors = {};
    hud.playerActionsHandler = { getListHotkeys: () => ["q", "w"] };
    const refresh = () => hud.showSpellIcons({}, [], 0);

    expect(refresh()).toBe(2);
    expect(setups[0]).toMatchObject({ availability: "locked", visible: true, disabled: true, shortcut: "q" });
    expect(setups[0]!.tooltipInfo?.unmetRequirements?.researchTypes).toContain(ResearchType.SnowstormSpell);
    expect(setups[1]).toMatchObject({ availability: "ready", shortcut: "w" });
    setups[0]!.action?.();
    setups[0]!.onRightClick?.();
    expect(cast).not.toHaveBeenCalled();
    expect(toggleAutocast).not.toHaveBeenCalled();

    researched = true;
    refresh();
    expect(setups[0]).toMatchObject({ availability: "cooldown", disabled: true, cooldownRemaining: 3000 });
    setups[0]!.action?.();
    setups[0]!.onRightClick?.();
    expect(cast).not.toHaveBeenCalled();
    expect(toggleAutocast).toHaveBeenCalledWith(SpellType.Snowstorm);

    canCast = true;
    refresh();
    expect(setups[0]).toMatchObject({ availability: "ready", disabled: false });
    setups[0]!.action?.();
    expect(cast).toHaveBeenCalledWith(SpellType.Snowstorm);
    jest.restoreAllMocks();
  });
});
