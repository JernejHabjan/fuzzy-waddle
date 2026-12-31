import { loadMarketSave, storeMarketSave } from "./market-save.repository";
import { environment } from "@fuzzy-waddle/environments/environment";
import Phaser from "phaser";
import { createMarketAnimations } from "./market-art";
import { MarketAudio } from "./market-audio";
import { MarketCamera } from "./market-camera";
import { MarketCombat, type MarketCombatEvent, type MarketPoint } from "./market-combat";
import { MarketCombatView } from "./market-combat-view";
import { dispatchEncounter } from "./market-dispatch";
import type { MarketDifficulty } from "./market-difficulty";
import { MarketInput } from "./market-input";
import { MarketNavigation } from "./market-navigation";
import { flag } from "./market-room-design";
import { MarketRoomView, marketDirection } from "./market-room-view";
import { addMarketFlag, newMarketSave, type MarketSave, type MarketSettings } from "./market-save";
import { currentSnack, marketStory, recordClear } from "./market-story";
import type { MarketOption } from "./market-story-types";
import { MarketTutorial } from "./market-tutorial";
import { MarketUi } from "./market-ui";
import { fauneDuelEncounter } from "./market-vault";
import { atLeast } from "./market-village";
import { entryPoint, marketRooms, roomObstacles, roomWalkable } from "./market-world";
import type { MarketRoomId, MarketSpecialRun, MarketZone } from "./market-world-types";

/** The scene owns the running attempt. Only story transactions and safe entry points live in MarketSave. */
export default class MarketScene extends Phaser.Scene {
  private save!: MarketSave;
  private ui!: MarketUi;
  private inputState!: MarketInput;
  private worldView!: MarketRoomView;
  private cameraView!: MarketCamera;
  private combatView!: MarketCombatView;
  private navigation!: MarketNavigation;
  private readonly combat = new MarketCombat();
  private readonly audio = new MarketAudio();
  private readonly tutorial = new MarketTutorial();
  private player: MarketPoint = { x: 0, y: 0 };
  private room = marketRooms.inn;
  private entry = "bed";
  private obstacles: MarketZone[] = [];
  private writable = false;
  /** While a developer run is active, this holds the regular session and disables checkpoint writes. */
  private regularSave?: MarketSave;
  private hasRegularProgress = false;
  private ready = false;
  private lifetime?: AbortController;
  private toast?: string;
  private toastUntil = 0;
  private lastTime = 0;
  private playTime = 0;
  private lastSwing = -Infinity;
  private specialRun: MarketSpecialRun = null;
  private chapterBeforeChange: MarketSave["chapter"] = "breakfast";
  private shownFestivalStall = false;

  constructor() {
    super({ key: "market" });
  }

