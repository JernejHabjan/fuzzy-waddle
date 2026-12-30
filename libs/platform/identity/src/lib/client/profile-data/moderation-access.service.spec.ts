import { TestBed } from "@angular/core/testing";
import { ToastService } from "@fuzzy-waddle/platform-game-host/angular/services/toast.service";
import type { Session } from "@supabase/supabase-js";
import { Socket } from "ngx-socket-io";
import { Subject } from "rxjs";
import { ModerationAccessChangedEvent, type ModerationAccess } from "../../user-moderation";
import { AuthService } from "../auth/auth.service";
import { ModerationAccessService } from "./moderation-access.service";

describe("ModerationAccessService", () => {
  const account = { user: { id: "player" }, access_token: "token" } as Session;
  const notice = new Subject<ModerationAccess>();
  const sessionChanges = new Subject<Session | null>();
  const toast = { showWarning: jest.fn(), showSuccess: jest.fn() };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Socket.prototype, "connect").mockImplementation(() => undefined);
    jest.spyOn(Socket.prototype, "disconnect").mockImplementation(() => undefined);
    jest
      .spyOn(Socket.prototype, "fromEvent")
      .mockImplementation((event) => (event === ModerationAccessChangedEvent ? notice : new Subject()) as never);
    toast.showSuccess.mockReset();
    toast.showWarning.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { sessionChanges } },
        { provide: ToastService, useValue: toast }
      ]
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("explains a timed ban and restores the current session when it expires", () => {
    const service = TestBed.inject(ModerationAccessService);
    sessionChanges.next(account);
    const bannedUntil = new Date(Date.now() + 1_000).toISOString();
    notice.next({ isBanned: true, bannedUntil });
    expect(service.access()).toEqual({ isBanned: true, bannedUntil });
    expect(toast.showWarning).toHaveBeenCalledWith(
      "Online access suspended",
      expect.stringContaining(new Date(bannedUntil).toLocaleString()),
      expect.any(Number)
    );

    jest.advanceTimersByTime(1_000);
    expect(service.access()).toEqual({ isBanned: false, bannedUntil: null });
    expect(toast.showSuccess).toHaveBeenCalledTimes(1);

    notice.next({ isBanned: false, bannedUntil: null });
    expect(toast.showSuccess).toHaveBeenCalledTimes(1);
  });

  it("accepts an explicit unban without changing account sessions", () => {
    const service = TestBed.inject(ModerationAccessService);
    sessionChanges.next(account);
    notice.next({ isBanned: false, bannedUntil: null });
    expect(toast.showSuccess).not.toHaveBeenCalled();
    notice.next({ isBanned: true, bannedUntil: null });
    expect(service.access()?.isBanned).toBe(true);
    notice.next({ isBanned: false, bannedUntil: null });
    expect(service.access()?.isBanned).toBe(false);
    expect(toast.showSuccess).toHaveBeenCalledTimes(1);
  });
});
