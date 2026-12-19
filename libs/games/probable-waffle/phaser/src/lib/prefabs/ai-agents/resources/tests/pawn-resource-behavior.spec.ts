import { BehaviourTree, State } from "mistreevous";
import { PawnResourceBehaviorMdsl } from "../pawn-resource-behavior.mdsl";

/** Real resource branches with controlled physical predicates; no fake elapsed growth or native credit is claimed. */
function fixture(full: boolean, ripe: boolean, tendable = true, initialOrder = "gather", initialCargo = full) {
  let order = initialOrder;
  let carrying = initialCargo;
  const agent = {
    PlayerOrderIs: (kind: string) => kind === order,
    TargetHasTendableComponent: () => tendable,
    GrowthReady: () => ripe,
    GrowthPercentBelow: () => !ripe,
    TargetHasResources: () => ripe,
    TargetExists: () => true,
    TargetIsAlive: jest.fn(() => true),
    HasHarvestComponent: () => true,
    ValidateResourceDelivery: jest.fn(() => State.FAILED),
    NeedsGatherDropOff: jest.fn(() => full),
    HasCarriedResources: () => carrying,
    SelfIsAlive: () => true,
    CooldownReady: () => true,
    InRange: () => State.SUCCEEDED,
    AssignSelfAsTender: jest.fn(() => State.SUCCEEDED),
    MoveToRandomSpotOnTarget: jest.fn(() => State.SUCCEEDED),
    PlaySeedingAnimation: () => State.SUCCEEDED,
    PlayTendingAnimation: () => State.SUCCEEDED,
    AcquireNewResourceSource: jest.fn(() => State.SUCCEEDED),
    AcquireNewResourceDrain: jest.fn(() => State.SUCCEEDED),
    Stop: jest.fn(() => State.SUCCEEDED),
    AssignDropOffResourcesOrder: jest.fn(() => {
      order = "returnResources";
      return State.SUCCEEDED;
    }),
    AssignGatherResourcesOrder: jest.fn(() => {
      order = "gather";
      return State.SUCCEEDED;
    }),
    LeaveConstructionSiteOrCurrentContainer: () => State.SUCCEEDED,
    MoveToTarget: () => State.SUCCEEDED,
    GatherResource: jest.fn(() => State.SUCCEEDED),
    DropOffResources: jest.fn(() => {
      carrying = false;
      return State.SUCCEEDED;
    })
  };
  const tree = new BehaviourTree(
    `root { selector { branch [Gather] branch [ReturnResources] } }\n${PawnResourceBehaviorMdsl}`,
    agent,
    { getDeltaTime: () => 0.1 }
  );
  return { agent, tree };
}

