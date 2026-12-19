import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import {
  ProbableWaffleGameInstance,
  ProbableWaffleListeners,
  ProbableWafflePlayerType,
  type ProbableWafflePlayerDataChangeEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { Subject } from "rxjs";

/** A minimal offline scene using the production player-state listener for every resource mutation. */
export function createLocalResourceScene() {
  const gameInstance = new ProbableWaffleGameInstance();
  const player = gameInstance.initPlayer({
    userId: "test-player",
    playerDefinition: { playerType: ProbableWafflePlayerType.Human, player: { joined: true, playerNumber: 1 } }
  });
  gameInstance.players = [player];
  const changes = new Subject<ProbableWafflePlayerDataChangeEvent>();
  const communicator = {
    playerChanged: {
      on: changes.asObservable(),
      send(event: ProbableWafflePlayerDataChangeEvent) {
        ProbableWaffleListeners.playerChanged(gameInstance, event);
        changes.next(event);
      }
    }
  };
  const scene = new BaseScene();
  Object.assign(scene, {
    data: new Map(),
    baseGameData: { gameInstance, communicator, user: { userId: "test-player", playerNumber: 1 } },
    communicator
  });
  return { scene, player, changes };
}
