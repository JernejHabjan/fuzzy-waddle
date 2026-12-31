# Releases

This project releases from the version in the root `package.json`.

## Bump The Version

Before merging a PR into `main`, bump and sync the app version:

```bash
pnpm run version:app 1.2.3
```

This updates:

- `package.json`
- `apps/probable-waffle-desktop/src-tauri/Cargo.toml`
- `apps/probable-waffle-desktop/src-tauri/tauri.conf.json`

Do not edit only one of those files manually. CI expects them to stay in sync.

## PR Rules For `main`

PRs targeting `main` must:

- change `package.json` version compared with `origin/main`
- keep Tauri version files in sync with `package.json`

If either condition is not met, the PR checks fail.

## What Happens After Merge To `main`

GitHub Pages continues to deploy the portal. Native Windows, Linux, Android, and iOS builds and GitHub release publishing are paused. Existing releases and their updater assets remain available.

To resume native releases, change the `prepare` job condition in `.github/workflows/main-release.yml` from `false` to `true`. The version and existing-tag checks will run before the platform workflows. The Windows and Linux builds upload signed bundles, the publish workflow verifies them, and Android uploads a signed APK when its secrets are configured. The iOS workflow produces an unsigned simulator artifact.

The platform jobs live in `.github/workflows/release-windows.yml`, `release-linux.yml`, `release-publish.yml`, `release-android.yml`, and `release-ios.yml`. Review the signing secrets and release packaging before resuming them. The portal remains independent of the native release gate.

## Configure Desktop Update Signing

Before the first release with in-app updates, generate a signing key pair with
`pnpm exec tauri signer generate -w /path/to/desktop-updater.key`. Set these in the GitHub repository's Actions settings.

- Set `AOTA_UPDATER_PUBLIC_KEY` as a secret containing the generated public key.
- Set `TAURI_SIGNING_PRIVATE_KEY` as a secret containing the generated private key.
- Set `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` as a secret if the private key has a password.

Keep a secure backup of the private key and password. Installed apps trust the public key embedded at build time, so
future releases need the same signing key to update those installations. The release requires valid update signatures
for both platforms.

## Source Of Truth

- Web app version comes from root `package.json`
- Desktop release version is synced from the same root version
- Release tag format is `vX.Y.Z`

## Store Publishing (Steam & itch.io)

Store-ready packaging templates, SteamPipe VDF generators, `.itch.toml` staging, license audit, and synced AI disclosures live under [docs/publishing/README.md](../docs/publishing/README.md). Store builds are generated via the manual `.github/workflows/store-artifacts.yml` workflow and are never published automatically.
