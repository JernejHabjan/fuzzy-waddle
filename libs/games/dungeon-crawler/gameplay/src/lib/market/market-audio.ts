import type { MarketCombatCue } from "./market-combat";
import type { MarketSettings } from "./market-save";

const notes: Partial<Record<MarketCombatCue | "vanish", readonly number[]>> = {
  "warn-slime": [290, 440],
  "warn-bat": [640, 450],
  "warn-archer": [760, 760, 545],
  "warn-sentinel": [225, 225, 155],
  "warn-lizard": [330, 495, 370],
  "warn-faune": [880, 660, 990],
  "warn-spore": [345, 530, 390],
  "warn-till": [185, 344],
  "warn-bram": [103, 103],
  "warn-wick": [420, 487, 330],
  "swing-hit": [170, 88],
  "swing-miss": [260, 145],
  dodge: [380, 260],
  "dodge-pass": [760, 1030],
  hit: [145, 105],
  tea: [450, 600, 760],
  pulse: [400, 800, 700],
  stagger: [659, 550, 690],
  parcel: [530, 699, 1047],
  barrel: [112, 82],
  clear: [391, 524, 659],
  defeat: [290, 190, 130],
  vanish: [798, 598, 453]
};
const melodies = {
  surface: [294, 370, 440, 370, 330, 392, 494, 440, 294, 370, 440, 587, 494, 440, 370, 330],
  stone: [196, 0, 262, 220, 196, 330, 294, 262, 175, 0, 220, 262, 196, 262, 294, 220],
  festival: [330, 392, 523, 659, 587, 523, 392, 494, 440, 523, 659, 784, 659, 587, 523, 440]
};

/** Original synthesized cues share an audio context but have separate sound and music settings. */
export class MarketAudio {
  private context?: AudioContext;
  private musicGain?: GainNode;
  private fxGain?: GainNode;
  private voiceGain?: GainNode;
  private beat = 0;
  private nextBeat = 0;
  private tune: keyof typeof melodies = "surface";

  unlock(): void {
    if (typeof AudioContext !== "function") return;
    if (!this.context) {
      this.context = new AudioContext();
      this.musicGain = this.context.createGain();
      this.fxGain = this.context.createGain();
      this.musicGain.connect(this.context.destination);
      this.fxGain.connect(this.context.destination);
    }
    if (this.context.state === "suspended") void this.context.resume().catch(() => undefined);
  }

  step(delta: number, tune: keyof typeof melodies, settings: MarketSettings): void {
    if (!this.context || !this.musicGain) return;
    this.musicGain.gain.value = settings.music ? 1 : 0;
    if (!settings.music || this.context.state !== "running") return;
    if (tune !== this.tune) {
      this.tune = tune;
      this.beat = 0;
      this.nextBeat = 0;
    }
    this.nextBeat -= delta;
    if (this.nextBeat > 0) return;
    this.nextBeat = tune === "festival" ? 280 : 355;
    const notes = melodies[tune];
    const index = this.beat++ % notes.length;
    const note = notes[index] ?? 0;
    this.play(note, this.context.currentTime, 0.28, 0.034, this.musicGain, "sine");
    if (index % 4 === 0) this.play(note / 2, this.context.currentTime, 0.38, 0.018, this.musicGain, "triangle");
  }

  cue(name: MarketCombatCue | "vanish", settings: MarketSettings): void {
    if (settings.vibration && name === "hit" && typeof navigator.vibrate === "function") navigator.vibrate(38);
    if (!this.context || !this.fxGain || !settings.effects || this.context.state !== "running") return;
    const sequence = notes[name];
    if (!sequence) return;
    const start = this.context.currentTime;
    const output = this.fxGain;
    const gap = name === "warn-bram" ? 0.24 : name === "parcel" ? 0.085 : 0.055;
    const volume = name === "swing-miss" ? 0.027 : 0.065;
    const shape = name === "hit" || name === "swing-hit" || name === "barrel" ? "triangle" : "sine";
    sequence.forEach((note, index) => this.play(note, start + gap * index, gap * 1.8, volume, output, shape));
  }

  dialogue(speaker: string, page: string, settings: MarketSettings): void {
    this.stopDialogue();
    const ctx = this.context;
    if (!ctx || !this.fxGain || !settings.effects || ctx.state !== "running" || !page.trim()) return;

    const voice = ctx.createGain();
    voice.connect(this.fxGain);
    this.voiceGain = voice;
    const speakerSeed = Array.from(speaker).reduce((seed, character) => seed + character.charCodeAt(0), 0);
    const pitch = 230 + (speakerSeed % 10) * 32;
    const syllables = page.match(/[^\s]+/g)?.slice(0, 10) ?? [];
    syllables.forEach((word, index) => {
      const step = (word.charCodeAt(0) + word.length) % 7;
      const note = pitch * 2 ** (step / 12);
      this.play(note, ctx.currentTime + 0.06 * index, 0.043, 0.027, voice, "square");
    });
  }

  stopDialogue(): void {
    if (!this.voiceGain) return;
    this.voiceGain.disconnect();
    this.voiceGain = undefined;
  }

  mute(): void {
    if (this.musicGain) this.musicGain.gain.value = 0;
  }

  destroy(): void {
    this.stopDialogue();
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = undefined;
  }

  private play(
    frequency: number,
    at: number,
    duration: number,
    volume: number,
    output: GainNode,
    shape: OscillatorType
  ): void {
    const ctx = this.context;
    if (!ctx || !frequency) return;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = shape;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.001, at);
    envelope.gain.linearRampToValueAtTime(volume, at + 0.017);
    envelope.gain.exponentialRampToValueAtTime(0.001, at + duration);
    oscillator.connect(envelope);
    envelope.connect(output);
    oscillator.start(at);
    oscillator.stop(at + duration);
  }
}
