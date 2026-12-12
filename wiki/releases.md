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

After a PR with a new version is merged into `main`:

- Render deploys from `main`
- GitHub Actions builds and deploys the GitHub Pages mirror
- GitHub Actions verifies version sync again
- GitHub Actions builds the signed Windows NSIS installer and uploads it to a draft GitHub release
- GitHub Actions adds the signed Linux AppImage and the Debian package to the draft
- GitHub Actions checks that `latest.json` contains signed update entries for both platforms, then publishes the release and tag `vX.Y.Z`

The `main` release workflow does not modify version files or commit back to the repository. The merged commit must already contain the final version.

## Configure Desktop Update Signing

Before the first release with in-app updates, generate a signing key pair with
`pnpm exec tauri signer generate -w /path/to/desktop-updater.key`. Set these in the GitHub repository's Actions settings.

- Set `AOTA_UPDATER_PUBLIC_KEY` as a variable containing the generated public key.
- Set `TAURI_SIGNING_PRIVATE_KEY` as a secret containing the generated private key.
- Set `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` as a secret if the private key has a password.

Keep a secure backup of the private key and password. Installed apps trust the public key embedded at build time, so
future releases need the same signing key to update those installations. The release fails if signing credentials
are missing or if the updater manifest lacks either platform.

## Source Of Truth

- Web app version comes from root `package.json`
- Desktop release version is synced from the same root version
- Release tag format is `vX.Y.Z`
