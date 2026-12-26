import { isTauri, isTauriDesktop, isTauriMobile } from "./tauri";

describe("tauri platform detection", () => {
  const originalUserAgent = navigator.userAgent;
  const originalPlatform = navigator.platform;
  const originalMaxTouchPoints = navigator.maxTouchPoints;

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>)["__TAURI_INTERNALS__"];
    Object.defineProperty(navigator, "userAgent", { value: originalUserAgent, configurable: true });
    Object.defineProperty(navigator, "platform", { value: originalPlatform, configurable: true });
    Object.defineProperty(navigator, "maxTouchPoints", { value: originalMaxTouchPoints, configurable: true });
  });

  it("returns false for all helpers outside Tauri", () => {
    expect(isTauri()).toBe(false);
    expect(isTauriDesktop()).toBe(false);
    expect(isTauriMobile()).toBe(false);
  });

  it("detects Tauri desktop when __TAURI_INTERNALS__ is present on desktop user agent", () => {
    (window as unknown as Record<string, unknown>)["__TAURI_INTERNALS__"] = {};
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      configurable: true
    });

    expect(isTauri()).toBe(true);
    expect(isTauriDesktop()).toBe(true);
    expect(isTauriMobile()).toBe(false);
  });

  it("detects Tauri mobile on Android user agent", () => {
    (window as unknown as Record<string, unknown>)["__TAURI_INTERNALS__"] = {};
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (Linux; Android 14; Pixel 8)",
      configurable: true
    });

    expect(isTauri()).toBe(true);
    expect(isTauriDesktop()).toBe(false);
    expect(isTauriMobile()).toBe(true);
  });

  it("detects Tauri mobile on iPadOS (MacIntel with touch points)", () => {
    (window as unknown as Record<string, unknown>)["__TAURI_INTERNALS__"] = {};
    Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (Macintosh)", configurable: true });
    Object.defineProperty(navigator, "platform", { value: "MacIntel", configurable: true });
    Object.defineProperty(navigator, "maxTouchPoints", { value: 5, configurable: true });

    expect(isTauri()).toBe(true);
    expect(isTauriDesktop()).toBe(false);
    expect(isTauriMobile()).toBe(true);
  });
});