  create(): void {
    createMarketAnimations(this);
    this.lifetime = new AbortController();
    const signal = this.lifetime.signal;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.dispose, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.releaseHost, this);
    void loadMarketSave().then(({ save, writable }) => {
      if (signal.aborted) return;
      this.writable = writable;
      this.startMarket(save, signal);
    });
  }

  private startMarket(restored: MarketSave | null, signal: AbortSignal): void {
    this.regularSave = undefined;
    this.save = restored ?? newMarketSave();
    this.hasRegularProgress = !!restored;
    this.chapterBeforeChange = this.save.chapter;
    this.shownFestivalStall = flag(this.save, "festival-stall");
    this.tutorial.reset(flag(this.save, "tutorial-done"));
    const canvas = this.game.canvas;
    const parent = canvas.parentElement;
    if (!parent) return;
    this.ui = new MarketUi(parent, {
      use: () => this.interact(),
      map: () => this.openMap(),
      trackVault: () => {
        if (this.ui.modeActive) return;
        this.navigation.trackVault();
        this.openMap();
      },
      pause: () => this.togglePause(),
      resume: () => this.resume(),
      resumeTitle: () => this.resumeFromTitle(),
      returnToTitle: () => this.showTitle(),
      exit: () => {
        this.game.canvas.parentElement?.dispatchEvent(new CustomEvent("market-exit", { bubbles: true }));
      },
      startCheckpoint: environment.production ? undefined : (save) => this.startCheckpoint(save),
      retry: () => this.retry(),
      newGame: () => this.newGame(),
      change: (key, persist) => this.changeSetting(key, persist),
      difficulty: (difficulty, persist) => this.changeDifficulty(difficulty, persist),
      tutorialEnabled: () => !flag(this.save, "tutorial-done"),
      toggleTutorial: (persist) => this.toggleTutorial(persist),
      skipTutorial: () => this.finishTutorial(),
      advanceTutorial: () => {
        if (this.tutorial.advance()) this.finishTutorial();
      },
      dialoguePage: (speaker, page) => this.audio.dialogue(speaker, page, this.save.settings),
      pin: (landmark) => this.navigation.togglePin(landmark, this.save, this.room.id, this.player)
    });
    this.inputState = new MarketInput(
      canvas,
      this.ui.stick,
      this.ui.base,
      this.ui.thumb,
      this.ui.actions,
      (action) => {
        if (action === "use") this.interact();
        if (action === "map") this.openMap();
        if (action === "pause") this.togglePause();
      },
      () => this.audio.unlock()
    );
    this.worldView = new MarketRoomView(this);
    this.cameraView = new MarketCamera(this.cameras.main, canvas);
    this.combatView = new MarketCombatView(this, 7, 4200);
    this.navigation = new MarketNavigation(this.ui, this.worldView, this.cameraView, this.combat);
    this.enter(this.save.safe.room, this.save.safe.entry, false);
    this.combat.restock(currentSnack(this.save));
    this.showTitle();
    this.inputState.setEnabled(false);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fit, this);
    window.addEventListener("blur", this.onBlur, { signal });
    document.addEventListener("visibilitychange", this.onVisibility, { signal });
    this.ready = true;
  }

  override update(time: number, elapsed: number): void {
    if (!this.ready) return;
    this.lastTime = time;
    if (!this.ui.modeActive) this.step(Math.min(35, elapsed));
    this.worldView.updateEffects(time, this.room, this.save);
    this.navigation.showHud(
      this.room,
      this.save,
      this.player,
      this.specialRun,
      time < this.toastUntil ? this.toast : undefined,
      (promptVisible) => {
        const step = this.tutorial.current({
          touch: this.ui.touch,
          promptVisible,
          mapUnlocked: atLeast(this.save, "inspect"),
          hasTea: this.combat.tea > 0
        });
        return step ? { step, index: this.tutorial.index(), total: this.tutorial.total } : undefined;
      }
    );
  }

  private step(delta: number): void {
    const input = this.inputState.read((mouse) => this.cameraView.aim(mouse, this.player));
    this.playTime += delta;
    const frame = this.combat.step(delta, this.player, input, {
      snack: currentSnack(this.save),
      charm: this.save.choices.charm,
      pulseTuned: flag(this.save, "vault-reward"),
      pulseUnlocked: flag(this.save, "poster"),
      courierPin: flag(this.save, "faune-duel-won")
    });
    const length = Math.max(1, Math.hypot(input.moveX, input.moveY));
    const baseSpeed = this.room.kind === "outside" ? 114 : 97;
    const speed = flag(this.save, "faune-duel-won") ? Math.round(baseSpeed * 1.1) : baseSpeed;
    const velocity = frame.velocityOverride ?? { x: (input.moveX / length) * speed, y: (input.moveY / length) * speed };
    const beforeX = this.player.x;
    const beforeY = this.player.y;
    const next = { x: this.player.x + (velocity.x * delta) / 1000, y: this.player.y + (velocity.y * delta) / 1000 };
    if (roomWalkable(this.room, this.save, { x: next.x, y: this.player.y }, this.obstacles)) this.player.x = next.x;
    if (roomWalkable(this.room, this.save, { x: this.player.x, y: next.y }, this.obstacles)) this.player.y = next.y;
    if (this.tutorial.recordMove(Math.hypot(this.player.x - beforeX, this.player.y - beforeY))) this.finishTutorial();
    if (input.attack && this.tutorial.complete("swing")) this.finishTutorial();
    this.navigation.advanceChase(delta, this.room, this.save, this.player);
    const outside = this.room.kind !== "stone";
    this.audio.step(
      delta,
      (this.save.chapter === "festival" && this.room.id === this.save.choices.venue) ||
        (this.save.choices.venue === "common" && this.room.id === "village")
        ? "festival"
        : outside
          ? "surface"
          : "stone",
      this.save.settings
    );
    if (input.attack && outside && !this.specialRun && this.playTime - this.lastSwing > 340) {
      this.lastSwing = this.playTime;
      this.audio.cue("swing-miss", this.save.settings);
    }
    for (const event of frame.events) this.combatEvent(event);
    this.cameraView.track(this.room, this.player);
    this.worldView.moveActor(
      this.worldView.player,
      "player",
      this.player,
      this.playTime - this.lastSwing < 185 ? "attack" : Math.hypot(velocity.x, velocity.y) > 4 ? "walk" : "idle",
      marketDirection(this.combat.facing),
      this.save.settings.reducedMotion
    );
    this.worldView.syncEnemies(this.combat, this.save.settings.reducedMotion, this.playTime);
    this.worldView.syncBarrels(this.combat);
    this.worldView.syncFire(this.combat, this.save.settings);
    this.combatView.render(this.combat, this.player, frame.events, { ...this.save.settings, delta });
  }

  private interact(): void {
    if (this.ui.modeActive === "dialogue") {
      this.ui.advanceDialogue();
      if (!this.ui.modeActive) this.resume();
      return;
    }
    if (this.ui.modeActive) return;
    const nearest = this.navigation.nearest(this.room, this.save, this.player, this.specialRun);
    if (!nearest) return;
    if (this.tutorial.complete("interact")) this.finishTutorial();
    const { door } = nearest;
    if (door) {
      const locked = door.locked?.(this.save);
      if (locked) this.say(nearest.label, [locked]);
      else if (this.specialRun) this.exitSpecialRun();
      else {
        if (!this.save.doors.includes(nearest.id)) this.save.doors.push(nearest.id);
        this.enter(door.room, door.entry);
      }
      return;
    }
    marketStory[nearest.id]?.({
      save: this.save,
      say: (speaker, pages, options) => this.say(speaker, pages, options),
      changed: () => this.changed(),
      restock: () => this.refill(),
      snack: () => this.refill(),
      refreshEncounter: () => this.refreshEncounter(),
      enterWell: () => {
        if (!this.save.doors.includes("well-stairs")) this.save.doors.push("well-stairs");
        this.enter("landing", "well");
        this.refill();
      },
      practice: () => {
        this.specialRun = "bram";
        this.enter("picnic-drill", "common", false);
        this.refill(false);
        this.notice("Practice • Unload all three plates.");
      },
      fauneDuel: () => {
        this.specialRun = "faune";
        this.enter("lamp-vault", "square", false);
        this.refill(false);
        this.notice("Night-Shift Trial • Use the vault pillars for cover.");
      }
    });
  }

  private enter(id: MarketRoomId, entry: string, persist = true): void {
    this.room = marketRooms[id];
    this.entry = entry;
    this.player = { ...entryPoint(this.room, entry) };
    this.lastSwing = -Infinity;
    this.inputState.clear();
    this.worldView.load(this.room, this.save, this.specialRun);
    this.obstacles = roomObstacles(this.room, this.save);
    this.worldView.moveActor(
      this.worldView.player,
      "player",
      this.player,
      "idle",
      "down",
      this.save.settings.reducedMotion
    );
    this.refreshEncounter();
    this.fit();
    if (persist) {
      if (!this.save.visited.includes(id)) this.save.visited.push(id);
      this.save.safe = { room: id, entry };
      this.persist();
    }
  }

  private changed(): void {
    this.worldView.refresh(this.room, this.save, this.specialRun);
    this.obstacles = roomObstacles(this.room, this.save);
    const festival = flag(this.save, "festival-stall") && !this.shownFestivalStall;
    if (festival || this.chapterBeforeChange !== this.save.chapter) {
      this.worldView.reactToStory(this.room, this.chapterBeforeChange, this.save, this.lastTime);
      if (festival) this.shownFestivalStall = true;
      if (this.save.chapter === "inspect") this.audio.cue("vanish", this.save.settings);
    }
    this.chapterBeforeChange = this.save.chapter;
    this.persist();
  }

  private refreshEncounter(): void {
    const encounter =
      this.specialRun === "bram"
        ? { ...dispatchEncounter, practice: true }
        : this.specialRun === "faune"
          ? fauneDuelEncounter
          : (this.room.encounter?.(this.save) ?? null);
    this.combat.enter(encounter, this.save.settings.difficulty);
    this.combatView.reset();
  }

  private combatEvent(event: MarketCombatEvent): void {
    this.audio.cue(event.type, this.save.settings);
    if (event.type === "swing-hit" || event.type === "swing-miss") {
      this.lastSwing = this.playTime;
      if (this.tutorial.complete("swing")) this.finishTutorial();
    }
    if ((event.type === "dodge" || event.type === "dodge-pass") && this.tutorial.complete("dodge"))
      this.finishTutorial();
    if (event.type === "tea" && this.tutorial.complete("tea")) this.finishTutorial();
    if (event.type === "parcel") this.notice(`${3 - this.combat.parcelsDelivered} parcels to unload`);
    if (event.type === "barrel")
      this.notice(`${this.combat.barrels.filter((barrel) => !barrel.broken).length} marked barrels left`);
    if (event.type === "clear") {
      if (this.specialRun === "bram") {
        addMarketFlag(this.save, "bram-medal");
        this.persist();
        this.say(
          "Bram",
          ["Three plates down. That deserves a picnic ribbon."],
          [
            {
              label: "Back to the Common",
              effect: "Keep the ribbon and return to the festival.",
              run: () => this.exitSpecialRun()
            }
          ],
          () => this.exitSpecialRun()
        );
        return;
      }
      if (this.specialRun === "faune") {
        const firstWin = !flag(this.save, "faune-duel-won");
        addMarketFlag(this.save, "faune-duel-won");
        this.persist();
        this.say(
          "Faune",
          firstWin
            ? [
                "Okay, okay—uncle! Not bad at all for the daytime shift.",
                "Take my old night-shift pin. It’ll keep your dodge snappy and your stride quick."
              ]
            : ["Still got the quickest feet in Glasswick. My lizards can barely keep up!"],
          [
            {
              label: "Back to the well landing",
              effect: firstWin
                ? "Keep Faune’s Courier Pin (quicker dodge & stride) and return."
                : "Return to the well landing.",
              run: () => this.exitSpecialRun()
            }
          ],
          () => this.exitSpecialRun()
        );
        return;
      }
      const message = recordClear(this.save, this.room.id, event);
      if (message) {
        this.changed();
        this.notice(message);
      }
    }
    if (event.type === "defeat") {
      this.pauseInput();
      this.ui.defeat(this.specialRun, this.save.settings, this.specialRun ? () => this.exitSpecialRun() : undefined);
    }
  }

  private fit(): void {
    this.ui.layout();
    this.cameraView.fit(this.room, this.scale.width, this.scale.height, this.ui.controlsHeight, this.player);
  }

  private say(
    speaker: string,
    pages: readonly string[],
    options?: readonly MarketOption[],
    onDismiss?: () => void
  ): void {
    this.pauseInput();
    this.ui.dialogue({ speaker, pages, options, onDismiss }, this.save.settings.reducedMotion);
  }

  private openMap(): void {
    if (this.ui.modeActive === "map") {
      this.resume();
      return;
    }
    if (this.ui.modeActive) return;
    if (!atLeast(this.save, "inspect")) {
      this.notice("The pocket map follows the first delivery.");
      return;
    }
    if (this.tutorial.complete("map")) this.finishTutorial();
    this.pauseInput();
    this.navigation.showMap(this.save, this.room.id, this.player);
  }

  private togglePause(): void {
    if (this.ui.modeActive === "title" || this.ui.modeActive === "defeat") return;
    if (this.ui.modeActive === "settings") {
      this.ui.closeSettings();
      return;
    }
    if (this.ui.modeActive === "dialogue" && this.ui.dismissDialogue()) return;
    if (this.ui.modeActive) this.resume();
    else this.showPause(true);
  }

  private showPause(fromPlayer = false): void {
    if (fromPlayer && this.tutorial.complete("pause")) this.finishTutorial();
    this.pauseInput();
    this.ui.pause(() => this.ui.settings(this.save.settings, () => this.showPause()));
  }

  private pauseInput(): void {
    this.inputState.setEnabled(false);
    this.audio.mute();
  }

  private resume(): void {
    this.audio.unlock();
    this.audio.stopDialogue();
    this.ui.close();
    this.inputState.setEnabled(true);
  }

  private resumeFromTitle(): void {
    if (!this.regularSave) this.hasRegularProgress = true;
    this.specialRun = null;
    this.enter(this.save.safe.room, this.save.safe.entry, false);
    this.refill();
    this.resume();
  }

  private newGame(): void {
    const settings = { ...this.save.settings };
    this.save = { ...newMarketSave(), settings };
    this.resetRunState();
    this.resumeFromTitle();
  }

  private startCheckpoint(save: MarketSave): void {
    this.regularSave = this.save;
    this.save = save;
    this.resetRunState();
    this.resumeFromTitle();
  }

  private showTitle(): void {
    if (this.regularSave) {
      this.save = this.regularSave;
      this.regularSave = undefined;
      this.resetRunState();
      this.specialRun = null;
      this.enter(this.save.safe.room, this.save.safe.entry, false);
    } else if (this.specialRun) {
      this.specialRun = null;
      this.enter(this.save.safe.room, this.save.safe.entry, false);
    }
    this.ui.title(
      this.hasRegularProgress,
      this.save.settings,
      this.writable ? undefined : "Storage unavailable. Progress this session will not be saved."
    );
  }

  private resetRunState(): void {
    this.chapterBeforeChange = this.save.chapter;
    this.shownFestivalStall = flag(this.save, "festival-stall");
    this.tutorial.reset(flag(this.save, "tutorial-done"));
    this.navigation.reset();
    this.toast = undefined;
  }

  private refill(persist = true): void {
    this.combat.restock(currentSnack(this.save));
    if (persist) this.persist();
  }

  private retry(): void {
    this.enter(this.room.id, this.entry, false);
    this.refill(false);
    this.resume();
  }

  private exitSpecialRun(): void {
    const mode = this.specialRun;
    this.specialRun = null;
    if (mode === "faune") this.enter("landing", "square", false);
    else this.enter("village", "common", false);
    this.refill(false);
    this.resume();
  }

  private changeSetting(key: Exclude<keyof MarketSettings, "difficulty">, persist: boolean): void {
    this.save.settings[key] = !this.save.settings[key];
    if (persist) this.changed();
  }

  private changeDifficulty(difficulty: MarketDifficulty, persist: boolean): void {
    if (this.save.settings.difficulty === difficulty) return;
    this.save.settings.difficulty = difficulty;
    if (persist) this.persist();
  }

  private toggleTutorial(persist: boolean): void {
    const enabled = !flag(this.save, "tutorial-done");
    if (enabled) {
      addMarketFlag(this.save, "tutorial-done");
      this.tutorial.skip();
    } else {
      this.save.flags = this.save.flags.filter((item) => item !== "tutorial-done");
      this.tutorial.reset(false);
    }
    if (persist) this.persist();
  }

  private finishTutorial(): void {
    this.tutorial.skip();
    if (!flag(this.save, "tutorial-done")) {
      addMarketFlag(this.save, "tutorial-done");
      this.persist();
    }
  }

  private persist(): void {
    if (!this.writable || this.regularSave) return;
    const signal = this.lifetime?.signal;
    void storeMarketSave(this.save).catch(() => {
      if (!signal?.aborted) this.notice("This browser could not store your checkpoint.");
    });
  }

  private notice(text: string): void {
    this.toast = text;
    this.toastUntil = this.lastTime + 3300;
  }

  private onBlur = (): void => {
    this.inputState?.clear();
    if (this.ui && !this.ui.modeActive) this.showPause();
  };

  private onVisibility = (): void => {
    if (document.hidden) this.onBlur();
  };

  private releaseHost(): void {
    this.ready = false;
    this.lifetime?.abort();
    this.scale.off(Phaser.Scale.Events.RESIZE, this.fit, this);
    this.inputState?.destroy();
    this.ui?.destroy();
    this.audio.destroy();
  }

  private dispose(): void {
    this.events.off(Phaser.Scenes.Events.DESTROY, this.releaseHost, this);
    this.releaseHost();
    this.combatView?.destroy();
    this.worldView?.destroy();
  }
}
