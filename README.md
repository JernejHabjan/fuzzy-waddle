# Fuzzy Waddle

> A multiplayer browser game platform built with Angular, Phaser, and NestJS.

[![Deploy on Render](https://img.shields.io/badge/Render-Deployed-brightgreen)](https://fuzzy-waddle.onrender.com/)
[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Deployed-brightgreen)](https://jernejhabjan.github.io/fuzzy-waddle/)
[![Open Issues](https://img.shields.io/github/issues/JernejHabjan/fuzzy-waddle)](https://github.com/JernejHabjan/fuzzy-waddle/issues)
[![Open Pull Requests](https://img.shields.io/github/issues-pr/JernejHabjan/fuzzy-waddle)](https://github.com/JernejHabjan/fuzzy-waddle/pulls)
[![Contributing](https://img.shields.io/badge/Contributing-Guidelines-blue)](./CONTRIBUTING.md)

**Play now:** [fuzzy-waddle.onrender.com](https://fuzzy-waddle.onrender.com/)

## Public Source and Reuse Policy

This repository is public so anyone can view the code, learn from it, and contribute on GitHub.

Reuse, redistribution, or commercial use outside of GitHub requires explicit written permission from the copyright holder, unless a specific file states otherwise.

---

## Games

| Game               | Genre              | Status         |
| ------------------ | ------------------ | -------------- |
| Probable Waffle    | Real-time strategy | Active         |
| Little Muncher     | Platformer         | Active         |
| Fly Squasher       | Arcade             | Active         |
| Trump Defense 2016 | Tower defense      | Active         |
| Dungeon Crawler    | RPG                | In development |

### Trump Defense 2016

Originally created in 2016 as a school project for the Computer Graphics class at the Faculty of Computer and Information Science, University of Ljubljana. The browser version is a rewrite built with Angular and Three.js.

### Phaser Editor projects

Open Phaser Editor in the project directory listed for the game. Do not open `libs/games` or the game’s parent directory as the editor project:

| Game            | Phaser Editor project directory       |
| --------------- | ------------------------------------- |
| Probable Waffle | `libs/games/probable-waffle/phaser`   |
| Little Muncher  | `libs/games/little-muncher/gameplay`  |
| Fly Squasher    | `libs/games/fly-squasher/gameplay`    |
| Dungeon Crawler | `libs/games/dungeon-crawler/gameplay` |

Run `pnpm phaser-editor:check` after changing scenes, prefabs, atlases, or asset packs. The check verifies
that each editor project can resolve its own asset URLs, atlas frames, and prefab IDs.

### Sprite atlases and tilesheets

Run `pnpm assets:generate` after editing source PNGs or `.tps` projects, and before opening Phaser Editor
from a fresh checkout. Portal and desktop builds and dev servers generate the assets at startup. The
generator reads the existing TexturePacker settings and uses [MaxRects](https://soimy.github.io/maxrects-packer/user/options.html)
and [Sharp](https://sharp.pixelplumbing.com/install/), which are installed with the workspace dependencies.

Commit the source PNGs and project settings. Generated pages and atlas JSON are ignored by Git. Each
project is rebuilt when its inputs change or an output is missing. Run `pnpm assets:generate --force`
to regenerate every project. Run `pnpm assets:generate` again after editing sprites while a dev server
is running.

Tiled sheets preserve tile IDs by packing the numbered sprites in filename order. Probable Waffle's
larger runtime `tilesets/tiles.png` is tracked because the `tiles.tps` sources generate only the
intermediate terrain strip.

---

## Tech Stack

| Layer              | Technology                                  |
| ------------------ | ------------------------------------------- |
| Frontend (web)     | Angular 21, Phaser 4, Three.js, Bootstrap 5 |
| Frontend (desktop) | Tauri 2 (wraps the Angular build)           |
| Backend            | NestJS 11, Socket.IO                        |
| Database / Auth    | Supabase (PostgreSQL + OAuth)               |
| Monorepo           | Nx 23                                       |
| Package manager    | pnpm                                        |

---

## Quick Start

```bash
git lfs install
git clone https://github.com/JernejHabjan/fuzzy-waddle.git
cd fuzzy-waddle
pnpm install
cp .env.example .env         # fill in Supabase credentials
pnpm start
```

Client runs at `http://localhost:4200` · API at `http://localhost:3333`

For full setup instructions see the [Getting Started guide](./wiki/getting-started.md).
For every package command, see the grouped [package scripts reference](./wiki/scripts.md).

---

## Wiki

| Page                                                        | Description                                              |
| ----------------------------------------------------------- | -------------------------------------------------------- |
| [Getting Started](./wiki/getting-started.md)                | Prerequisites, install, common commands                  |
| [Architecture](./wiki/architecture.md)                      | Monorepo layout, game structure, real-time communication |
| [Probable Waffle AI](./wiki/probable-waffle-skirmish-ai.md) | Skirmish AI architecture, testing and debugging          |
| [Tauri Desktop](./wiki/tauri-desktop.md)                    | Desktop app prerequisites, dev workflow, build commands  |
| [Supabase Setup](./wiki/supabase.md)                        | Auth, type generation, JDBC, local dev                   |
| [Deployment](./wiki/deployment.md)                          | Render and GitHub Pages deployment config                |
| [Releases](./wiki/releases.md)                              | Version bump rules and automated release flow            |
| [Troubleshooting](./wiki/troubleshooting.md)                | Common issues and fixes                                  |

---

## Contributing

Contributions are welcome — bug fixes, features, and compatibility improvements.
Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before opening a PR.

---

## Attribution

Some artwork is publicly available on [Pixilart](https://www.pixilart.com/darkneess10).
Full attribution list: [attributions.json](libs/platform/game-host/src/assets/general/attributions.json) · [Attributions page](https://fuzzy-waddle.onrender.com/attributions)

---

## License

© Jernej Habjan. All rights reserved.

Forking and contributing via pull requests is **allowed**.
Reuse, redistribution, or commercial use outside of GitHub requires **explicit written permission**.
See [LICENSE](LICENSE).