describe("native resource branch ordering", () => {
  it("delivers a partial restored pack before resuming gathering", () => {
    const { agent, tree } = fixture(false, true, false, "returnResources", true);
    tree.step();
    expect(agent.DropOffResources).toHaveBeenCalledTimes(1);
    expect(agent.AssignGatherResourcesOrder).not.toHaveBeenCalled();
    tree.step();
    expect(agent.AssignGatherResourcesOrder).toHaveBeenCalledTimes(1);
  });

  it("resumes gathering when the return order has no cargo", () => {
    const { agent, tree } = fixture(false, true, false, "returnResources", false);
    tree.step();
    expect(agent.AssignGatherResourcesOrder).toHaveBeenCalledTimes(1);
    expect(agent.DropOffResources).not.toHaveBeenCalled();
  });

  it("resumes gathering when the drain disappears after delivery", () => {
    const { agent, tree } = fixture(false, true, false, "returnResources", false);
    agent.TargetIsAlive.mockReturnValue(false);
    tree.step();
    expect(agent.AssignGatherResourcesOrder).toHaveBeenCalledTimes(1);
    expect(agent.AcquireNewResourceDrain).not.toHaveBeenCalled();
  });

  it.each([false, true])("returns a full pack before tending/reacquiring a Field with ripe=%s", (ripe) => {
    const { agent, tree } = fixture(true, ripe);
    tree.step();
    expect(agent.AssignDropOffResourcesOrder).toHaveBeenCalledTimes(1);
    expect(agent.AssignSelfAsTender).not.toHaveBeenCalled();
    expect(agent.AcquireNewResourceSource).not.toHaveBeenCalled();
    expect(agent.GatherResource).not.toHaveBeenCalled();
    tree.step();
    expect(agent.DropOffResources).toHaveBeenCalledTimes(1);
  });

  it("returns a full non-crop pack before looking for a replacement depleted source", () => {
    const { agent, tree } = fixture(true, false, false);
    tree.step();
    expect(agent.AssignDropOffResourcesOrder).toHaveBeenCalledTimes(1);
    expect(agent.AcquireNewResourceSource).not.toHaveBeenCalled();
  });

  it("continues tending an unripe Field while the pack has room", () => {
    const { agent, tree } = fixture(false, false);
    tree.step();
    expect(agent.AssignSelfAsTender).toHaveBeenCalledTimes(1);
    expect(agent.AssignDropOffResourcesOrder).not.toHaveBeenCalled();
    expect(agent.GatherResource).not.toHaveBeenCalled();
  });

  it("drops incompatible partial cargo before assigning a tender or harvesting", () => {
    const { agent, tree } = fixture(false, false, true, "gather", true);
    agent.NeedsGatherDropOff.mockReturnValue(true);
    tree.step();
    expect(agent.AssignDropOffResourcesOrder).toHaveBeenCalledTimes(1);
    expect(agent.AssignSelfAsTender).not.toHaveBeenCalled();
    expect(agent.GatherResource).not.toHaveBeenCalled();
  });

  it("delivers a partial pack from a depleted non-crop source before reacquisition", () => {
    const { agent, tree } = fixture(false, false, false, "gather", true);
    tree.step();
    expect(agent.AssignDropOffResourcesOrder).toHaveBeenCalledTimes(1);
    expect(agent.AcquireNewResourceSource).not.toHaveBeenCalled();
    expect(agent.GatherResource).not.toHaveBeenCalled();
    tree.step();
    expect(agent.DropOffResources).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    "does not fall through to extraction after an invalidated delivery lookup with full=%s",
    (full) => {
      const { agent, tree } = fixture(full, false, false, "gather", true);
      agent.AssignDropOffResourcesOrder.mockImplementation(() => State.FAILED);
      tree.step();
      expect(agent.AssignDropOffResourcesOrder).toHaveBeenCalledTimes(1);
      expect(agent.AcquireNewResourceSource).not.toHaveBeenCalled();
      expect(agent.Stop).not.toHaveBeenCalled();
      tree.step();
      expect(agent.AssignDropOffResourcesOrder).toHaveBeenCalledTimes(2);
    }
  );

  it("stops at lost delivery admission before tending or extracting", () => {
    const { agent, tree } = fixture(false, true);
    agent.ValidateResourceDelivery.mockImplementation(() => {
      agent.Stop();
      return State.SUCCEEDED;
    });
    tree.step();
    expect(agent.Stop).toHaveBeenCalledTimes(1);
    expect(agent.GatherResource).not.toHaveBeenCalled();
    expect(agent.AssignSelfAsTender).not.toHaveBeenCalled();
    expect(agent.AcquireNewResourceSource).not.toHaveBeenCalled();
  });

  it("harvests a ripe Field while the pack has room", () => {
    const { agent, tree } = fixture(false, true);
    tree.step();
    expect(agent.GatherResource).toHaveBeenCalledTimes(1);
    expect(agent.AssignSelfAsTender).not.toHaveBeenCalled();
    expect(agent.AssignDropOffResourcesOrder).not.toHaveBeenCalled();
  });
});
