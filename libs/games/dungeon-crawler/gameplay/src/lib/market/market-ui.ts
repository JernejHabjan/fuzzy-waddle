import type { MarketPoint } from "./market-combat";
import { marketDevCheckpoints } from "./market-dev-checkpoints";
import { drawMarketPocketMap, marketMapPosition } from "./market-pocket-map";
import type { MarketSave, MarketSettings } from "./market-save";
import { marketDifficultySettings, type MarketDifficulty } from "./market-difficulty";
import type { MarketDialogue, MarketOption } from "./market-story-types";
import { marketUiCss } from "./market-ui-css";
import type { MarketTutorialStep } from "./market-tutorial";
import { MarketTutorialView } from "./market-tutorial-view";
import { marketLandmarkLock, marketLandmarks, marketRooms, type MarketLandmarkId } from "./market-world";
import type { MarketRoomId, MarketSpecialRun } from "./market-world-types";

type MarketPanel = "title" | "dialogue" | "pause" | "map" | "defeat" | "settings";

export interface MarketHud {
  room: string;
  subtitle: string;
  hearts: number;
  maxHearts: number;
  tea: number;
  maxTea: number;
  objective: string;
  vaultAvailable: boolean;
  vaultStatus?: string;
  prompt?: string;
  pulse: boolean;
  arrow?: { x: number; y: number; angle: number };
  dodge: number;
  toast?: string;
  tutorial?: { step: MarketTutorialStep; index: number; total: number; reducedMotion: boolean };
}

export interface MarketUiActions {
  use: () => void;
  map: () => void;
  trackVault: () => void;
  pause: () => void;
  resume: () => void;
  resumeTitle: () => void;
  returnToTitle: () => void;
  exit?: () => void;
  startCheckpoint?: (save: MarketSave) => void;
  retry: () => void;
  newGame: () => void;
  change: (key: Exclude<keyof MarketSettings, "difficulty">, persist: boolean) => void;
  difficulty: (difficulty: MarketDifficulty, persist: boolean) => void;
  tutorialEnabled: () => boolean;
  toggleTutorial: (persist: boolean) => void;
  skipTutorial: () => void;
  advanceTutorial: () => void;
  dialoguePage: (speaker: string, page: string) => void;
  pin: (landmark: MarketLandmarkId) => void;
}

const controlsText =
  "Move  WASD / arrows   •   Interact  E   •   Swing  J / click   •   Dodge  Space   •   Pulse  K   •   Tea  Q";
const typewriterDelayMs = 26;
const typewriterPauseMs = (char: string): number => (".!?".includes(char) ? 120 : ",;:—".includes(char) ? 50 : 0);
const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  name?: string,
  value?: string
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (value) node.textContent = value;
  return node;
};

/** Interface controls use CSS pixels and live on the same host as the camera. */
export class MarketUi {
  readonly root = element("div", "market-ui");
  readonly stick = element("div", "market-stick");
  readonly base = element("span", "market-stick-base");
  readonly thumb = element("span", "market-stick-thumb");
  readonly actions = element("div", "market-actions");

  private readonly center = element("div", "market-center");
  private readonly top = element("div", "market-top");
  private readonly titleText = element("strong");
  private readonly subtitle = element("small");
  private readonly hearts = element("span", "market-hearts");
  private readonly tea = element("span", "market-tea");
  private readonly objective = element("div", "market-objective");
  private readonly vaultOffer = element("button", "market-vault-offer", "Side quest available · Lamp Vault");
  private readonly vaultStatus = element("div", "market-vault-status");
  private readonly arrow = element("div", "market-arrow", "➤");
  private readonly use = element("button", "market-use");
  private readonly useLabel = element("span");
  private readonly keys = element("div", "market-keys", controlsText);
  private readonly toast = element("div", "market-toast");
  private readonly overlay = element("div", "market-overlay");
  private readonly panel = element("section", "market-panel");
  private readonly style = element("style");
  private readonly mapTool: HTMLButtonElement;
  private readonly pauseTool: HTMLButtonElement;
  private readonly teaAction = this.action("tea", "Tea");
  private readonly pulseAction = this.action("pulse", "Pulse");
  private readonly dodgeAction = this.action("dodge", "Dodge");
  private readonly attackAction = this.action("attack", "Swing");
  private readonly tutorialView: MarketTutorialView;
  private mode?: MarketPanel;
  private currentDialogue?: MarketDialogue;
  private dialogueReducedMotion = false;
  private typewriter?: { timer?: ReturnType<typeof setTimeout>; finish: () => void; cancel: () => void };
  private backFromSettings?: () => void;
  private page = 0;
  private lastHud?: MarketHud;
  private readonly originalPosition: string;

