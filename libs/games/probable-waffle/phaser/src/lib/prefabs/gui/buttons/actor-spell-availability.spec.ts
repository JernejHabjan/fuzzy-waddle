import ActorActions from "./ActorActions";
import ActorAction from "./ActorAction";
import type { ActorActionSetup } from "./actor-action-setup";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import * as actorComponents from "../../../data/actor-component";
import * as sceneComponents from "../../../world/services/scene-component-helpers";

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
