import Phaser from "phaser";
import type { PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import {
  type DebugToolsAiCategory,
  type DebugToolsAiState,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getPlayers } from "../../../data/scene-data";
import { getSceneService, getSceneSystem } from "../scene-component-helpers";
import { DebuggingService } from "../DebuggingService";
import { NavigationService } from "../navigation.service";
import { AiPlayerHandler } from "../../../player/ai-controller/commands/ai-player-handler";
import type { PlayerAiController } from "../../../player/ai-controller/player-ai-controller";
import { AiCommittedDebugLines } from "../../../prefabs/gui/debug/ai-controller/AiCommittedDebugLines";
import { selectAiDebugSnapshot } from "../../../prefabs/gui/debug/ai-controller/select-ai-debug-snapshot";

/**
 * Owns read-only AI diagnostic state projection and Phaser map overlays (tactical,
 * fortification, and transport) for the Angular debug tools drawer.
 */
export class DebugToolsAiInspector {
  private enabled = false;
  private selectedPlayerNumber: PlayerNumber | null = null;
  private category: DebugToolsAiCategory = "overview";
  private historyOffset = 0;

  private transportOverlay?: Phaser.GameObjects.Graphics;
  private fortificationOverlay?: Phaser.GameObjects.Graphics;
  private tacticalOverlay?: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: ProbableWaffleScene) {}

  /** Toggles AI debugging (pawn debug lines + telemetry + overlays). */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    const debuggingService = getSceneService(this.scene, DebuggingService);
    if (debuggingService) {
      debuggingService.debug = enabled;
      debuggingService.debugChanged.next(enabled);
    }

    if (enabled && this.selectedPlayerNumber === null) {
      this.selectedPlayerNumber = this.getFirstAiPlayerNumber();
    }

    if (!enabled) {
      this.clearAllOverlays();
    }
  }

  /** Selects which AI player to inspect and resets history lookback to latest. */
  selectPlayer(playerNumber: PlayerNumber | null): void {
    this.selectedPlayerNumber = playerNumber;
    this.historyOffset = 0;
    this.clearAllOverlays();
  }

  /** Selects the active telemetry category and clears overlays that no longer apply. */
  selectCategory(category: DebugToolsAiCategory): void {
    this.category = category;
    if (category !== "transport") this.clearTransportOverlay();
    if (category !== "bases") this.clearFortificationOverlay();
    if (category !== "squads") this.clearTacticalOverlay();
  }

  /** Steps history lookback by `delta` (`+1` older, `-1` newer). */
  stepHistory(delta: number): void {
    this.historyOffset = Math.max(0, this.historyOffset + delta);
  }

  /** Resets history lookback to the latest committed snapshot. */
  resetHistory(): void {
    this.historyOffset = 0;
  }

  /** Projects read-only AI telemetry and updates matching map overlays when enabled. */
  projectState(): DebugToolsAiState {
    if (!this.enabled) {
      return {
        enabled: false,
        selectedPlayerNumber: this.selectedPlayerNumber,
        category: this.category,
        historyOffset: this.historyOffset,
        historyLength: 0,
        headline: "",
        lines: []
      };
    }

    if (this.selectedPlayerNumber === null) {
      this.selectedPlayerNumber = this.getFirstAiPlayerNumber();
    }

    if (this.selectedPlayerNumber === null) {
      this.clearAllOverlays();
      return {
        enabled: true,
        selectedPlayerNumber: null,
        category: this.category,
        historyOffset: 0,
        historyLength: 0,
        headline: "No AI players in match",
        lines: []
      };
    }

    const controller = getSceneSystem(this.scene, AiPlayerHandler)?.getAiPlayerController(this.selectedPlayerNumber);
    if (!controller) {
      this.clearAllOverlays();
      return {
        enabled: true,
        selectedPlayerNumber: this.selectedPlayerNumber,
        category: this.category,
        historyOffset: 0,
        historyLength: 0,
        headline: "AI controller unavailable",
        lines: []
      };
    }

    const selection = selectAiDebugSnapshot(controller, this.historyOffset);
    this.historyOffset = selection.historyOffset;
    const brain = selection.snapshot;
    const historyLength = controller.getBrainDebugHistory().length;
    const lines = this.buildLinesForCategory(controller, brain);

    return {
      enabled: true,
      selectedPlayerNumber: this.selectedPlayerNumber,
      category: this.category,
      historyOffset: this.historyOffset,
      historyLength,
      headline: brain ? brain.strategicIntentSummary.headline : "Awaiting committed planner snapshot",
      lines
    };
  }

  /** Cleans up all graphics overlays and resets AI debug flag on scene teardown. */
  destroy(): void {
    this.clearAllOverlays();
    const debuggingService = getSceneService(this.scene, DebuggingService);
    if (debuggingService) {
      debuggingService.debug = false;
      debuggingService.debugChanged.next(false);
    }
  }

  private getFirstAiPlayerNumber(): PlayerNumber | null {
    const aiPlayer = getPlayers(this.scene).find(
      (player) => player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.AI
    );
    return aiPlayer?.playerNumber ?? null;
  }

  private buildLinesForCategory(
    controller: PlayerAiController,
    brain: ReturnType<PlayerAiController["getBrainDebugSnapshot"]>
  ): string[] {
    if (this.category !== "transport") this.clearTransportOverlay();
    if (this.category !== "bases") this.clearFortificationOverlay();
    if (this.category !== "squads") this.clearTacticalOverlay();

    switch (this.category) {
      case "overview":
      case "strategy":
      case "resources":
      case "production":
      case "intel":
      case "thresholds":
        return AiCommittedDebugLines.getCommittedPlanningLines(controller, brain, this.historyOffset, this.category);
      case "squads": {
        const lines = AiCommittedDebugLines.getSquadSupportLines(brain);
        this.renderTacticalOverlay(brain?.skirmish.squads ?? []);
        return lines;
      }
      case "commands":
        return AiCommittedDebugLines.getCommandAuthorityLines(controller, brain, this.historyOffset);
      case "transport": {
        const observation = this.historyOffset === 0 ? controller.getCommittedObservation() : undefined;
        const lines = AiCommittedDebugLines.getTransportLines(brain, observation);
        if (brain?.transportOperations.length) this.renderTransportOverlay(brain.transportOperations);
        else this.clearTransportOverlay();
        return lines;
      }
      case "bases":
        return [...this.getBaseLines(brain), ...this.getFortificationLines(brain)];
      case "logistics":
        return [
          ...AiCommittedDebugLines.getCommittedPlanningLines(controller, brain, this.historyOffset, "logistics"),
          ...this.getRecoveryLines(brain)
        ];
      case "runtime": {
        const seed = this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.rndSeed;
        return AiCommittedDebugLines.getRuntimeLines(brain, controller.getBrainDebugHistory().length, {
          mapName: this.scene.mapInfo.name,
          seed: Number.isSafeInteger(seed) ? seed : null
        });
      }
    }
  }

  private getBaseLines(brain: ReturnType<PlayerAiController["getBrainDebugSnapshot"]>): string[] {
    const lines = ["=== BASES & PLACEMENT ==="];
    if (!brain?.bases.length) return [...lines, "No committed main-structure base identity"];
    for (const base of brain.bases) {
      lines.push(
        `${base.baseId}: ${base.lifecycle}, anchor ${base.anchorActorId ?? "pending"}, members ${base.memberCount}`
      );
      lines.push(
        `  access ${base.accessNodeId ?? "pending"}, reserved ${base.reservedSiteKey ?? "none"}, rejected ${base.rejectedSiteCount}`
      );
      if (base.expansionTrigger) lines.push(`  expansion trigger: ${base.expansionTrigger}`);
    }
    return lines;
  }

  private getFortificationLines(brain: ReturnType<PlayerAiController["getBrainDebugSnapshot"]>): string[] {
    const fortifications = brain?.fortifications ?? [];
    if (!fortifications.length) {
      this.clearFortificationOverlay();
      const reason = brain?.fortificationPlanningReason;
      return [
        "",
        reason ? `Fortification planning: ${reason.replaceAll("_", " ")}` : "No justified fortification graph"
      ];
    }

    const lines = ["", "=== FORTIFICATIONS ==="];
    for (const plan of fortifications) {
      const finished = plan.nodes.filter((node) => node.lifecycle === "finished").length;
      lines.push(`${plan.planId}: ${plan.lifecycle}, ${finished}/${plan.nodes.length}`);
      lines.push(...AiCommittedDebugLines.getFortificationPieceLines(plan.nodes));
      lines.push(
        `  paths whole=${plan.wholeConnectivity}, prefixes=${plan.incrementalConnectivity}, cap=${plan.spendPermille ?? "?"}‰`
      );
      lines.push(
        `  anchors ${plan.terrainAnchorTileKeys.join(" ↔ ") || "unknown"}, protects ${plan.protectedAssetCount}`
      );
      lines.push(
        `  budget ${plan.budgetRemaining.map((entry) => `${entry.resourceType}:${entry.amount}`).join(",") || "none"}`
      );
      if (plan.waitReason) lines.push(`  waiting: ${plan.waitReason.replaceAll("_", " ")}`);
      lines.push(
        `  opening ${plan.openingNodeId ?? "legacy"}, breach ${plan.breachReason ?? "none"} ` +
          `(${plan.breachRisk}), recovery ${plan.recoveryAttempts}`
      );
      lines.push(`  defender posts ${plan.reachableDefenderPosts}/${plan.defenderPosts} reachable`);
      for (const tower of plan.nodes.filter((node) => node.kind === "tower")) {
        lines.push(`  tower +${tower.marginalCoverage} [${tower.targetDomains.join(",") || "none"}]`);
      }
    }
    this.renderFortificationOverlay(fortifications);
    return lines;
  }

  private getRecoveryLines(brain: ReturnType<PlayerAiController["getBrainDebugSnapshot"]>): string[] {
    const recovery = brain?.recovery ?? [];
    if (!recovery.length) return ["", "=== RECOVERY ===", "No active causal recovery episodes"];
    const lines = ["", "=== RECOVERY ==="];
    for (const entry of recovery) {
      lines.push(`${entry.domain}:${entry.cause} — ${entry.state} #${entry.attempt}`);
      lines.push(
        `  retry ${entry.nextRetryTick}, deadline ${entry.phaseDeadlineTick}, ` +
          `alternate ${entry.alternate ?? "none"}, released ${entry.releasedClaimCount}`
      );
    }
    return lines;
  }

  private renderTacticalOverlay(
    squads: NonNullable<ReturnType<PlayerAiController["getBrainDebugSnapshot"]>>["skirmish"]["squads"]
  ): void {
    this.clearTacticalOverlay();
    const navigation = getSceneService(this.scene, NavigationService);
    if (!navigation) return;
    const graphics = this.scene.add.graphics().setDepth(Number.MAX_SAFE_INTEGER);
    for (const squad of squads) {
      for (const assignment of squad.assignedPositions) {
        const world = navigation.getTileWorldCenter(assignment.position);
        if (!world) continue;
        const color = squad.state === "retreat" ? 0xff5252 : squad.role === "defense" ? 0x40c4ff : 0xffd740;
        graphics.lineStyle(2, color, 0.9).strokeCircle(world.x, world.y, 6);
      }
    }
    this.tacticalOverlay = graphics;
  }

  private renderFortificationOverlay(
    plans: NonNullable<ReturnType<PlayerAiController["getBrainDebugSnapshot"]>>["fortifications"]
  ): void {
    this.clearFortificationOverlay();
    const navigation = getSceneService(this.scene, NavigationService);
    if (!navigation) return;
    const graphics = this.scene.add.graphics().setDepth(Number.MAX_SAFE_INTEGER);
    for (const plan of plans) {
      for (const node of plan.nodes) {
        const world = navigation.getTileWorldCenter(node.position);
        if (!world) continue;
        const color =
          node.kind === "gate_slot"
            ? 0x4caf50
            : node.kind === "tower"
              ? 0xff9800
              : node.kind === "stair"
                ? 0x40c4ff
                : 0xffffff;
        graphics
          .fillStyle(color, node.lifecycle === "finished" ? 0.95 : 0.55)
          .fillCircle(world.x, world.y, node.kind === "tower" ? 7 : 5);
      }
    }
    this.fortificationOverlay = graphics;
  }

  private renderTransportOverlay(
    operations: NonNullable<ReturnType<PlayerAiController["getBrainDebugSnapshot"]>>["transportOperations"]
  ): void {
    this.clearTransportOverlay();
    const navigation = getSceneService(this.scene, NavigationService);
    if (!navigation) return;
    const graphics = this.scene.add.graphics().setDepth(Number.MAX_SAFE_INTEGER);
    for (const operation of operations) {
      if (!operation.pickupPosition || !operation.landingPosition) continue;
      const pickup = navigation.getTileWorldCenter(operation.pickupPosition);
      const landing = navigation.getTileWorldCenter(operation.landingPosition);
      if (!pickup || !landing) continue;
      graphics.lineStyle(3, 0x40c4ff, 0.8).lineBetween(pickup.x, pickup.y, landing.x, landing.y);
      graphics.fillStyle(0x4caf50, 0.9).fillCircle(pickup.x, pickup.y, 7);
      graphics.fillStyle(0xff9800, 0.9).fillCircle(landing.x, landing.y, 7);
    }
    this.transportOverlay = graphics;
  }

  private clearAllOverlays(): void {
    this.clearTransportOverlay();
    this.clearFortificationOverlay();
    this.clearTacticalOverlay();
  }

  private clearTransportOverlay(): void {
    this.transportOverlay?.destroy();
    this.transportOverlay = undefined;
  }

  private clearFortificationOverlay(): void {
    this.fortificationOverlay?.destroy();
    this.fortificationOverlay = undefined;
  }

  private clearTacticalOverlay(): void {
    this.tacticalOverlay?.destroy();
    this.tacticalOverlay = undefined;
  }
}
