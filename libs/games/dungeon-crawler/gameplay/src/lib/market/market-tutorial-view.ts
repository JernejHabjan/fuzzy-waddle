import type { MarketTutorialStep } from "./market-tutorial";

const createEl = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

export interface MarketTutorialViewActions {
  skip: () => void;
  advance: () => void;
}

/**
 * Renders the contextual tutorial callout card and arrow over the real HUD controls.
 * Only the action buttons accept pointer events, so presses never leak onto the game canvas.
 */
export class MarketTutorialView {
  readonly root = createEl("div", "market-tutorial");
  private readonly card = createEl("div", "market-tutorial-card");
  private readonly meta = createEl("div", "market-tutorial-meta");
  private readonly title = createEl("strong");
  private readonly stepCount = createEl("span", "market-tutorial-count");
  private readonly body = createEl("p", "market-tutorial-text");
  private readonly buttons = createEl("div", "market-tutorial-buttons");
  private readonly nextButton = createEl("button", "market-tutorial-next");
  private readonly skipButton = createEl("button", "market-tutorial-skip", "Skip tutorial");
  private readonly arrow = createEl("span", "market-tutorial-arrow");
  private lastSignature = "";
  private lastLayoutKey = "";

  constructor(
    private readonly host: HTMLElement,
    private readonly anchors: Record<NonNullable<MarketTutorialStep["anchor"]>, HTMLElement>,
    actions: MarketTutorialViewActions
  ) {
    this.root.hidden = true;
    this.body.setAttribute("aria-live", "polite");
    this.arrow.setAttribute("aria-hidden", "true");
    this.nextButton.type = "button";
    this.skipButton.type = "button";
    for (const button of [this.nextButton, this.skipButton]) {
      button.addEventListener("pointerdown", (event) => event.stopPropagation());
    }
    this.nextButton.addEventListener("click", (event) => {
      event.stopPropagation();
      actions.advance();
    });
    this.skipButton.addEventListener("click", (event) => {
      event.stopPropagation();
      actions.skip();
    });
    this.meta.append(this.title, this.stepCount);
    this.buttons.append(this.nextButton, this.skipButton);
    this.card.append(this.meta, this.body, this.buttons);
    this.root.append(this.arrow, this.card);
    this.host.append(this.root);
  }

  render(
    step: MarketTutorialStep | undefined,
    index: number,
    total: number,
    reducedMotion: boolean,
    hidden: boolean
  ): void {
    if (!step || hidden) {
      this.root.hidden = true;
      this.lastSignature = "";
      this.lastLayoutKey = "";
      return;
    }
    this.root.hidden = false;
    this.root.classList.toggle("market-tutorial-still", reducedMotion);
    const signature = `${step.id}:${step.title}:${step.text}:${step.anchor ?? ""}:${step.skippableStep}:${index}:${total}`;
    if (signature !== this.lastSignature) {
      this.lastSignature = signature;
      this.title.textContent = step.title;
      this.stepCount.textContent = `${index} / ${total}`;
      this.body.textContent = step.text;
      this.nextButton.hidden = !step.skippableStep;
      this.nextButton.textContent = index >= total ? "Done" : "Got it";
    }
    this.position(step);
  }

  destroy(): void {
    this.root.remove();
  }

  private position(step: MarketTutorialStep): void {
    const hostRect = this.host.getBoundingClientRect();
    if (hostRect.width <= 0 || hostRect.height <= 0) return;
    const anchor = step.anchor ? this.anchors[step.anchor] : undefined;
    const targetRect = anchor && !anchor.hidden ? anchor.getBoundingClientRect() : undefined;
    const hasTarget = !!targetRect && targetRect.width > 0 && targetRect.height > 0;
    const touch = this.host.classList.contains("market-touch");
    const layoutKey = [
      this.lastSignature,
      touch ? 1 : 0,
      Math.round(hostRect.width),
      Math.round(hostRect.height),
      targetRect ? Math.round(targetRect.left - hostRect.left) : "",
      targetRect ? Math.round(targetRect.top - hostRect.top) : "",
      targetRect ? Math.round(targetRect.width) : "",
      targetRect ? Math.round(targetRect.height) : ""
    ].join(":");
    if (layoutKey === this.lastLayoutKey) return;
    this.lastLayoutKey = layoutKey;

    const cardWidth = this.card.offsetWidth || 240;
    const cardHeight = this.card.offsetHeight || 90;
    const margin = 10;

    if (!hasTarget || !targetRect) {
      this.arrow.hidden = true;
      const bottomClear = touch ? 132 : 46;
      const left = clamp(
        hostRect.width / 2 - cardWidth / 2,
        margin,
        Math.max(margin, hostRect.width - cardWidth - margin)
      );
      const top = clamp(
        hostRect.height - cardHeight - bottomClear,
        margin,
        Math.max(margin, hostRect.height - cardHeight - margin)
      );
      this.card.style.left = `${left}px`;
      this.card.style.top = `${top}px`;
      return;
    }

    const relLeft = targetRect.left - hostRect.left;
    const relTop = targetRect.top - hostRect.top;
    const relCenterX = relLeft + targetRect.width / 2;
    const relBottom = relTop + targetRect.height;
    const placeBelow = relTop + targetRect.height / 2 < hostRect.height / 2;
    const gap = 22;

    const cardLeft = clamp(relCenterX - cardWidth / 2, margin, Math.max(margin, hostRect.width - cardWidth - margin));
    const desiredTop = placeBelow ? relBottom + gap : relTop - cardHeight - gap;
    const cardTop = clamp(desiredTop, margin, Math.max(margin, hostRect.height - cardHeight - margin));

    this.card.style.left = `${cardLeft}px`;
    this.card.style.top = `${cardTop}px`;
    this.arrow.hidden = false;
    this.arrow.dataset["dir"] = placeBelow ? "up" : "down";
    this.arrow.textContent = placeBelow ? "▲" : "▼";
    this.arrow.style.left = `${clamp(relCenterX, margin + 8, hostRect.width - margin - 8)}px`;
    this.arrow.style.top = `${placeBelow ? relBottom + 11 : relTop - 11}px`;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
