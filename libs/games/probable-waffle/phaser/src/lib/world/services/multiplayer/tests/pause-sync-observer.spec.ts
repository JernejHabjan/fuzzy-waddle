import { PauseSyncService } from "../pause-sync.service";

it.each([
  { isSpectator: true, inputRevoked: false },
  { isSpectator: false, inputRevoked: true }
])("does not toggle pause for an observer or a defeated player", ({ isSpectator, inputRevoked }) => {
  const isReplay = jest.fn(() => false);
  const service = Object.create(PauseSyncService.prototype) as PauseSyncService;
  Reflect.set(service, "scene", {
    isSpectator, baseGameData: { inputRevoked, gameInstance: { gameInstanceMetadata: { isReplay } } }
  });
  expect(() => Reflect.get(service, "togglePause").call(service)).not.toThrow();
  expect(isReplay).not.toHaveBeenCalled();
});
