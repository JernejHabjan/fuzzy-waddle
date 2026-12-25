import { ProbableWaffleMapEnum, type ProbableWaffleRoom } from "@fuzzy-waddle/probable-waffle-protocol";
import { type WritableSignal } from "@angular/core";

export interface RoomsServiceInterface {
  rooms: WritableSignal<ProbableWaffleRoom[]>;
  init(): Promise<void>;
  listenToRoomEvents(): Promise<void>;

  getRooms(maps: ProbableWaffleMapEnum[] | null): Promise<ProbableWaffleRoom[]>;

  initiallyPullRooms(): Promise<void>;
  destroy(): void;
}
