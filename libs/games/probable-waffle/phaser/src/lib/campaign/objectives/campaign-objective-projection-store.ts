import { BehaviorSubject, Subject } from "rxjs";
import {
  buildCampaignObjectiveProjection,
  type CampaignInputMode,
  type CampaignInputPromptPresentation,
  type CampaignMissionRuntimeEffect,
  type CampaignObjectiveProjection,
  CampaignPresentationPriorityQueue,
  createDefaultCampaignInputPromptRegistry,
  createMissionTextResolver,
  type MissionDialogueBundle,
  type MissionObjectiveDefinition,
  type MissionSemanticInputAction
} from "@fuzzy-waddle/probable-waffle-campaign";
import type {
  CampaignMissionObjectiveStatus,
  CampaignMissionRuntimeJsonValue,
  CampaignMissionRuntimeState
} from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Defines the structured campaign objective notification contract for this module. Its declared surface makes
 * id, objective id, status, text, narration line id explicit to every consumer. Use this shared shape rather
 * than an ad-hoc object so adapters, persistence, and callers remain compatible.
 */
export interface CampaignObjectiveNotification {
  /**
   * stable id used by {@link CampaignObjectiveNotification} to correlate this value with related records,
   * events, or authored content; it is not a display label.
   */
  readonly id: string;
  /**
   * stable objective id used by {@link CampaignObjectiveNotification} to correlate this value with related
   * records, events, or authored content; it is not a display label.
   */
  readonly objectiveId: string;
  /**
   * discriminator for {@link CampaignObjectiveNotification}. It selects the valid branch and behavior, so
   * producers and consumers must keep it synchronized with the accompanying fields.
   */
  readonly status: CampaignMissionObjectiveStatus;
  /**
   * human-facing text for {@link CampaignObjectiveNotification}. It supports UI, narration, or diagnostics and
   * must not be used as the stable identity of the record.
   */
  readonly text: string;
  /**
   * Optional stable narration line id used by {@link CampaignObjectiveNotification} to correlate this value with
   * related records, events, or authored content; it is not a display label.
   */
  readonly narrationLineId?: string;
}

/** Defines the campaign objective projection store contract used by this module; its declared members form the compatible boundary for linked consumers. */
export class CampaignObjectiveProjectionStore {
  private readonly inputPrompts = createDefaultCampaignInputPromptRegistry();
  /**
   * Local-only presentation state recording which semantic controls the player has performed
   * during the current mission run. Intentionally reset on every new run and never persisted
   * into deterministic mission runtime state.
   */
  private readonly seenInputActions = new Set<MissionSemanticInputAction>();
  private readonly messages = new CampaignPresentationPriorityQueue();
  private readonly text: ReturnType<typeof createMissionTextResolver>;
  private readonly projectionSubject: BehaviorSubject<CampaignObjectiveProjection>;
  private readonly notificationSubject = new Subject<CampaignObjectiveNotification>();

  readonly projection$;
  readonly notifications$ = this.notificationSubject.asObservable();

  constructor(
    private readonly definitions: readonly MissionObjectiveDefinition[],
    private readonly dialogue: MissionDialogueBundle,
    initialState: CampaignMissionRuntimeState,
    private inputMode: CampaignInputMode
  ) {
    this.text = createMissionTextResolver(dialogue);
    this.projectionSubject = new BehaviorSubject(this.build(initialState));
    this.projection$ = this.projectionSubject.asObservable();
  }

  get projection(): CampaignObjectiveProjection {
    return this.projectionSubject.value;
  }

  rebuild(state: CampaignMissionRuntimeState): void {
    this.projectionSubject.next(this.build(state));
  }

  presentEffects(effects: readonly CampaignMissionRuntimeEffect[]): void {
    const notifications = new Map<string, Omit<CampaignObjectiveNotification, "text">>();
    for (const effect of effects) {
      if (effect.kind !== "objective-changed" || !isRecord(effect.detail)) continue;
      if (effect.detail["kind"] !== "status" || effect.detail["announce"] !== true) continue;
      const status = effect.detail["status"];
      if (!isObjectiveStatus(status)) continue;
      const definition = this.definitions.find((candidate) => candidate.id === effect.sourceId);
      if (!definition) continue;
      const narrationLineId = narrationLine(definition, status);
      const id = `objective:${effect.sourceId}:${status}:${effect.tick}`;
      this.messages.enqueue({
        id,
        sourceId: effect.sourceId,
        category:
          status === "failed" || status === "impossible"
            ? "objective-failure"
            : definition.kind === "tutorial"
              ? "tutorial"
              : "objective",
        text: `${notificationPrefix(status)}: ${this.text(definition.titleTextId)}`
      });
      notifications.set(id, {
        id,
        objectiveId: effect.sourceId,
        status,
        narrationLineId
      });
    }
    while (this.messages.size > 0) {
      const queued = this.messages.take();
      if (!queued) continue;
      const notification = notifications.get(queued.id);
      if (!notification) continue;
      this.notificationSubject.next({
        ...notification,
        text: queued.text
      });
    }
  }

  setInputMode(mode: CampaignInputMode, state: CampaignMissionRuntimeState): void {
    this.inputMode = mode;
    this.rebuild(state);
  }

  hasSeenPrompt(action: MissionSemanticInputAction): boolean {
    return this.seenInputActions.has(action);
  }

  resolvePrompt(action: MissionSemanticInputAction): CampaignInputPromptPresentation {
    return this.inputPrompts.resolve(action, this.inputMode, this.seenInputActions.has(action));
  }

  /**
   * Marks a semantic input prompt as seen for local presentation collapse during this mission run.
   * This state is strictly local and never mutates deterministic mission progress or saves.
   */
  markPromptSeen(action: MissionSemanticInputAction, state: CampaignMissionRuntimeState): void {
    if (this.seenInputActions.has(action)) return;
    this.seenInputActions.add(action);
    this.rebuild(state);
  }

  destroy(): void {
    this.messages.clear();
    this.notificationSubject.complete();
    this.projectionSubject.complete();
  }

  private build(state: CampaignMissionRuntimeState): CampaignObjectiveProjection {
    return buildCampaignObjectiveProjection(this.definitions, this.dialogue, state, {
      inputMode: this.inputMode,
      inputPrompts: this.inputPrompts,
      seenInputActions: this.seenInputActions
    });
  }
}

function isRecord(
  value: CampaignMissionRuntimeJsonValue | undefined
): value is { readonly [key: string]: CampaignMissionRuntimeJsonValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isObjectiveStatus(
  value: CampaignMissionRuntimeJsonValue | undefined
): value is CampaignMissionObjectiveStatus {
  return (
    value === "hidden" || value === "active" || value === "completed" || value === "failed" || value === "impossible"
  );
}

function narrationLine(
  definition: MissionObjectiveDefinition,
  status: CampaignMissionObjectiveStatus
): string | undefined {
  if (status === "active") return definition.display.narration?.revealLineId;
  if (status === "completed") return definition.display.narration?.completionLineId;
  if (status === "failed" || status === "impossible") return definition.display.narration?.failureLineId;
  return undefined;
}

function notificationPrefix(status: CampaignMissionObjectiveStatus): string {
  if (status === "active") return "Objective added";
  if (status === "completed") return "Objective completed";
  if (status === "impossible") return "Objective expired";
  return "Objective failed";
}
