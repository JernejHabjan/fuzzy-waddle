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
    const positions = Array.from({ length: 9 }, (_, index) => ({
      x: -205 + (index % 3) * 77,
      y: -156 + Math.floor(index / 3) * 58
    }));
    const buttons = positions.map(() => ({ setPosition: jest.fn(), setScale: jest.fn() }));
    Object.assign(actions, {
      actor_actions: buttons,
      neutralActionPositions: positions,
      factionLayout: false,
      factionPanel: { setSkin: (skin: string | undefined) => Boolean(skin) }
    });

    actions.setFactionSkin("tivara");
    expect(buttons[0]?.setPosition).toHaveBeenLastCalledWith(-203, -143);
    expect(buttons[8]?.setPosition).toHaveBeenLastCalledWith(-53, -39);
    expect(buttons.every(({ setScale }) => setScale.mock.lastCall?.[0] === 1.64)).toBe(true);

    actions.setFactionSkin(undefined);
    expect(buttons[0]?.setPosition).toHaveBeenLastCalledWith(-205, -156);
    expect(buttons[8]?.setPosition).toHaveBeenLastCalledWith(-51, -40);
  });
});
