import { provideZonelessChangeDetection } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ProbableWaffleCommunicatorService } from "../../communicators/probable-waffle-communicator.service";
import {
  createPlayerLobbyDefinition,
  ProbableWaffleGameInstance,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ReplayControlsComponent } from "./replay-controls.component";

it("emits viewer controls, displays completion and keeps exit available", async () => {
  TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  const emitter = TestBed.inject(ProbableWaffleCommunicatorService).allScenes;
  const emit = jest.spyOn(emitter, "emit");
  const fixture = TestBed.createComponent(ReplayControlsComponent);
  fixture.componentRef.setInput("archive", makeArchive());
  await fixture.whenStable();
  const buttons = fixture.nativeElement.querySelectorAll("button") as NodeListOf<HTMLButtonElement>;

  expect(buttons[0].disabled).toBe(true);
  emitter.emit({ name: "replay.ready" });
  await fixture.whenStable();
  buttons[0].click();
  buttons[3].click();
  expect(emit).toHaveBeenCalledWith({ name: "replay.pause", data: { paused: true } });
  expect(emit).toHaveBeenCalledWith({ name: "replay.speed", data: { speed: 2 } });
  emitter.emit({ name: "replay.finished", data: {} });
  await fixture.whenStable();
  expect(fixture.nativeElement.querySelector(".replay-finish").textContent).toContain("Replay finished");
  expect(buttons[0].disabled).toBe(true);
  const timeline = fixture.nativeElement.querySelector("input") as HTMLInputElement;
  expect(timeline.disabled).toBe(false);
  emitter.emit({ name: "replay.rewind", data: { paused: false, speed: 1, targetTick: 12 } });
  await fixture.whenStable();
  expect(fixture.nativeElement.querySelector(".replay-finish")).toBeNull();
  buttons[4].click();
  expect(emit).toHaveBeenCalledWith({ name: "quit" });
});

function makeArchive(endTick = 2400) {
  const instance = new ProbableWaffleGameInstance();
  instance.gameInstanceMetadata.data.startOptions = {
    replayData: {
      version: "2",
      compatibilityVersion: "skirmish-tick-v1",
      seed: 1,
      players: [],
      commands: [],
      endTick
    }
  };
  const definition = createPlayerLobbyDefinition(2);
  instance.addPlayer(
    instance.initPlayer({
      playerDefinition: {
        player: { ...definition, playerName: "Blue", joined: true },
        playerType: ProbableWafflePlayerType.AI,
        team: 1
      }
    })
  );
  return instance.data;
}

it("previews the scrub time while playback moves and seeks on commit", async () => {
  TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  const emitter = TestBed.inject(ProbableWaffleCommunicatorService).allScenes;
  const emit = jest.spyOn(emitter, "emit");
  const fixture = TestBed.createComponent(ReplayControlsComponent);
  fixture.componentRef.setInput("archive", makeArchive());
  emitter.emit({ name: "replay.ready" });
  await fixture.whenStable();
  const timeline = fixture.nativeElement.querySelector("input") as HTMLInputElement;
  emitter.emit({ name: "replay.diverged" });
  await fixture.whenStable();
  expect(fixture.nativeElement.textContent).toContain("Playback may differ from the recording.");
  expect(timeline.disabled).toBe(false);
  timeline.value = "1230";
  timeline.dispatchEvent(new Event("input"));
  emitter.emit({ name: "replay.position", data: { tick: 20, seeking: false, paused: false } });
  await fixture.whenStable();

  expect(timeline.getAttribute("aria-valuetext")).toBe("1:01");
  expect(emit).not.toHaveBeenCalledWith(expect.objectContaining({ name: "replay.seek" }));

  timeline.dispatchEvent(new Event("change"));
  expect(emit).toHaveBeenCalledWith({ name: "replay.seek", data: { tick: 1230 } });

  const vision = fixture.nativeElement.querySelector("select") as HTMLSelectElement;
  vision.value = "2";
  vision.dispatchEvent(new Event("change"));
  expect(emit).toHaveBeenCalledWith({ name: "replay.vision", data: { playerNumber: 2 } });
  emitter.emit({ name: "replay.rewind", data: { targetTick: 5, speed: 1, paused: false, playerNumber: 2 } });
  await fixture.whenStable();
  expect(timeline.disabled).toBe(true);
  expect(vision.value).toBe("2");
});

it("keeps the target visible from a keyframe rebuild through fast-forward and clears it on completion", async () => {
  TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  const emitter = TestBed.inject(ProbableWaffleCommunicatorService).allScenes;
  const fixture = TestBed.createComponent(ReplayControlsComponent);
  fixture.componentRef.setInput("archive", makeArchive(3600));
  emitter.emit({ name: "replay.ready" });
  await fixture.whenStable();
  const status = () => fixture.nativeElement.querySelector('[role="status"]')?.textContent?.trim();
  const timeline = fixture.nativeElement.querySelector("input") as HTMLInputElement;
  timeline.value = "3000";
  timeline.dispatchEvent(new Event("change"));
  emitter.emit({ name: "replay.rewind", data: { targetTick: 3000, paused: false, speed: 1 } });
  fixture.componentRef.setInput("gameplayVisible", false);
  await fixture.whenStable();
  expect(status()).toBe("Buffering replay for 2:30…");
  expect(fixture.nativeElement.querySelector("input")).toBeNull();

  emitter.emit({ name: "replay.ready" });
  emitter.emit({ name: "replay.position", data: { tick: 2400, paused: false, seeking: true } });
  fixture.componentRef.setInput("gameplayVisible", true);
  await fixture.whenStable();
  expect(status()).toBe("Fast-forwarding to 2:30…");

  emitter.emit({ name: "replay.position", data: { tick: 3000, paused: false, seeking: false } });
  await fixture.whenStable();
  expect(status()).toBeUndefined();
  expect(fixture.nativeElement.querySelector("input").disabled).toBe(false);
});

it("clears the seek status when rebuilding fails and keeps Exit available", async () => {
  TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  const emitter = TestBed.inject(ProbableWaffleCommunicatorService).allScenes;
  const fixture = TestBed.createComponent(ReplayControlsComponent);
  fixture.componentRef.setInput("archive", makeArchive());
  fixture.componentRef.setInput("gameplayVisible", false);
  emitter.emit({ name: "replay.rewind", data: { targetTick: 100, paused: false, speed: 1 } });
  emitter.emit({ name: "replay.finished", data: { error: "Could not restore the recording." } });
  await fixture.whenStable();

  expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
  expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
    "Could not restore the recording."
  );
  expect(fixture.nativeElement.textContent).toContain("Exit replay");
});