  constructor(
    private readonly parent: HTMLElement,
    private readonly handlers: MarketUiActions
  ) {
    this.originalPosition = this.parent.style.position;
    this.root.tabIndex = -1;
    if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
    this.style.textContent = marketUiCss;
    const vitals = element("div", "market-vitals");
    vitals.append(this.hearts, this.tea);
    const heading = element("div", "market-heading");
    heading.append(this.titleText, this.subtitle);
    const tools = element("div", "market-tools");
    this.mapTool = this.tool("Map", "M", handlers.map);
    this.pauseTool = this.tool("Pause", "Esc", handlers.pause);
    this.mapTool.dataset["tool"] = "map";
    this.pauseTool.dataset["tool"] = "pause";
    tools.append(this.mapTool, this.pauseTool);
    const objectives = element("div", "market-objectives");
    this.vaultOffer.type = "button";
    this.vaultOffer.hidden = this.vaultStatus.hidden = true;
    this.vaultOffer.addEventListener("click", handlers.trackVault);
    objectives.append(this.objective, this.vaultOffer, this.vaultStatus);
    this.center.append(heading, objectives, this.toast);
    this.top.append(vitals, this.center, tools);
    const controls = element("div", "market-controls");
    this.stick.append(this.base, this.thumb);
    this.actions.append(this.teaAction, this.pulseAction, this.dodgeAction, this.attackAction);
    controls.append(this.stick, this.actions);
    this.use.type = "button";
    this.use.append(element("span", "market-use-action", "Interact"), this.useLabel, element("kbd", undefined, "E"));
    this.use.addEventListener("click", handlers.use);
    this.toast.setAttribute("role", "status");
    this.arrow.setAttribute("aria-hidden", "true");
    this.panel.setAttribute("role", "dialog");
    this.panel.setAttribute("aria-modal", "true");
    this.panel.addEventListener("keydown", this.trapFocus);
    this.overlay.append(this.panel);
    this.overlay.hidden = true;
    this.root.append(this.style, this.top, this.arrow, controls, this.use, this.keys, this.overlay);
    this.tutorialView = new MarketTutorialView(
      this.root,
      {
        stick: this.stick,
        use: this.use,
        attack: this.attackAction,
        dodge: this.dodgeAction,
        tea: this.teaAction,
        map: this.mapTool,
        pause: this.pauseTool
      },
      {
        skip: handlers.skipTutorial,
        advance: handlers.advanceTutorial
      }
    );
    this.parent.append(this.root);
  }

  get modeActive(): MarketPanel | undefined {
    return this.mode;
  }

  get touch(): boolean {
    if (matchMedia("(pointer: fine)").matches) return false;
    return matchMedia("(pointer: coarse)").matches || this.parent.clientWidth <= 560;
  }

  get controlsHeight(): number {
    return this.touch && this.parent.clientHeight > this.parent.clientWidth ? 134 : 0;
  }

  /** Bottom edge of the center heading/objective stack so navigation arrows never overlap the location or objective. */
  get headerBottom(): number {
    const centerRect = this.center.getBoundingClientRect();
    const rootRect = this.root.getBoundingClientRect();
    if (centerRect.height <= 0 || rootRect.height <= 0) return 105;
    return Math.ceil(centerRect.bottom - rootRect.top);
  }

  layout(): void {
    this.root.classList.toggle("market-touch", this.touch);
    this.root.style.setProperty("--market-control-height", `${this.controlsHeight}px`);
  }

