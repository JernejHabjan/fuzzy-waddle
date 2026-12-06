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
});
