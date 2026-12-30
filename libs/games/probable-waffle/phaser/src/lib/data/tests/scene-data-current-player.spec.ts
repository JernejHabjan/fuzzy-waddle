import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import {
  emitEventSelection,
  getCurrentPlayerNumber,
  getSelectedActors,
  listenToSelectionEvents,
  sanitizeOwnedActorIds,
  sendPlayerStateEvent
} from "../scene-data";
import GameProbableWaffleScene from "../../world/scenes/GameProbableWaffleScene";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { OwnerComponent } from "../../entity/components/owner-component";
import { ResourceSourceComponent } from "../../entity/components/resource/resource-source-component";
import { SelectableComponent } from "../../entity/components/selectable-component";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { ProbableWaffleGameInstanceType, ProbableWafflePlayerType } from "@fuzzy-waddle/probable-waffle-protocol";

describe("getCurrentPlayerNumber", () => {
  it("does not treat a guest spectator as an AI player", () => {
    const scene = Object.create(ProbableWaffleScene.prototype);
    Object.defineProperty(scene, "baseGameData", {
      value: {
        user: { userId: null, playerNumber: 1 },
        gameInstance: {
          gameInstanceMetadata: { data: { type: ProbableWaffleGameInstanceType.Skirmish } },
          isSpectator: () => false,
          players: [
            {
              playerNumber: 1,
              playerController: {
                data: { userId: null, playerDefinition: { playerType: ProbableWafflePlayerType.AI } }
              }
            }
          ]
        }
      }
    });
    expect(scene.playerOrNull).toBeNull();
    expect(scene.isPlayer).toBe(false);
  });

  it("returns undefined for a spectator instead of requiring a local player", () => {
    const scene = Object.create(BaseScene.prototype);
    Object.defineProperty(scene, "isSpectator", { value: true });

    expect(getCurrentPlayerNumber(scene)).toBeUndefined();
  });

  it("uses the local player's slot when the scene is not a spectator", () => {
    const scene = Object.create(BaseScene.prototype);
    Object.defineProperties(scene, {
      isSpectator: { value: false },
      playerOrNull: { value: { playerNumber: 2 } },
      baseGameData: { value: { gameInstance: { gameState: undefined } } }
    });

    expect(getCurrentPlayerNumber(scene)).toBe(2);
  });

  it("keeps spectator selection local while allowing visible actors from any player", () => {
    const send = jest.fn();
    const communicator = { playerChanged: { send } };
    const actor = {
      getData: () => ({
        components: new Map<unknown, unknown>([
          [IdComponent, { id: "enemy-actor" }],
          [OwnerComponent, { getOwner: () => 2 }]
        ])
      })
    };
    const scene = Object.create(GameProbableWaffleScene.prototype);
    Object.defineProperties(scene, {
      isSpectator: { value: true },
      userId: { value: "spectator-user" },
      gameInstanceId: { value: "match-1" },
      communicator: { value: communicator },
      children: { value: { getChildren: () => [actor] } },
      events: { value: { once: jest.fn() } }
    });
    const hudScene = Object.create(ProbableWaffleScene.prototype);
    Object.defineProperties(hudScene, {
      isSpectator: { value: true },
      communicator: { value: communicator }
    });
    const events: string[] = [];
    listenToSelectionEvents(hudScene)?.subscribe((event) => events.push(event.property));

    emitEventSelection(scene, "selection.set", ["enemy-actor"]);

    expect(getSelectedActors(scene)).toEqual([actor]);
    expect(events).toEqual(["selection.set"]);
    expect(send).not.toHaveBeenCalled();

    emitEventSelection(scene, "selection.cleared");
    expect(getSelectedActors(scene)).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  it("allows local inspection of a visible neutral resource without allowing it in owned groups", () => {
    const send = jest.fn();
    const sendLocally = jest.fn();
    const makeActor = (owner?: number, visible = true) => ({
      active: true,
      visible,
      getData: () => ({
        components: new Map<unknown, unknown>([
          [OwnerComponent, { getOwner: () => owner }],
          [SelectableComponent, {}],
          [ResourceSourceComponent, {}]
        ])
      })
    });
    const actors = new Map([
      ["tree", makeActor()],
      ["enemy-field", makeActor(2)],
      ["hidden-stone", makeActor(undefined, false)],
      ["my-field", makeActor(1)]
    ]);
    const actorIndex = Object.assign(Object.create(ActorIndexSystem.prototype), {
      getActorById: (id: string) => actors.get(id)
    });
    const scene = Object.create(GameProbableWaffleScene.prototype);
    Object.defineProperties(scene, {
      communicator: { value: { playerChanged: { send, sendLocally } } },
      isSpectator: { value: false },
      userId: { value: "local-user" },
      gameInstanceId: { value: "match-1" },
      getSceneGameData: { value: () => ({ services: [actorIndex] }) },
      baseGameData: {
        value: { user: { playerNumber: 1 }, gameInstance: { getPlayerByNumber: () => ({ playerNumber: 1 }) } }
      }
    });
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      emitEventSelection(scene, "selection.set", ["tree"], true);
      expect(sendLocally).toHaveBeenCalledWith(
        expect.objectContaining({ data: { playerNumber: 1, playerStateData: { selection: ["tree"] } } })
      );
      expect(send).not.toHaveBeenCalled();

      emitEventSelection(scene, "selection.set", ["enemy-field", "hidden-stone", "my-field"], true);
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ data: { playerNumber: 1, playerStateData: { selection: ["my-field"] } } })
      );
      emitEventSelection(scene, "selection.set", ["hidden-stone"], true);
      expect(sendLocally).toHaveBeenCalledTimes(1);
      expect(sanitizeOwnedActorIds(scene, ["tree", "my-field"], 1)).toEqual(["my-field"]);
    } finally {
      warn.mockRestore();
    }
  });

  it("does not create a player-owned selection for a spectator when no local selection listeners exist", () => {
    const scene = Object.create(ProbableWaffleScene.prototype);
    Object.defineProperties(scene, {
      isSpectator: { value: true },
      userId: { value: "spectator-user" },
      gameInstanceId: { value: "match-1" },
      communicator: { value: { playerChanged: { send: jest.fn() } } },
      events: { value: { once: jest.fn() } }
    });

    expect(() => emitEventSelection(scene, "selection.set", ["actor-id"])).not.toThrow();
  });

  it("sends an explicit player-state event for an observed player's state", () => {
    const send = jest.fn();
    const scene = Object.create(ProbableWaffleScene.prototype);
    Object.defineProperties(scene, {
      isSpectator: { value: true },
      userId: { value: "spectator-user" },
      gameInstanceId: { value: "match-1" },
      baseGameData: {
        value: {
          user: { userId: "spectator-user" },
          gameInstance: { gameInstanceMetadata: { data: { gameInstanceId: "match-1" } } },
          communicator: { playerChanged: { send } }
        }
      }
    });

    sendPlayerStateEvent(
      scene,
      "housing.removed",
      { playerStateData: { housing: { currentHousing: 0, maxHousing: 10 } } },
      2
    );

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        property: "housing.removed",
        data: expect.objectContaining({ playerNumber: 2 }),
        gameInstanceId: "match-1",
        emitterUserId: "spectator-user"
      })
    );
  });

  it("silently skips unowned player-state events on a spectator", () => {
    const scene = Object.create(BaseScene.prototype);
    Object.defineProperties(scene, {
      isSpectator: { value: true },
      playerOrNull: { value: null },
      baseGameData: { value: { communicator: { playerChanged: { send: jest.fn() } } } }
    });
    const warning = jest.spyOn(console, "warn").mockImplementation();

    try {
      expect(() =>
        sendPlayerStateEvent(scene, "housing.removed", {
          playerStateData: { housing: { currentHousing: 0, maxHousing: 10 } }
        })
      ).not.toThrow();
      expect(warning).not.toHaveBeenCalled();
    } finally {
      warning.mockRestore();
    }
  });
});
