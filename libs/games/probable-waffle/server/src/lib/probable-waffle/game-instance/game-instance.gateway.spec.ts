import { ProbableWaffleCommunicators } from "@fuzzy-waddle/probable-waffle-protocol";
import { GameInstanceGateway } from "./game-instance.gateway";

it("does not run match termination or host migration for a spectator departure", () => {
  const gateway = Object.create(GameInstanceGateway.prototype) as GameInstanceGateway;
  const isLeaving = Reflect.get(gateway, "isParticipantLeaving").bind(gateway);
  expect(isLeaving({ communicator: ProbableWaffleCommunicators.SpectatorDataChange, payload: { property: "left" } })).toBe(false);
  expect(isLeaving({ communicator: ProbableWaffleCommunicators.PlayerDataChange, payload: { property: "left" } })).toBe(true);
});
