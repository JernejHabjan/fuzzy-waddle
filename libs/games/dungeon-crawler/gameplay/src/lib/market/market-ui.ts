import type { MarketSave, MarketSettings } from "./market-save";
import type { MarketDialogue, MarketOption } from "./market-story-types";
import { marketUiCss } from "./market-ui-css";
import { marketLandmarkLock, marketLandmarks, type MarketLandmarkId } from "./market-world";

type MarketPanel = "title" | "dialogue" | "pause" | "map" | "defeat" | "settings";

export interface MarketHud {
  room: string;
  subtitle: string;
  hearts: number;
  maxHearts: number;
  tea: number;
  objective: string;
  prompt?: string;
  pulse: boolean;
  arrow?: { x: number; y: number; angle: number };
  dodge: number;
  toast?: string;
}

export interface MarketUiActions {
  use: () => void;
  map: () => void;
  pause: () => void;
  resume: () => void;
  resumeTitle: () => void;
  retry: () => void;
  newGame: () => void;
  change: (key: keyof MarketSettings) => void;
  pin: (landmark: MarketLandmarkId) => void;
}

const controlsText = "Move  WASD / arrows   •   Swing  J / click   •   Dodge  Space   •   Pulse  K   •   Tea  Q";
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

  private readonly top = element("div", "market-top");
  private readonly titleText = element("strong");
  private readonly subtitle = element("small");
  private readonly hearts = element("span", "market-hearts");
  private readonly tea = element("span", "market-tea");
  private readonly objective = element("div", "market-objective");
  private readonly arrow = element("div", "market-arrow", "➤");
  private readonly use = element("button", "market-use");
  private readonly useLabel = element("span");
  private readonly keys = element("div", "market-keys", controlsText);
  private readonly toast = element("div", "market-toast");
  private readonly overlay = element("div", "market-overlay");
  private readonly panel = element("section", "market-panel");
  private readonly style = element("style");
  private readonly teaAction = this.action("tea", "Tea");
  private readonly pulseAction = this.action("pulse", "Pulse");
  private readonly dodgeAction = this.action("dodge", "Dodge");
  private mode?: MarketPanel;
  private currentDialogue?: MarketDialogue;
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
    tools.append(this.tool("Map", "M", handlers.map), this.tool("Pause", "Esc", handlers.pause));
    this.top.append(vitals, heading, tools);
    const controls = element("div", "market-controls");
    this.stick.append(this.base, this.thumb);
    this.actions.append(this.teaAction, this.pulseAction, this.dodgeAction, this.action("attack", "Swing"));
    controls.append(this.stick, this.actions);
    this.use.type = "button";
    this.use.append(this.useLabel, element("kbd", undefined, "E"));
    this.use.addEventListener("click", handlers.use);
    this.toast.setAttribute("role", "status");
    this.arrow.setAttribute("aria-hidden", "true");
    this.panel.setAttribute("role", "dialog");
    this.panel.setAttribute("aria-modal", "true");
    this.panel.addEventListener("keydown", this.trapFocus);
    this.overlay.append(this.panel);
    this.overlay.hidden = true;
    this.root.append(
      this.style,
      this.top,
      this.objective,
      this.arrow,
      controls,
      this.use,
      this.keys,
      this.toast,
      this.overlay
    );
    this.parent.append(this.root);
  }

  get modeActive(): MarketPanel | undefined {
    return this.mode;
  }

  get touch(): boolean {
    return matchMedia("(any-pointer: coarse)").matches || this.parent.clientWidth <= 560;
  }

  get controlsHeight(): number {
    return this.touch && this.parent.clientHeight > this.parent.clientWidth ? 134 : 0;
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
    if (hud.tea !== previous?.tea) this.tea.textContent = `${hud.tea} / 2 tea sips`;
    if (hud.objective !== previous?.objective) this.objective.textContent = hud.objective;
    if (hud.prompt !== previous?.prompt) this.useLabel.textContent = hud.prompt ?? "";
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
  }

  title(hasSave: boolean): void {
    this.open(
      "title",
      "The Market Below",
      ["Three market stalls have vanished. The well is taking orders.", "Grab your lunch and go downstairs."],
      "A Glasswick adventure"
    );
    if (hasSave) {
      this.choice("Continue", "Resume at the last safe entrance.", this.handlers.resumeTitle);
      this.choice("New delivery", "Start Pip’s first morning again.", () => {
        this.open("title", "Start a new delivery?", ["This replaces the current story save on this device."]);
        this.choice("Start over", undefined, this.handlers.newGame);
        this.choice("Keep my save", undefined, () => this.title(true));
        this.focus();
      });
    } else this.choice("Start delivery", "Meet Bea at the market.", this.handlers.resumeTitle);
    this.focus();
  }

  dialogue(dialogue: MarketDialogue): void {
    this.currentDialogue = dialogue;
    this.page = 0;
    this.showDialoguePage();
  }

  advanceDialogue(): void {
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
    this.choice("Settings", "Adjust motion, flashes, sound and vibration.", onSettings);
    this.choice("Return to title", "Continue later from the last safe entrance.", () => this.title(true));
    this.focus();
  }

  settings(settings: MarketSettings, back: () => void): void {
    this.open("settings", "Settings");
    const labels: Record<keyof MarketSettings, string> = {
      reducedMotion: "Reduced motion",
      noFlashes: "Disable flashing",
      music: "Music",
      effects: "Sound effects",
      vibration: "Vibration"
    };
    for (const key of Object.keys(labels) as (keyof MarketSettings)[]) {
      const button = element("button", "market-setting", labels[key]);
      button.type = "button";
      button.setAttribute("aria-pressed", String(settings[key]));
      const value = element("span", undefined, settings[key] ? "On" : "Off");
      button.append(value);
      button.addEventListener("click", () => {
        this.handlers.change(key);
        value.textContent = settings[key] ? "On" : "Off";
        button.setAttribute("aria-pressed", String(settings[key]));
      });
      this.panel.append(button);
    }
    this.choice("Back", undefined, back);
    this.focus();
  }

  map(save: MarketSave, pin: MarketLandmarkId | undefined, objective: string, tells: readonly string[]): void {
    this.open("map", "Pocket map", [objective]);
    const diagram = element("div", "market-map-plate");
    diagram.innerHTML = `<svg aria-hidden="true" viewBox="0 0 80 54" preserveAspectRatio="none">
      <path d="M0 49Q8 37 2 29T2 2H79V54H0Z" fill="#eed39c"/>
      <path d="M40 43H18L14 27V12M14 27H66V12M66 27L62 43H40V27" stroke="#ad845b" stroke-width="1.2" fill="none"/>
      <path d="M14 12L40 7L66 12" stroke="${save.flags.includes("gate-open") ? "#8d795c" : "#b7987d"}"
        stroke-dasharray="${save.flags.includes("gate-open") ? "0" : "1.5 2"}" stroke-width="1.2" fill="none"/>
      <path d="M5 8l2-4 2 4m63 6l2-4 2 4M7 39l2-4 2 4m63 2 2-4 2 4" stroke="#af9766" fill="none"/>
    </svg>`;
    for (const landmark of marketLandmarks) {
      const node = element("button", "market-pin");
      node.style.left = `${landmark.at.x / 12.8}%`;
      node.style.top = `${landmark.at.y / 9.05}%`;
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
        document.createTextNode(landmark.label)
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
    this.panel.append(diagram);
    const help = element("p", "market-map-help");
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

  defeat(practice: boolean): void {
    this.open("defeat", practice ? "A plate slipped!" : "Take a breather", [
      practice ? "The drill is ready for another run." : "Retry from the room entrance with full hearts and tea."
    ]);
    this.choice("Retry", undefined, this.handlers.retry);
    this.focus();
  }

  close(): void {
    this.overlay.hidden = true;
    this.mode = undefined;
    this.currentDialogue = undefined;
    this.root.focus({ preventScroll: true });
  }

  destroy(): void {
    this.root.remove();
    this.parent.style.position = this.originalPosition;
  }

  private open(mode: MarketPanel, title: string, paragraphs: readonly string[] = [], tag?: string): void {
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
    this.open("dialogue", dialogue.speaker, [dialogue.pages[this.page] ?? ""]);
    if (this.page < dialogue.pages.length - 1) this.choice("Continue", undefined, () => this.advanceDialogue());
    else if (dialogue.options?.length) {
      for (const option of dialogue.options) this.dialogueChoice(option);
      this.choice("Leave", undefined, this.handlers.resume);
    } else this.choice("Done", undefined, this.handlers.resume);
    this.focus();
  }

  private dialogueChoice({ label, effect, run }: MarketOption): void {
    this.choice(label, effect, () => {
      this.handlers.resume();
      run();
    });
  }

  private trapFocus = (event: KeyboardEvent): void => {
    if (event.key !== "Tab") return;
    const buttons = Array.from(this.panel.querySelectorAll<HTMLButtonElement>("button:enabled"));
    const active = buttons.indexOf(document.activeElement as HTMLButtonElement);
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