  hud(hud: MarketHud): void {
    const previous = this.lastHud;
    this.lastHud = hud;
    if (hud.room !== previous?.room) this.titleText.textContent = hud.room;
    if (hud.subtitle !== previous?.subtitle) this.subtitle.textContent = hud.subtitle;
    if (hud.hearts !== previous?.hearts || hud.maxHearts !== previous?.maxHearts) {
      this.hearts.textContent = "♥".repeat(hud.hearts) + "♡".repeat(hud.maxHearts - hud.hearts);
      this.hearts.setAttribute("aria-label", `${hud.hearts} of ${hud.maxHearts} hearts`);
    }
    if (hud.tea !== previous?.tea || hud.maxTea !== previous?.maxTea)
      this.tea.textContent = `${hud.tea} / ${hud.maxTea} tea sips`;
    if (hud.objective !== previous?.objective) this.objective.textContent = hud.objective;
    if (hud.vaultStatus !== previous?.vaultStatus) this.vaultStatus.textContent = hud.vaultStatus ?? "";
    this.vaultOffer.hidden = !hud.vaultAvailable;
    this.vaultStatus.hidden = !hud.vaultStatus;
    if (hud.prompt !== previous?.prompt) {
      this.useLabel.textContent = hud.prompt ?? "";
      this.use.setAttribute("aria-label", hud.prompt ? `Interact: ${hud.prompt}` : "");
    }
    if (hud.toast !== previous?.toast) this.toast.textContent = hud.toast ?? "";
    this.use.hidden = !hud.prompt;
    this.toast.hidden = !hud.toast;
    this.arrow.hidden = !hud.arrow;
    if (hud.arrow) {
      this.arrow.style.left = `${hud.arrow.x}px`;
      this.arrow.style.top = `${hud.arrow.y}px`;
      this.arrow.style.transform = `translate(-50%,-50%) rotate(${hud.arrow.angle}rad)`;
    }
    this.teaAction.setAttribute("aria-disabled", String(!hud.tea));
    this.pulseAction.setAttribute("aria-disabled", String(!hud.pulse));
    this.dodgeAction.style.setProperty("--dodge", `${Math.round(hud.dodge * 100)}%`);
    this.tutorialView.render(
      hud.tutorial?.step,
      hud.tutorial?.index ?? 0,
      hud.tutorial?.total ?? 0,
      !!hud.tutorial?.reducedMotion,
      !!this.mode
    );
  }

  title(hasSave: boolean, settings: MarketSettings, warning?: string): void {
    this.open(
      "title",
      "The Market Below",
      [
        "Three market stalls have vanished. The well is taking orders.",
        "Grab your lunch and go downstairs.",
        ...(warning ? [warning] : [])
      ],
      "A Glasswick adventure"
    );
    if (hasSave) {
      this.choice("Continue", "Resume at the last safe entrance.", this.handlers.resumeTitle);
      this.choice("New delivery", "Start Pip’s first morning again.", () => {
        this.open("title", "Start a new delivery?", ["This replaces the current story save on this device."]);
        this.choice("Start over", undefined, this.handlers.newGame);
        this.choice("Keep my save", undefined, () => this.title(true, settings, warning));
        this.focus();
      });
    } else this.choice("Start delivery", "Meet Bea at the market.", this.handlers.resumeTitle);
    this.choice("Settings", `Difficulty · ${marketDifficultySettings[settings.difficulty].label}`, () =>
      this.settings(settings, () => this.title(hasSave, settings, warning), false)
    );
    const startCheckpoint = this.handlers.startCheckpoint;
    if (startCheckpoint)
      this.choice("Developer checkpoints", undefined, () => {
        this.open("title", "Developer checkpoints", [
          "Each checkpoint starts a temporary run. Return to the title to go back to your regular save."
        ]);
        for (const { label, detail, create } of marketDevCheckpoints) {
          this.choice(label, detail, () => startCheckpoint(create(settings)));
        }
        this.choice("Back to title", undefined, () => this.title(hasSave, settings, warning));
        this.focus();
      });
    if (this.handlers.exit) this.choice("Back to games", undefined, this.handlers.exit);
    this.focus();
  }

  dialogue(dialogue: MarketDialogue, reducedMotion = false): void {
    this.currentDialogue = dialogue;
    this.dialogueReducedMotion = reducedMotion;
    this.page = 0;
    this.showDialoguePage();
  }

  dismissDialogue(): boolean {
    const dismiss = this.currentDialogue?.onDismiss;
    if (!dismiss) return false;
    this.handlers.resume();
    dismiss();
    return true;
  }

  advanceDialogue(): void {
    if (this.typewriter) {
      this.typewriter.finish();
      return;
    }
    this.nextDialoguePage();
  }

