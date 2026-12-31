import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { MusicTrack } from "../../../music-track";
import { MusicPlaybackService } from "./music-playback.service";
import { createMusicPlaybackServiceStub } from "./music-playback.service.stub";
import { MusicPlayerComponent } from "./music-player.component";

describe("MusicPlayerComponent", () => {
  it("shows the draggable player when active and wires its controls", async () => {
    const track = signal<MusicTrack | null>(null);
    const playback = {
      ...createMusicPlaybackServiceStub(),
      track: track.asReadonly(),
      togglePlayback: jest.fn(),
      playNext: jest.fn(),
      close: jest.fn(() => track.set(null))
    };
    playback.audio.controls = true;
    TestBed.configureTestingModule({
      imports: [MusicPlayerComponent],
      providers: [{ provide: MusicPlaybackService, useValue: playback }]
    });

    const fixture = TestBed.createComponent(MusicPlayerComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    const player = host.querySelector("aside");
    expect(player?.hidden).toBe(true);

    track.set({ slug: "test-soundtrack", name: "Test soundtrack", game: "Test", path: "assets/test.mp3" });
    fixture.detectChanges();

    expect(player?.hidden).toBe(false);
    expect(player?.textContent).toContain("Test soundtrack");
    expect(player?.querySelector("audio[controls]")).toBe(playback.audio);
    expect(player?.querySelector(".cdk-drag-handle")).not.toBeNull();
    host.querySelector<HTMLButtonElement>('[aria-label="Resume music"]')?.click();
    expect(playback.togglePlayback).toHaveBeenCalledTimes(1);
    host.querySelector<HTMLButtonElement>('[aria-label="Play a random next track"]')?.click();
    expect(playback.playNext).toHaveBeenCalledTimes(1);
    host.querySelector<HTMLButtonElement>('[aria-label="Stop music and close player"]')?.click();
    fixture.detectChanges();
    expect(playback.close).toHaveBeenCalledTimes(1);
    expect(player?.hidden).toBe(true);
  });
});
