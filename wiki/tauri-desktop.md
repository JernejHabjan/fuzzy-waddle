# Tauri Desktop App (Probable Waffle)

Probable Waffle can be built as a standalone desktop app using [Tauri v2](https://tauri.app/). The app is a thin native shell around the same Angular build.

## Prerequisites

| Tool                    | Install                                                                                                                         |
|-------------------------|---------------------------------------------------------------------------------------------------------------------------------|
| Rust (stable toolchain) | [rustup.rs](https://rustup.rs/)                                                                                                 |
| Node.js + pnpm          | As for normal web dev (see [Getting Started](./getting-started.md))                                                             |
| **Windows**             | [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) + WebView2 (bundled with Windows 10/11) |
| **macOS**               | Xcode Command Line Tools: `xcode-select --install`                                                                              |
| **Linux**               | System build packages listed below (Debian/Ubuntu)                                                                               |

On Debian/Ubuntu, install the native build and packaging prerequisites with:

```bash
sudo apt-get update && sudo apt-get install -y build-essential libgtk-3-dev libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf
```

The AppIndicator development package is needed to bundle the Linux installer, even if the app compiles without it.
If APT reports a conflict with an older `libappindicator3-1` package, review the packages APT proposes removing before proceeding.

## Dev

Start the Angular dev server and Tauri window in parallel:

```bash
pnpm tauri:dev
```

## Build

```bash
pnpm tauri:build
```

Bundles are written under `apps/probable-waffle-desktop/src-tauri/target/release/bundle/`.
On Windows, the NSIS installer is in `nsis/`; on Linux, the Debian package is in `deb/`.

## Install the desktop app

Open the latest [GitHub release](https://github.com/JernejHabjan/fuzzy-waddle/releases/latest) and expand **Assets**.
On Windows x64, run the `-setup.exe` installer. On Linux x64, download the AppImage, make it executable, and run it
from a directory you can write to so the app can replace it during updates.

On supported 64-bit Debian or Ubuntu systems, you can also download the `.deb` package and install it with:

```bash
sudo apt install ./package-name.deb
```

Replace `package-name.deb` with the downloaded filename (quote it if it contains spaces).
Launch **Ashes of the Ancients** from the application menu. Download and install a newer `.deb` to update this edition.

### Desktop updates

The Windows installer and Linux AppImage check GitHub Releases at startup and download newer signed versions in the
background. When the update is ready, choose **Install and restart** or **Later**. If you choose **Later**, the app can
offer the update again on the next launch. Installations from releases before this feature need one manual upgrade to
receive in-app updates.

## Release Versioning

Desktop releases use the same version as the web app. See [releases.md](./releases.md) for the required version bump flow and sync rules before merging into `main`.

## Features

### Splash Screen

A cinematic overlay plays on launch (`TauriSplashComponent`) — dark navy background, gold particle effects, corner frames, sword emblem, and title. It fades out automatically after ~2.4 s and is only rendered when running inside Tauri.

### Custom Title Bar

The window runs frameless (`"decorations": false`). A custom title bar (`TauriTitlebarComponent`) provides:

- Fullscreen toggle
- Minimize / Maximize / Close buttons
- Drag region on the title area

The title bar hides automatically when the window enters fullscreen.

### Fullscreen & Cursor Management

- The window starts fullscreen by default.
- A **Display** card in the in-game Settings screen lets the player toggle fullscreen/windowed at runtime.
- Cursor grab (lock) is engaged only while the window is fullscreen; switching to windowed mode releases the cursor automatically.
- The cursor is also released on `window:blur` (e.g. Alt+Tab) and re-locked on `window:focus` if still fullscreen.

### System Tray

A tray icon appears while the app is running with two actions:

- **Show** — restores and focuses the window
- **Quit** — exits the app

### Single Instance

`tauri-plugin-single-instance` ensures only one instance of the app runs at a time. If a second instance is launched (e.g. by the OS to handle a deep-link URL), it forwards the URL to the running instance and then exits.

### Window State Persistence

`tauri-plugin-window-state` saves and restores window size and position between sessions.

### Notifications

`tauri-plugin-notification` is available for native OS notifications (e.g. game-save confirmation).

## Google Sign-In (OAuth)

Tauri's WebView cannot complete a standard browser OAuth redirect, so sign-in uses a deep-link flow:

1. The app calls `signInWithOAuth` with `skipBrowserRedirect: true` and `redirectTo` pointing to `/assets/auth-callback.html` with a per-attempt nonce.
2. The auth URL is opened in the **system browser** (Chrome / Edge / Safari).
3. After the user authenticates, Google → Supabase → browser lands on `/assets/auth-callback.html` — a plain HTML file (no Angular, no Supabase) that:

- Redirects to `com.fuzzywaddle.probablewaffle://auth/callback?...` with only the nonce and auth result needed by the app.
- Tells the user to close the browser tab after the app handoff.

4. OS triggers the registered deep link → the single-instance plugin feeds it into Tauri's standard `onOpenUrl` event.
5. `AuthService` accepts only the exact callback whose nonce matches the active sign-in attempt, then exchanges its short-lived PKCE `?code=...` for a session. Legacy implicit tokens remain supported for auth attempts started by an older client.

Using a plain HTML file (not an Angular page) prevents Supabase's `detectSessionInUrl` from accidentally establishing a session in the browser tab instead of the app. The callback forwards only the fields needed to complete authentication; provider credentials and unrelated response metadata are not copied into the native protocol URL.

The nonce-bearing `/assets/auth-callback.html?desktop_auth_nonce=*` redirect URL pattern must also be registered in Supabase — see [supabase.md](./supabase.md).

## Notes

- **CSP (`app.security.csp: null`)** — Content Security Policy is disabled in `tauri.conf.json`. Phaser inlines scripts/blobs and loads assets from `tauri://localhost` in ways that conflict with most restrictive CSP rules. Re-enable and tighten once a working policy is established.
- **Service worker** — disabled in Tauri builds (`!isTauri()` guard in `main.ts`) because there is no web server to serve `ngsw-worker.js` from.

## CORS

The Tauri app origin depends on how it runs. Local development uses the local API, while packaged builds use the production API:

| Mode                             | Origin                   |
|----------------------------------|--------------------------|
| `pnpm tauri:dev` (all platforms) | `http://localhost:4201`  |
| Production — Windows (WebView2)  | `http://tauri.localhost` |
| Production — macOS / Linux       | `tauri://localhost`      |

In dev mode Tauri's WebView loads the Angular dev server directly, so the origin is the dev server's URL. In a production build Tauri serves the bundled `dist/` through a virtual host: WebView2 requires an HTTP scheme (`http://tauri.localhost`), while WKWebView and WebKitGTK accept a custom scheme (`tauri://localhost`).

All three must be in the `CORS_ORIGIN` environment variable of the Render API service — see [deployment.md](./deployment.md). Without them the browser blocks every API and WebSocket call with a CORS error.
