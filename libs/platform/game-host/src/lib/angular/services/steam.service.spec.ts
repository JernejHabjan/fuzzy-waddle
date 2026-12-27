import { TestBed } from "@angular/core/testing";
import { provideZonelessChangeDetection } from "@angular/core";
import { SteamService } from "./steam.service";

const mockInvoke = jest.fn();

jest.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args)
}));

describe("SteamService", () => {
  const win = window as unknown as Record<string, unknown>;

  beforeEach(() => {
    mockInvoke.mockReset();
    delete win["__TAURI_INTERNALS__"];
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()]
    });
  });

  afterEach(() => {
    delete win["__TAURI_INTERNALS__"];
  });

  it("returns disabled status and skips achievement unlocks outside Tauri desktop", async () => {
    const service = TestBed.inject(SteamService);

    const status = await service.getStatus();
    const unlocked = await service.unlockAchievement("first_steps");

    expect(status).toEqual({
      enabled: false,
      initialized: false,
      appId: null,
      personaName: null
    });
    expect(unlocked).toBe(false);
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("caches Steam status and forwards achievement unlocks when initialized", async () => {
    win["__TAURI_INTERNALS__"] = {};
    mockInvoke.mockResolvedValueOnce({
      enabled: true,
      initialized: true,
      appId: 480,
      personaName: "Commander"
    });
    mockInvoke.mockResolvedValueOnce(true);

    const service = TestBed.inject(SteamService);
    const firstStatus = await service.getStatus();
    const secondStatus = await service.getStatus();
    const unlocked = await service.unlockAchievement("first_steps");

    expect(firstStatus.initialized).toBe(true);
    expect(secondStatus).toEqual(firstStatus);
    expect(unlocked).toBe(true);
    expect(mockInvoke).toHaveBeenNthCalledWith(1, "get_steam_status");
    expect(mockInvoke).toHaveBeenNthCalledWith(2, "steam_unlock_achievement", {
      achievementId: "first_steps"
    });
  });

  it("returns false when Steam is compiled in but not initialized", async () => {
    win["__TAURI_INTERNALS__"] = {};
    mockInvoke.mockResolvedValueOnce({
      enabled: true,
      initialized: false,
      appId: null,
      personaName: null
    });

    const service = TestBed.inject(SteamService);
    const unlocked = await service.unlockAchievement("first_steps");

    expect(unlocked).toBe(false);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });
});
