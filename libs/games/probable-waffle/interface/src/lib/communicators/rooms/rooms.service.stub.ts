import { type RoomsServiceInterface } from "./rooms.service.interface";
import { type ProbableWaffleRoom } from "@fuzzy-waddle/probable-waffle-protocol";
import { signal } from "@angular/core";

export const roomsServiceStub = {
  rooms: signal<ProbableWaffleRoom[]>([]),
  init(): Promise<void> {
    return Promise.resolve();
  },
  listenToRoomEvents(): Promise<void> {
    //
    return Promise.resolve();
  },
  destroy() {
    //
  },
  getRooms(): Promise<ProbableWaffleRoom[]> {
    return Promise.resolve([]);
  },
  initiallyPullRooms(): Promise<void> {
    return Promise.resolve();
  }
} satisfies RoomsServiceInterface;
