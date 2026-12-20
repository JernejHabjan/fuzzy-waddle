import { provideZonelessChangeDetection } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ProbableWaffleCommunicatorService } from "../../communicators/probable-waffle-communicator.service";
import { ReplayControlsComponent } from "./replay-controls.component";

it("emits viewer controls, displays completion and keeps exit available", async () => {
  TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  const emitter = TestBed.inject(ProbableWaffleCommunicatorService).allScenes;
  const emit = jest.spyOn(emitter, "emit");
  const fixture = TestBed.createComponent(ReplayControlsComponent);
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
  expect(fixture.nativeElement.textContent).toContain("Replay finished");
  expect(buttons[0].disabled).toBe(true);
  buttons[4].click();
  expect(emit).toHaveBeenCalledWith({ name: "quit" });
});