  private nextDialoguePage(): void {
    const dialogue = this.currentDialogue;
    if (!dialogue) return;
    if (this.page + 1 < dialogue.pages.length) {
      this.page++;
      this.showDialoguePage();
    } else if (!dialogue.options?.length) this.close();
  }

  pause(onSettings: () => void): void {
    this.open("pause", "Paused", ["The market will wait."]);
    this.choice("Resume", undefined, this.handlers.resume);
    this.choice("Settings", "Adjust difficulty, motion, flashes, sound and vibration.", onSettings);
    this.choice("Return to title", undefined, this.handlers.returnToTitle);
    if (this.handlers.exit) this.choice("Back to games", undefined, this.handlers.exit);
    this.focus();
  }

  settings(settings: MarketSettings, back: () => void, persist = true): void {
    this.open("settings", "Settings");
    this.backFromSettings = back;
    const difficulties = element("fieldset", "market-difficulty");
    difficulties.append(element("legend", undefined, "Difficulty"));
    const buttons = element("div", "market-difficulty-buttons");
    const detail = element("small");
    detail.setAttribute("aria-live", "polite");
    const available = Object.keys(marketDifficultySettings) as MarketDifficulty[];
    for (const difficulty of available) {
      const button = element("button", "market-setting", marketDifficultySettings[difficulty].label);
      button.type = "button";
      button.setAttribute("aria-pressed", String(settings.difficulty === difficulty));
      button.addEventListener("click", () => {
        this.handlers.difficulty(difficulty, persist);
        for (const option of buttons.children) option.setAttribute("aria-pressed", String(option === button));
        detail.textContent = marketDifficultySettings[difficulty].description;
      });
      buttons.append(button);
    }
    detail.textContent = marketDifficultySettings[settings.difficulty].description;
    difficulties.append(buttons, detail, element("small", undefined, "Applies on room entry or retry."));
    this.panel.append(difficulties);
    type Toggle = Exclude<keyof MarketSettings, "difficulty">;
    const labels: Record<Toggle, string> = {
      reducedMotion: "Reduced motion",
      noFlashes: "Disable flashing",
      music: "Music",
      effects: "Sound effects",
      vibration: "Vibration"
    };
    for (const key of Object.keys(labels) as Toggle[]) {
      const button = element("button", "market-setting", labels[key]);
      button.type = "button";
      button.setAttribute("aria-pressed", String(settings[key]));
      const value = element("span", undefined, settings[key] ? "On" : "Off");
      button.append(value);
      button.addEventListener("click", () => {
        this.handlers.change(key, persist);
        value.textContent = settings[key] ? "On" : "Off";
        button.setAttribute("aria-pressed", String(settings[key]));
      });
      this.panel.append(button);
    }
    const tutorialButton = element("button", "market-setting", "Tutorial hints");
    const tutorialOn = this.handlers.tutorialEnabled();
    tutorialButton.type = "button";
    tutorialButton.setAttribute("aria-pressed", String(tutorialOn));
    const tutorialValue = element("span", undefined, tutorialOn ? "On" : "Off");
    tutorialButton.append(tutorialValue);
    tutorialButton.addEventListener("click", () => {
      this.handlers.toggleTutorial(persist);
      const enabled = this.handlers.tutorialEnabled();
      tutorialValue.textContent = enabled ? "On" : "Off";
      tutorialButton.setAttribute("aria-pressed", String(enabled));
    });
    this.panel.append(tutorialButton);
    this.choice("Back", undefined, () => this.closeSettings());
    this.focus();
  }

  closeSettings(): void {
    const back = this.backFromSettings;
    this.backFromSettings = undefined;
    back?.();
  }

