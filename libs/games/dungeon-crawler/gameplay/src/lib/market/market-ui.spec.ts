import { MarketUi, type MarketUiActions } from "./market-ui";

function createHandlers(): MarketUiActions {
  return {
    use: jest.fn(),
    map: jest.fn(),
    trackVault: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    resumeTitle: jest.fn(),
    returnToTitle: jest.fn(),
    exit: jest.fn(),
    retry: jest.fn(),
    newGame: jest.fn(),
    change: jest.fn(),
    difficulty: jest.fn(),
    tutorialEnabled: () => false,
    toggleTutorial: jest.fn(),
    skipTutorial: jest.fn(),
    advanceTutorial: jest.fn(),
    dialoguePage: jest.fn(),
    pin: jest.fn()
  };
}

describe("MarketUi controls", () => {
  it.each([
    { primary: "fine", width: 1440, touch: false },
    { primary: "fine", width: 500, touch: false },
    { primary: "coarse", width: 844, touch: true },
    { primary: "none", width: 390, touch: true }
  ])("uses touch controls $touch with primary pointer $primary and width $width", ({ primary, width, touch }) => {
    const previousMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (query: string) => ({ matches: query === `(pointer: ${primary})` || query === "(any-pointer: coarse)" })
    });
    const parent = document.createElement("div");
    Object.defineProperty(parent, "clientWidth", { value: width });
    const ui = new MarketUi(parent, createHandlers());

    try {
      ui.layout();
      expect(ui.root.classList.contains("market-touch")).toBe(touch);
    } finally {
      ui.destroy();
      if (previousMedia) Object.defineProperty(window, "matchMedia", previousMedia);
      else Reflect.deleteProperty(window, "matchMedia");
    }
  });

  it("offers Back to games in the title and pause menus", () => {
    const handlers = createHandlers();
    const parent = document.createElement("div");
    const ui = new MarketUi(parent, handlers);
    const settings = {
      difficulty: "normal" as const,
      reducedMotion: false,
      noFlashes: false,
      music: true,
      effects: true,
      vibration: true
    };

    try {
      ui.title(false, settings);
      const titleButtons = Array.from(parent.querySelectorAll<HTMLButtonElement>(".market-choice"));
      const titleBack = titleButtons.find((button) => button.textContent?.trim() === "Back to games");
      expect(titleBack).toBeTruthy();
      titleBack?.click();
      expect(handlers.exit).toHaveBeenCalledTimes(1);

      ui.pause(jest.fn());
      const pauseButtons = Array.from(parent.querySelectorAll<HTMLButtonElement>(".market-choice"));
      const pauseBack = pauseButtons.find((button) => button.textContent?.trim() === "Back to games");
      expect(pauseBack).toBeTruthy();
      pauseBack?.click();
      expect(handlers.exit).toHaveBeenCalledTimes(2);
    } finally {
      ui.destroy();
    }
  });
});

