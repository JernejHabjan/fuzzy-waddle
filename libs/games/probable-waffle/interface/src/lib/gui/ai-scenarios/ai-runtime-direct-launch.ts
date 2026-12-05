import { environment } from "@fuzzy-waddle/environments/environment";
import type { NgZone } from "@angular/core";
import {
  FactionType,
  ProbableWaffleAiDifficulty,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleLevels
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { GameInstanceClientServiceInterface } from "../../communicators/game-instance-client.service.interface";
import { readAiRuntimeBrowserTestConfig } from "../main/ai-runtime-browser-test-host";
import type { AiScenarioVariant } from "./ai-scenario-recipe";

/** Narrow, local-only inputs for the two-player focused economy harness. */
export interface AiRuntimeDirectMatch {
  readonly mapLabel: string;
  readonly aiFaction: AiScenarioVariant["aiFaction"];
  readonly humanFaction: AiScenarioVariant["humanFaction"];
  readonly difficulty: AiScenarioVariant["difficulty"];
}

declare global {
  interface Window {
    __fuzzyWaddleStartFocusedMatch?: (match: AiRuntimeDirectMatch) => Promise<void>;
  }
}

/** Exposes a test-only launcher while this route is alive; each call creates a new local match. */
export function installAiRuntimeDirectLaunch(client: GameInstanceClientServiceInterface, zone: NgZone): () => void {
  if (environment.production || !readAiRuntimeBrowserTestConfig()) return () => undefined;
  const start = async (input: AiRuntimeDirectMatch) => {
    if (!readAiRuntimeBrowserTestConfig()) throw new Error("runtime_direct_config_missing");
    const map = Object.values(ProbableWaffleLevels).find((level) => level.name === input.mapLabel);
    const faction = FactionType[input.aiFaction];
    const human = FactionType[input.humanFaction];
    const difficulties = {
      Easy: ProbableWaffleAiDifficulty.Easy,
      Normal: ProbableWaffleAiDifficulty.Medium,
      Hard: ProbableWaffleAiDifficulty.Hard
    } satisfies Record<AiScenarioVariant["difficulty"], ProbableWaffleAiDifficulty>;
    const difficulty = difficulties[input.difficulty];
    if (!map || faction === undefined || human === undefined || difficulty === undefined)
      throw new Error("runtime_direct_invalid_match");
    const match = await client.createGameInstance(
      "Focused AI scenario",
      ProbableWaffleGameInstanceVisibility.Private,
      ProbableWaffleGameInstanceType.Skirmish,
      { localOnly: true }
    );
    const ensureMatch = () => {
      if (client.gameInstance !== match) throw new Error("runtime_direct_match_replaced");
    };
    ensureMatch();
    const player = await client.addSelfAsPlayer({ factionType: human });
    ensureMatch();
    if (player.player.playerNumber !== 1) throw new Error("runtime_direct_human_slot_invalid");
    const ai = await client.addAiPlayer(undefined, { factionType: faction, difficulty });
    ensureMatch();
    if (ai.player.playerNumber !== 2) throw new Error("runtime_direct_ai_slot_invalid");
    await client.gameModeChanged("map", { map: map.id });
    ensureMatch();
    await client.startGame();
  };
  const zonedStart = (input: AiRuntimeDirectMatch) => zone.run(() => start(input));
  window.__fuzzyWaddleStartFocusedMatch = zonedStart;
  return () => {
    if (window.__fuzzyWaddleStartFocusedMatch === zonedStart) delete window.__fuzzyWaddleStartFocusedMatch;
  };
}