  map(
    save: MarketSave,
    roomId: MarketRoomId,
    player: MarketPoint,
    pin: MarketLandmarkId | undefined,
    objective: string,
    tells: readonly string[]
  ): void {
    this.open("map", "Pocket map", [objective]);
    if (roomId !== "village") {
      const room = marketRooms[roomId];
      const detail = element("details", "market-map-detail");
      const local = element("div", "market-map-local");
      local.innerHTML = drawMarketPocketMap(room, save, player);
      detail.append(element("summary", undefined, `Current room · ${room.name}`), local);
      this.panel.append(detail);
    }
    const village = marketRooms.village;
    const diagram = element("div", "market-map-plate");
    diagram.style.aspectRatio = `${village.width} / ${village.height}`;
    diagram.innerHTML = drawMarketPocketMap(village, save);
    for (const landmark of marketLandmarks) {
      const node = element("button", "market-pin");
      const at = marketMapPosition(village, landmark.at);
      node.style.left = `${at.x}%`;
      node.style.top = `${at.y}%`;
      const visited =
        landmark.id === "old-steps"
          ? save.visited.includes("pantry")
          : landmark.id === "east-gate"
            ? save.visited.includes("reading")
            : landmark.id === "well"
              ? save.visited.includes("landing")
              : false;
      const locked = marketLandmarkLock(landmark.id, save);
      node.append(
        element("span", undefined, locked ? "×" : visited ? "◆" : "◇"),
        element("strong", undefined, landmark.label)
      );
      if (locked) {
        node.disabled = true;
        node.setAttribute("aria-label", locked);
        node.title = locked;
      }
      node.setAttribute("aria-pressed", String(landmark.id === pin));
      node.addEventListener("click", () => this.handlers.pin(landmark.id));
      diagram.append(node);
    }
    if (roomId === "village") {
      const marker = element("span", "market-map-position");
      const at = marketMapPosition(village, player);
      marker.style.left = `${at.x}%`;
      marker.style.top = `${at.y}%`;
      marker.setAttribute("role", "img");
      marker.setAttribute("aria-label", "Your position");
      diagram.append(marker);
    }
    this.panel.append(diagram);
    const help = element("p", "market-map-help");
    help.append(element("small", undefined, "● Your position   ·   Hatched areas are closed"));
    help.append(
      element(
        "small",
        undefined,
        save.visited.includes("reading") ||
          save.chapter === "library" ||
          save.chapter === "dispatch" ||
          save.chapter === "festival"
          ? "East Gate • Library pass received"
          : "East Gate • Requires the library pass"
      )
    );
    help.append(
      element(
        "small",
        undefined,
        save.flags.includes("poster")
          ? "Well stairs • Dispatch address received"
          : "Well stairs • Requires an address from the registry"
      )
    );
    help.append(element("small", undefined, marketLandmarkLock("common", save) ?? "Common shortcut • Open"));
    for (const tell of tells) help.append(element("small", undefined, tell));
    this.panel.append(help);
    this.choice(
      "Close map",
      pin ? "The edge arrow follows your pin." : "Tap a landmark to pin it.",
      this.handlers.resume
    );
    this.focus();
  }

  defeat(specialRun: MarketSpecialRun, settings: MarketSettings, onLeave?: () => void): void {
    const title =
      specialRun === "bram" ? "A plate slipped!" : specialRun === "faune" ? "Outpaced by Faune!" : "Take a breather";
    const detail =
      specialRun === "bram"
        ? "The drill is ready for another run."
        : specialRun === "faune"
          ? "Faune’s blunted blades caught up. Retry with full supplies or step out."
          : "Retry from the room entrance with full hearts and tea.";
    this.open("defeat", title, [detail]);
    this.choice("Retry", undefined, this.handlers.retry);
    if (specialRun && onLeave) {
      this.choice(specialRun === "faune" ? "Leave trial" : "Leave drill", undefined, onLeave);
    }
    this.choice("Settings", "Change difficulty before retrying.", () =>
      this.settings(settings, () => this.defeat(specialRun, settings, onLeave))
    );
    this.focus();
  }

  close(): void {
    this.stopTypewriter();
    this.overlay.hidden = true;
    this.mode = undefined;
    this.currentDialogue = undefined;
    this.root.focus({ preventScroll: true });
  }

  destroy(): void {
    this.stopTypewriter();
    this.tutorialView.destroy();
    this.root.remove();
    this.parent.style.position = this.originalPosition;
  }

  private open(mode: MarketPanel, title: string, paragraphs: readonly string[] = [], tag?: string): void {
    this.stopTypewriter();
    this.mode = mode;
    this.overlay.classList.toggle("market-dialogue", mode === "dialogue");
    this.overlay.classList.toggle("market-title", mode === "title");
    this.overlay.hidden = false;
    this.panel.replaceChildren();
    this.panel.scrollTop = 0;
    this.panel.setAttribute("aria-label", title);
    if (tag) this.panel.append(element("small", "market-panel-tag", tag));
    this.panel.append(element(mode === "title" ? "h1" : "h2", undefined, title));
    for (const paragraph of paragraphs) this.panel.append(element("p", undefined, paragraph));
  }

