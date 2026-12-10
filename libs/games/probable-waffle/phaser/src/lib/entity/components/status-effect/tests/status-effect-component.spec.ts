import Phaser from "phaser";
import { StatusEffectType } from "@fuzzy-waddle/probable-waffle-protocol";
import { StatusEffectComponent } from "../status-effect-component";
import { spellDefinitions } from "../../combat/spell-definitions";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { getSimulationNow } from "../../../../world/services/simulation-time";

jest.mock("../../../../data/game-object-helper", () => ({
  isGameObjectActiveInActiveScene: () => true,
  onObjectReady: () => undefined
}));
jest.mock("../../../../world/services/scene-component-helpers", () => ({ getSceneService: () => undefined }));
jest.mock("../../../../world/services/simulation-time", () => ({ getSimulationNow: jest.fn() }));

describe("StatusEffectComponent periodic refresh", () => {
  it("continues healing when a zone refreshes the effect at its tick boundary", () => {
    const actor = { scene: {}, once: jest.fn(), emit: jest.fn() } as unknown as Phaser.GameObjects.GameObject;
    const component = new StatusEffectComponent(actor);
    const heal = jest.fn();
    const runtime = component as unknown as { healthComponent: { heal: typeof heal }; update: () => void };
    runtime.healthComponent = { heal };
    const effect = {
      type: StatusEffectType.Regenerating,
      duration: 1000,
      remainingTime: 1000,
      tickInterval: 1000,
      healPerTick: 5
    };
    const now = jest.mocked(getSimulationNow);
    now.mockReturnValue(0);
    component.applyEffect(effect);
    now.mockReturnValue(1000);
    component.applyEffect(effect);
    runtime.update();
    expect(heal).toHaveBeenCalledWith(5);
    now.mockReturnValue(2000);
    component.applyEffect(effect);
    runtime.update();
    expect(heal).toHaveBeenCalledTimes(2);
  });
});


it("FIGHT-05 keeps shipped freeze and slow effects until their exact simulation expiry", () => {
  const actor = { scene: {}, once: jest.fn(), emit: jest.fn() } as unknown as Phaser.GameObjects.GameObject;
  const now = jest.mocked(getSimulationNow);
  for (const [type, duration, modifier] of [
    [StatusEffectType.Frozen, spellDefinitions[SpellType.Snowstorm].stunDuration, undefined],
    [StatusEffectType.Slowed, spellDefinitions[SpellType.FrostNova].slowDuration,
      spellDefinitions[SpellType.FrostNova].slowAmount]
  ] as const) {
    if (!duration || duration % SimulationTickService.TICK_INTERVAL_MS !== 0) throw new Error("status_duration_missing");
    now.mockReturnValue(0);
    const component = new StatusEffectComponent(actor);
    component.applyEffect({ type, duration, remainingTime: duration, ...(modifier ? { movementSpeedModifier: modifier } : {}) });
    const update = (component as unknown as { update: () => void }).update.bind(component);
    const expiryTick = duration / SimulationTickService.TICK_INTERVAL_MS;
    for (let tick = 1; tick < expiryTick; tick++) {
      now.mockReturnValue(tick * SimulationTickService.TICK_INTERVAL_MS);
      update();
    }
    expect(component.hasEffect(type)).toBe(true);
    if (type === StatusEffectType.Frozen) expect(component.isStunned()).toBe(true);
    else expect(component.getMovementSpeedModifier()).toBe(modifier);
    now.mockReturnValue(duration);
    update();
    expect(component.hasEffect(type)).toBe(false);
    expect(component.isStunned()).toBe(false);
    expect(component.getMovementSpeedModifier()).toBe(1);
  }
});
