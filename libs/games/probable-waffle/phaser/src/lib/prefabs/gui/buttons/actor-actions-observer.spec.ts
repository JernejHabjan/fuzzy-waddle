import ActorActions from "./ActorActions";

describe("observer actor inspection", () => {
  it("clears player actions instead of constructing commands for the inspected actor", () => {
    const actions = Object.create(ActorActions.prototype);
    const hideAllActions = jest.fn();
    const hideAllIcons = jest.fn();
    Object.assign(actions, { mainSceneWithActors: { isSpectator: true }, hideAllActions, hideAllIcons });

    Reflect.get(actions, "showActorActions").call(actions, {}, [{}]);

    expect(hideAllActions).toHaveBeenCalledTimes(1);
    expect(hideAllIcons).not.toHaveBeenCalled();
  });

  it("lays out all faction slots and restores their authored positions for observers", () => {
    const actions = Object.create(ActorActions.prototype) as ActorActions;
    const positions = Array.from({ length: 12 }, (_, index) => ({
      x: -258 + (index % 4) * 69,
      y: -151 + Math.floor(index / 4) * 55
    }));
    const buttons = positions.map(() => ({ setPosition: jest.fn(), setScale: jest.fn() }));
    Object.assign(actions, {
      actor_actions: buttons,
      neutralActionPositions: positions,
      factionLayout: false,
      factionPanel: { setSkin: (skin: string | undefined) => Boolean(skin) }
    });

    actions.setFactionSkin("tivara");
    expect(buttons[0]?.setPosition).toHaveBeenLastCalledWith(-258, -140);
    expect(buttons[3]?.setPosition).toHaveBeenLastCalledWith(-51, -140);
    expect(buttons[11]?.setPosition).toHaveBeenLastCalledWith(-51, -40);
    expect(buttons.every(({ setScale }) => setScale.mock.lastCall?.[0] === 1.5)).toBe(true);

    actions.setFactionSkin(undefined);
    expect(buttons[0]?.setPosition).toHaveBeenLastCalledWith(-258, -151);
    expect(buttons[11]?.setPosition).toHaveBeenLastCalledWith(-51, -41);
  });
});
