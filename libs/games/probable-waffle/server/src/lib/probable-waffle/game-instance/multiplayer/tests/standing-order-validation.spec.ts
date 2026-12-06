import {
  OrderType,
  type ActorActionCommand,
  type ProbableWaffleGameCommandEvent,
  type ProbableWaffleGameInstance
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { User } from "@supabase/supabase-js";
import { GameCommandValidatorService } from "../game-command-validator.service";

function validate(payload: Pick<ActorActionCommand, "orderType" | "tileVec3" | "targetObjectIds" | "queue">) {
  const command: ActorActionCommand = {
    type: "ACTOR_ACTION",
    actorIds: ["guest-unit"],
    playerNumber: 2,
    tick: 0,
    ...payload
  };
  const event: ProbableWaffleGameCommandEvent = {
    commands: [command],
    gameInstanceId: "match",
    playerNumber: 2,
    tick: 0,
    emitterUserId: "guest"
  };
  const instance = {
    getPlayerByNumber: (player: number) =>
      player === 2 ? { playerController: { data: { userId: "guest" } } } : undefined,
    gameInstanceMetadata: { data: { createdBy: "host", currentHostUserId: "host" } },
    gameState: { data: { actors: [{ id: { id: "guest-unit" }, owner: { ownerId: 2 } }] } }
  } as unknown as ProbableWaffleGameInstance;
  return new GameCommandValidatorService().validate(event, instance, { id: "guest" } as User);
}

const tile = { x: 8, y: 12, z: 0 };

it("relays Patrol and Hold orders from the controlling guest", () => {
  expect(validate({ orderType: OrderType.Patrol, tileVec3: tile, queue: false })).toEqual({ valid: true });
  expect(validate({ orderType: OrderType.HoldPosition, queue: false })).toEqual({ valid: true });
});

it.each([
  { orderType: OrderType.Patrol, queue: false },
  { orderType: OrderType.Patrol, tileVec3: { ...tile, z: 1 }, queue: false },
  { orderType: OrderType.Patrol, tileVec3: tile, targetObjectIds: ["object"], queue: false },
  { orderType: OrderType.Patrol, tileVec3: tile, queue: true },
  { orderType: OrderType.HoldPosition, tileVec3: tile, queue: false },
  { orderType: OrderType.HoldPosition, targetObjectIds: [], queue: false },
  { orderType: OrderType.HoldPosition, queue: true }
])("relays an empty batch for invalid standing order $orderType", (payload) => {
  expect(validate(payload)).toMatchObject({ valid: false, relayEmpty: true });
});