describe("MarketUi dialogue typewriter", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("reveals dialogue text progressively while preserving full textContent for layout stability", () => {
    const parent = document.createElement("div");
    const ui = new MarketUi(parent, createHandlers());
    try {
      ui.dialogue({ speaker: "Bea", pages: ["Hi, Pip."] });
      const paragraph = parent.querySelector(".market-panel p") as HTMLParagraphElement;
      const shown = () => paragraph.querySelector(".market-type-shown")?.textContent ?? "";
      const rest = () => paragraph.querySelector(".market-type-rest")?.textContent ?? "";

      expect(paragraph.classList.contains("market-typing")).toBe(true);
      expect(paragraph.textContent).toBe("Hi, Pip.");
      expect(shown()).toBe("");
      expect(rest()).toBe("Hi, Pip.");

      jest.advanceTimersByTime(26);
      expect(shown()).toBe("H");
      expect(rest()).toBe("i, Pip.");

      jest.advanceTimersByTime(26 * 2);
      expect(shown()).toBe("Hi,");
      expect(rest()).toBe(" Pip.");

      // Comma adds a 50ms pause before revealing the next character.
      jest.advanceTimersByTime(26);
      expect(shown()).toBe("Hi,");
      jest.advanceTimersByTime(50);
      expect(shown()).toBe("Hi, ");

      jest.runAllTimers();
      expect(paragraph.classList.contains("market-typing")).toBe(false);
      expect(paragraph.querySelector(".market-type-rest")).toBeNull();
      expect(paragraph.textContent).toBe("Hi, Pip.");
    } finally {
      ui.destroy();
    }
  });

  it("finishes the current line on advanceDialogue before advancing to the next page", () => {
    const parent = document.createElement("div");
    const ui = new MarketUi(parent, createHandlers());
    try {
      ui.dialogue({ speaker: "Bea", pages: ["First line.", "Second line."] });
      const paragraph = () => parent.querySelector(".market-panel p") as HTMLParagraphElement;

      jest.advanceTimersByTime(26);
      expect(paragraph().classList.contains("market-typing")).toBe(true);

      ui.advanceDialogue();
      expect(paragraph().classList.contains("market-typing")).toBe(false);
      expect(paragraph().textContent).toBe("First line.");

      ui.advanceDialogue();
      expect(paragraph().textContent).toBe("Second line.");
      expect(paragraph().classList.contains("market-typing")).toBe(true);
    } finally {
      ui.destroy();
    }
  });

  it("finishes the current line immediately when clicking the paragraph", () => {
    const parent = document.createElement("div");
    const ui = new MarketUi(parent, createHandlers());
    try {
      ui.dialogue({ speaker: "Bea", pages: ["Click to finish."] });
      const paragraph = parent.querySelector(".market-panel p") as HTMLParagraphElement;
      expect(paragraph.classList.contains("market-typing")).toBe(true);

      paragraph.click();
      expect(paragraph.classList.contains("market-typing")).toBe(false);
      expect(paragraph.textContent).toBe("Click to finish.");
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      ui.destroy();
    }
  });

  it("renders immediately when reducedMotion is enabled", () => {
    const parent = document.createElement("div");
    const ui = new MarketUi(parent, createHandlers());
    try {
      ui.dialogue({ speaker: "Bea", pages: ["Instant line."] }, true);
      const paragraph = parent.querySelector(".market-panel p") as HTMLParagraphElement;
      expect(paragraph.classList.contains("market-typing")).toBe(false);
      expect(paragraph.textContent).toBe("Instant line.");
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      ui.destroy();
    }
  });

  it("advances to the next page when clicking Continue even while typing", () => {
    const parent = document.createElement("div");
    const ui = new MarketUi(parent, createHandlers());
    try {
      ui.dialogue({ speaker: "Bea", pages: ["First line.", "Second line."] });
      const continueButton = parent.querySelector(".market-choice") as HTMLButtonElement;
      expect(continueButton.textContent).toBe("Continue");

      continueButton.click();
      const paragraph = parent.querySelector(".market-panel p") as HTMLParagraphElement;
      expect(paragraph.textContent).toBe("Second line.");
      expect(paragraph.classList.contains("market-typing")).toBe(true);
    } finally {
      ui.destroy();
    }
  });

  it("cancels pending timers on close and destroy", () => {
    const parent = document.createElement("div");
    const ui = new MarketUi(parent, createHandlers());
    ui.dialogue({ speaker: "Bea", pages: ["Long dialogue line here."] });
    expect(jest.getTimerCount()).toBe(1);

    ui.close();
    expect(jest.getTimerCount()).toBe(0);

    ui.dialogue({ speaker: "Bea", pages: ["Another long line here."] });
    expect(jest.getTimerCount()).toBe(1);

    ui.destroy();
    expect(jest.getTimerCount()).toBe(0);
  });
});
