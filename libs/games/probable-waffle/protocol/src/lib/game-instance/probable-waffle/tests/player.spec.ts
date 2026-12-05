import { ResourceType } from "../../../probable-waffle/resource-type-definition";
import { ProbableWafflePlayerState } from "../player";

describe("ProbableWafflePlayerState", () => {
  it("starts a standard skirmish player with an equal 500-resource economy", () => {
    expect(new ProbableWafflePlayerState().data.resources).toEqual({
      [ResourceType.Food]: 500,
      [ResourceType.Wood]: 500,
      [ResourceType.Stone]: 500,
      [ResourceType.Minerals]: 500
    });
  });
});
