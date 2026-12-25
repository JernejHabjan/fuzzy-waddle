import { Subscription } from "rxjs";
import type { MissionSemanticInputAction } from "@fuzzy-waddle/probable-waffle-campaign";
import type { CampaignMissionRuntimeState, GameCommand } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { OrderType } from "../../ai/order-type";
import { getActorComponent } from "../../data/actor-component";
import { getCurrentPlayerNumber, getSelectedActors, listenToSelectionEvents } from "../../data/scene-data";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { OwnerComponent } from "../../entity/components/owner-component";
import { SelectionTabHandler } from "../../player/human-controller/selection-tab-handler";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { CommandBusService } from "../../world/services/multiplayer/command-bus.service";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import type { CampaignObjectiveProjectionStore } from "../objectives/campaign-objective-projection-store";
import type {
  CampaignCinematicViewState,
  PhaserCampaignCinematicPresentationService
} from "./campaign-cinematic-presentation.service";

const SUBGROUP_HINT_ID = "local-subgroup-hint";

/**
 * Classifies a local player's simulation command into the corresponding tutorial semantic action.
 * Returns undefined for commands that do not map to a tutorial prompt.
 */
export function classifyTutorialCommandAction(
  command: GameCommand,
  isEnemyTarget?: (targetObjectId: string) => boolean
): MissionSemanticInputAction | undefined {
  if (command.type === "MOVE") return "command.move";
  if (command.type !== "ACTOR_ACTION") return undefined;
  if (command.orderType === OrderType.Move) return "command.move";
  const targets = Array.isArray(command.targetObjectIds) ? command.targetObjectIds : [];
  if (command.orderType === OrderType.Attack) {
    return targets.length > 0 ? "command.attackDirect" : "command.attackMove";
  }
  if (command.orderType === undefined && targets.length > 0) {
    if (!isEnemyTarget || targets.some((targetId) => isEnemyTarget(targetId))) {
      return "command.attackDirect";
    }
  }
  return undefined;
}

/**
 * Local-only observer that watches player inputs, commands, and mixed-selection subgroup changes
 * to collapse seen tutorial prompts and surface the conditional subgroup hint.
 *
 * Strictly presentation-only: never mutates deterministic campaign mission state or lockstep inputs.
 */
export class CampaignTutorialInputObserver {
  private readonly subscriptions = new Subscription();
  private started = false;
  private subgroupHintShown = false;

  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly objectiveProjection: Pick<
      CampaignObjectiveProjectionStore,
      "markPromptSeen" | "hasSeenPrompt" | "resolvePrompt"
    >,
    private readonly cinematicPresentation: Pick<
      PhaserCampaignCinematicPresentationService,
      "presentLocalTutorialHint" | "clearLocalTutorialHint" | "view$"
    >,
    private readonly getRuntimeState: () => CampaignMissionRuntimeState,
    private readonly enableSubgroupHint: boolean
  ) {}

  start(): void {
    if (this.started) return;
    this.started = true;

    const commandBus = getSceneService(this.scene, CommandBusService);
    if (commandBus) {
      this.subscriptions.add(commandBus.command$.subscribe((command) => this.handleCommand(command)));
    }

    const selectionEvents = listenToSelectionEvents(this.scene);
    if (selectionEvents) {
      this.subscriptions.add(
        selectionEvents.subscribe(() => {
          if (getSelectedActors(this.scene).length > 0) {
            this.objectiveProjection.markPromptSeen("selection.primary", this.getRuntimeState());
          }
        })
      );
    }

    const tabHandler = getSceneComponent(this.scene, SelectionTabHandler);
    if (tabHandler) {
      this.subscriptions.add(
        tabHandler.subgroupActivated$.subscribe(() => {
          this.objectiveProjection.markPromptSeen("selection.subgroup", this.getRuntimeState());
          this.cinematicPresentation.clearLocalTutorialHint(SUBGROUP_HINT_ID);
        })
      );
      this.subscriptions.add(
        tabHandler.groupedActors$.subscribe((groups) => {
          if (!this.enableSubgroupHint) return;
          if (groups.length > 1) {
            this.tryShowSubgroupHint();
          } else {
            this.cinematicPresentation.clearLocalTutorialHint(SUBGROUP_HINT_ID);
          }
        })
      );
      if (this.enableSubgroupHint) {
        this.subscriptions.add(
          this.cinematicPresentation.view$.subscribe((view: CampaignCinematicViewState) => {
            if (!view.active && !view.subtitle && tabHandler.hasMultipleGroups) {
              this.tryShowSubgroupHint();
            }
          })
        );
      }
    }
  }

  destroy(): void {
    this.subscriptions.unsubscribe();
    this.cinematicPresentation.clearLocalTutorialHint(SUBGROUP_HINT_ID);
  }

  private tryShowSubgroupHint(): void {
    if (this.subgroupHintShown || this.objectiveProjection.hasSeenPrompt("selection.subgroup")) return;
    const prompt = this.objectiveProjection.resolvePrompt("selection.subgroup");
    if (this.cinematicPresentation.presentLocalTutorialHint(SUBGROUP_HINT_ID, prompt.text)) {
      this.subgroupHintShown = true;
    }
  }

  private handleCommand(command: GameCommand): void {
    const localPlayerNumber = getCurrentPlayerNumber(this.scene);
    if (localPlayerNumber !== undefined && command.playerNumber !== localPlayerNumber) return;
    const action = classifyTutorialCommandAction(command, (targetId) =>
      this.isEnemyTarget(targetId, localPlayerNumber)
    );
    if (action) {
      this.objectiveProjection.markPromptSeen(action, this.getRuntimeState());
    }
  }

  private isEnemyTarget(targetObjectId: string, localPlayerNumber: number | undefined): boolean {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex || localPlayerNumber === undefined) return false;
    const target = actorIndex.getActorById(targetObjectId);
    if (!target) return false;
    const owner = getActorComponent(target, OwnerComponent)?.getOwner();
    if (owner === undefined || owner === localPlayerNumber) return false;
    return !!getActorComponent(target, HealthComponent);
  }
}
