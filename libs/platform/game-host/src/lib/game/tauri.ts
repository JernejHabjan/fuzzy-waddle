/**
 * Returns true when running inside any Tauri WebView (desktop or mobile).
 *
 * Framework-agnostic — no Angular imports — safe to use from plain game classes
 * (e.g. GameSettings) as well as Angular services and components.
 *
 * Guards against non-browser contexts (SSR, Node scripts) by checking
 * `typeof window` before accessing it.
 */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/** Returns true when running inside a Tauri mobile WebView (Android or iOS). */
export function isTauriMobile(): boolean {
  if (!isTauri() || typeof navigator === "undefined") {
    return false;
  }
  const ua = navigator.userAgent ?? "";
  if (/Android|iPhone|iPad|iPod/i.test(ua)) {
    return true;
  }
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

/** Returns true when running inside a Tauri desktop window (Windows, macOS, Linux). */
export function isTauriDesktop(): boolean {
  return isTauri() && !isTauriMobile();
}
