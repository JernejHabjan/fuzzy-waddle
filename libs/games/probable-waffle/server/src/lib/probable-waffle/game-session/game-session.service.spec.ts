import { GameResultStatus } from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSessionService } from "./game-session.service";

it("rejects unfinished score rows before accessing persistent storage", async () => {
  const service = Object.create(GameSessionService.prototype) as GameSessionService;
  const check = jest.fn();
  Reflect.set(service, "checkScoresSubmitted", check);
  await expect(service.submitScores("game", [{ gameResult: GameResultStatus.Pending } as never], "viewer"))
    .resolves.toEqual({ success: false, message: "Incomplete match results cannot be submitted" });
  expect(check).not.toHaveBeenCalled();
});