  private showDialoguePage(): void {
    const dialogue = this.currentDialogue;
    if (!dialogue) return;
    const page = dialogue.pages[this.page] ?? "";
    this.open("dialogue", dialogue.speaker);
    const paragraph = element("p");
    this.panel.append(paragraph);
    this.renderDialogueText(paragraph, page);
    this.handlers.dialoguePage(dialogue.speaker, page);
    if (this.page < dialogue.pages.length - 1) this.choice("Continue", undefined, () => this.nextDialoguePage());
    else if (dialogue.options?.length) {
      for (const option of dialogue.options) this.dialogueChoice(option);
      if (!dialogue.onDismiss) this.choice("Leave", undefined, this.handlers.resume);
    } else this.choice("Done", undefined, this.handlers.resume);
    this.focus();
  }

  private renderDialogueText(paragraph: HTMLParagraphElement, page: string): void {
    const reduced =
      this.dialogueReducedMotion ||
      (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const chars = Array.from(page);
    if (reduced || chars.length === 0) {
      paragraph.textContent = page;
      return;
    }

    const shown = element("span", "market-type-shown");
    const rest = element("span", "market-type-rest", page);
    paragraph.classList.add("market-typing");
    paragraph.append(shown, rest);

    let index = 0;
    const onClick = () => finish();
    const clear = () => {
      if (state.timer !== undefined) clearTimeout(state.timer);
      state.timer = undefined;
      if (this.typewriter === state) this.typewriter = undefined;
      paragraph.removeEventListener("click", onClick);
      paragraph.classList.remove("market-typing");
    };
    const finish = () => {
      clear();
      paragraph.textContent = page;
    };
    const state: { timer?: ReturnType<typeof setTimeout>; finish: () => void; cancel: () => void } = {
      finish,
      cancel: clear
    };
    this.typewriter = state;
    paragraph.addEventListener("click", onClick);

    const step = () => {
      index += 1;
      if (index >= chars.length) {
        finish();
        return;
      }
      shown.textContent = chars.slice(0, index).join("");
      rest.textContent = chars.slice(index).join("");
      const char = chars[index - 1] ?? "";
      state.timer = setTimeout(step, typewriterDelayMs + typewriterPauseMs(char));
    };

    state.timer = setTimeout(step, typewriterDelayMs);
  }

  private stopTypewriter(): void {
    this.typewriter?.cancel();
  }

  private dialogueChoice({ label, effect, run }: MarketOption): void {
    this.choice(label, effect, () => {
      this.handlers.resume();
      run();
    });
  }

  private trapFocus = (event: KeyboardEvent): void => {
    if (event.key !== "Tab") return;
    const buttons = Array.from(this.panel.querySelectorAll<HTMLElement>("button:enabled, summary"));
    const active = buttons.indexOf(document.activeElement as HTMLElement);
    if (!buttons.length || (active !== -1 && active > 0 && active < buttons.length - 1)) return;
    if ((event.shiftKey && active === 0) || (!event.shiftKey && active === buttons.length - 1)) {
      event.preventDefault();
      buttons[event.shiftKey ? buttons.length - 1 : 0]?.focus();
    }
  };

  private focus(): void {
    this.panel.querySelector<HTMLButtonElement>("button:enabled")?.focus({ preventScroll: true });
  }

  private choice(label: string, effect: string | undefined, run: () => void): void {
    const button = element("button", "market-choice", label);
    button.type = "button";
    if (effect) button.append(element("small", undefined, effect));
    button.addEventListener("click", run);
    this.panel.append(button);
  }

  private tool(label: string, key: string, run: () => void): HTMLButtonElement {
    const button = element("button", "market-tool", label);
    button.type = "button";
    button.append(element("kbd", undefined, key));
    button.addEventListener("click", run);
    return button;
  }

  private action(action: string, label: string): HTMLButtonElement {
    const button = element("button", "market-action", label);
    button.type = "button";
    button.dataset["action"] = action;
    return button;
  }
}
