import { stepGame, type GameState } from "@fuzzy-waddle/trump-defense-gameplay";
import type { GameAudio } from "./game-audio";
import type { ThreeScene } from "./three-scene";

const FIXED_STEP_MS = 100;
const MAX_FRAME_ELAPSED_MS = 250;

/** Plays and clears queued simulation sound effects from the active game state. */
export function drainGameSounds(game: GameState, audio: GameAudio, cameraX: number): void {
  for (const sound of game.sounds.splice(0)) audio.play(sound, cameraX);
}

/** Tracks fixed-timestep frame timing and advances the simulation, scene, and camera audio. */
export class SimulationFrameStepper {
  private lastFrame = 0;
  private accumulator = 0;

  /** Clears timing state before starting or resuming the animation loop. */
  reset(): void {
    this.lastFrame = 0;
    this.accumulator = 0;
  }

  /** Steps the simulation in fixed increments, syncs the scene, and refreshes camera audio. */
  advance(now: number, game: GameState, scene: ThreeScene, audio: GameAudio): void {
    const elapsed = this.lastFrame ? Math.min(MAX_FRAME_ELAPSED_MS, now - this.lastFrame) : 0;
    this.lastFrame = now;
    this.accumulator += elapsed;
    while (this.accumulator >= FIXED_STEP_MS && game.status === "playing") {
      stepGame(game, FIXED_STEP_MS);
      drainGameSounds(game, audio, scene.cameraX);
      scene.sync(game);
      this.accumulator -= FIXED_STEP_MS;
    }
    audio.updateCameraArea(scene.cameraX, game.level.grid.width * game.level.grid.tileSize, scene.cameraHeight);
    scene.render();
  }
}
