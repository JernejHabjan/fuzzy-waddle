import { signal } from "@angular/core";
import type { FriendsServiceInterface } from "./friends.service.interface";

export const friendsServiceStub = {
  snapshot: signal(null),
  available: signal(false),
  active: signal(false),
  find: async () => null,
  change: async () => undefined
} satisfies FriendsServiceInterface;
