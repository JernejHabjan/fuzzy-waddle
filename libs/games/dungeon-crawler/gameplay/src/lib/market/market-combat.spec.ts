import { MarketCombat, type MarketCombatInput, type MarketEncounter, type MarketPoint } from "./market-combat";
import type { MarketDifficulty } from "./market-difficulty";

const bounds = { x: 0, y: 0, width: 360, height: 220 };
const player = { x: 100, y: 100 };
const neutral: MarketCombatInput = {
  moveX: 0,
  moveY: 0,
  aimX: 0,
  aimY: 0,
  attack: false,
  dodge: false,
  pulse: false,
  tea: false
};

function start(encounter: Omit<MarketEncounter, "bounds">, difficulty?: MarketDifficulty): MarketCombat {
  const combat = new MarketCombat();
  combat.enter({ ...encounter, bounds }, difficulty);
  return combat;
}

function advance(
  combat: MarketCombat,
  time: number,
  position: MarketPoint = player,
  actions: Partial<MarketCombatInput> = {}
) {
  return combat.step(time, position, { ...neutral, ...actions });
}

describe("Market Below combat", () => {
  it("defaults to Normal, filters encounter variants, and applies difficulty when restocking", () => {
    const encounter: Omit<MarketEncounter, "bounds"> = {
      enemies: [
        { id: "slime", kind: "slime", x: 75, y: 100 },
        { id: "spore", kind: "spore", x: 160, y: 100, requiresDifficulty: "normal" },
        { id: "sentinel", kind: "sentinel", x: 225, y: 100, requiresDifficulty: "hard" }
      ]
    };
    const story = start(encounter, "story");
    const normal = start(encounter);
    const hard = start(encounter, "hard");
    expect(story.enemies.map(({ hp }) => hp)).toEqual([1]);
    expect(normal.enemies.map(({ hp }) => hp)).toEqual([2, 2]);
    expect(hard.enemies.map(({ hp }) => hp)).toEqual([3, 3, 4]);
    for (const combat of [story, normal, hard]) {
      combat.restock();
      advance(combat, 380);
    }
    expect([story.hearts, story.tea, normal.hearts, normal.tea, hard.hearts, hard.tea]).toEqual([5, 3, 4, 2, 4, 1]);
    const firstWarningEnds = [story, normal, hard].map((combat) => combat.enemies[0]!.phaseUntil);
    expect(firstWarningEnds[0]).toBeGreaterThan(firstWarningEnds[1]!);
    expect(firstWarningEnds[1]).toBeGreaterThan(firstWarningEnds[2]!);
  });

  it("locks a spore's ranged burst to the original target without moving the spore", () => {
    const combat = start({ enemies: [{ id: "spore", kind: "spore", x: 40, y: 100 }] });
    expect(advance(combat, 380).events.map(({ type }) => type)).toEqual(["warn-spore"]);
    expect(combat.warnings[0]?.area).toEqual({ shape: "circle", center: player, radius: 29 });
    expect(advance(combat, 800, { x: 150, y: 100 }).events).toEqual([]);
    expect(advance(combat, 100).events.map(({ type }) => type)).toEqual(["hit"]);
    expect(combat.enemies[0]).toMatchObject({ x: 40, y: 100 });
  });

  it("locks a slime's landing ring through windup and protects against overlapping damage", () => {
    const combat = start({
      enemies: [
        { id: "slime-a", kind: "slime", x: 85, y: 100 },
        { id: "slime-b", kind: "slime", x: 115, y: 100 }
      ]
    });
    expect(advance(combat, 380).events.map((event) => event.type)).toEqual(["warn-slime"]);
    expect(combat.warnings[0]?.area).toEqual({ shape: "circle", center: player, radius: 20 });
    advance(combat, 270);
    advance(combat, 379, { x: 160, y: 100 });
    expect(combat.warnings[0]?.area).toEqual({ shape: "circle", center: player, radius: 20 });
    expect(combat.hearts).toBe(4);
    expect(advance(combat, 181).events.map((event) => event.type)).toEqual(["hit"]);
    expect(advance(combat, 270).events).toEqual([]);
    expect(combat.hearts).toBe(3);
  });

  it("blocks a committed landing with a dodge and refills its cooldown", () => {
    const combat = start({ enemies: [{ id: "slime", kind: "slime", x: 75, y: 100 }] });
    advance(combat, 380);
    advance(combat, 650, player, { dodge: true });
    const pass = advance(combat, 180);
    expect(pass.events.map((event) => event.type)).toEqual(["dodge-pass"]);
    expect(combat.hearts).toBe(4);
    expect(combat.dodgeProgress).toBeCloseTo(180 / 800);
  });

  it("queues a tap in the last 120 ms of recovery and clears a room", () => {
    const combat = start({ enemies: [{ id: "slime", kind: "slime", x: 75, y: 100 }] });
    const first = advance(combat, 0, player, { aimX: -1, attack: true });
    expect(first.events.map((event) => event.type)).toEqual(["swing-hit"]);
    advance(combat, 10);
    advance(combat, 220, player, { aimX: -1, attack: true });
    const followThrough = advance(combat, 110);
    expect(followThrough.events.map((event) => event.type)).toEqual(["swing-hit", "clear"]);
    expect(combat.cleared).toBe(true);
    expect(advance(combat, 1000).events).toEqual([]);
  });

  it("uses the queued drag angle even after the player changes movement", () => {
    const combat = start({ enemies: [{ id: "slime", kind: "slime", x: 75, y: 100 }] });
    expect(advance(combat, 0, player, { aimX: 1, attack: true }).events[0]).toMatchObject({ type: "swing-miss" });
    advance(combat, 10);
    advance(combat, 220, player, { aimX: -1, attack: true });
    const result = advance(combat, 110, player, { moveX: 1 });
    expect(result.events).toContainEqual(
      expect.objectContaining({ type: "swing-hit", enemyId: "slime", direction: { x: -1, y: 0 } })
    );
  });

  it("stops a warning lane at solid cover", () => {
    const combat = start({
      enemies: [{ id: "archer", kind: "archer", x: 35, y: 100 }],
      cover: [{ x: 68, y: 79, width: 15, height: 42 }]
    });
    advance(combat, 380);
    expect(combat.warnings[0]?.area).toMatchObject({ shape: "lane", to: { x: 61, y: 100 } });
    advance(combat, 1110);
    expect(combat.hearts).toBe(4);
  });

  it("clears Till after two separate charges reach marked barrels", () => {
    const combat = start({
      enemies: [{ id: "till", kind: "till", x: 30, y: 100 }],
      barrels: [
        { x: 185, y: 100 },
        { x: 100, y: 100 }
      ]
    });
    const bait = { x: 280, y: 100 };
    advance(combat, 380, bait);
    expect(advance(combat, 1150, bait).events.map((event) => event.type)).toEqual(["barrel"]);
    expect(combat.barrels.map((barrel) => barrel.broken)).toEqual([false, true]);
    expect(combat.cleared).toBe(false);
    advance(combat, 840, bait);
    expect(advance(combat, 1150, bait).events.map((event) => event.type)).toEqual(["barrel", "clear"]);
  });

  it("lights three bays in order of contact and omits Wick in practice", () => {
    const combat = start({
      practice: true,
      enemies: [{ id: "bram", kind: "bram", x: 22, y: 100 }],
      bays: [
        { x: 80, y: 100 },
        { x: 160, y: 100 },
        { x: 240, y: 100 }
      ]
    });
    const bait = { x: 310, y: 100 };
    for (let delivery = 1; delivery <= 3; delivery++) {
      advance(combat, delivery === 1 ? 380 : 1220, bait);
      const result = advance(combat, 1640, bait);
      expect(result.events.map((event) => event.type)).toContain("parcel");
      expect(combat.parcelsDelivered).toBe(delivery);
      expect(combat.bays.map((bay) => bay.lit)).toEqual([true, delivery >= 2, delivery === 3]);
    }
    expect(combat.cleared).toBe(true);
    expect(combat.hearts).toBe(4);
  });

  it("accepts stagger deliveries and telegraphs Wick's gap after the first parcel", () => {
    const combat = start({
      enemies: [{ id: "bram", kind: "bram", x: 75, y: 100 }],
      bays: [
        { x: 220, y: 150 },
        { x: 260, y: 90 },
        { x: 210, y: 50 }
      ]
    });
    combat.step(0, player, { ...neutral, aimX: -1, attack: true, pulse: true }, { pulseUnlocked: true });
    expect(combat.staggerProgress).toBe(0.75);
    expect(advance(combat, 340, player, { aimX: -1, attack: true }).events.map((event) => event.type)).toEqual([
      "swing-hit",
      "stagger",
      "parcel"
    ]);
    expect(combat.parcelsDelivered).toBe(1);
    expect(advance(combat, 500).events.map((event) => event.type)).toEqual(["warn-wick"]);
    expect(combat.warnings[0]).toMatchObject({ style: "wick-wall", active: false, area: { gapX: player.x } });
    advance(combat, 800);
    expect(combat.hearts).toBe(4);
    advance(combat, 10, { x: 150, y: 100 });
    expect(combat.hearts).toBe(3);
  });

  it("preserves hearts and tea on room entry and refills both at an apple bread restock", () => {
    const combat = start({ enemies: [{ id: "slime", kind: "slime", x: 75, y: 100 }] });
    advance(combat, 380);
    advance(combat, 830);
    expect(combat.hearts).toBe(3);
    combat.enter(null);
    expect(combat.hearts).toBe(3);
    advance(combat, 0, player, { tea: true });
    expect(combat.tea).toBe(1);
    combat.enter(null);
    expect(combat.tea).toBe(1);
    combat.restock("apple-bread");
    expect([combat.hearts, combat.maxHearts, combat.tea]).toEqual([5, 5, 2]);
  });
});

describe("Market Below vault and Faune duel combat", () => {
  it("hops lizards deterministically between attacks and stops their lunge at cover", () => {
    const combat = start({
      enemies: [{ id: "lizard", kind: "lizard", x: 50, y: 100 }],
      cover: [{ x: 130, y: 70, width: 16, height: 60 }]
    });
    const startPos = { x: combat.enemies[0]!.x, y: combat.enemies[0]!.y };
    advance(combat, 200, { x: 220, y: 100 });
    expect(combat.enemies[0]!.moved).toBe(true);
    expect({ x: combat.enemies[0]!.x, y: combat.enemies[0]!.y }).not.toEqual(startPos);
    const closer = { x: 165, y: combat.enemies[0]!.y };
    advance(combat, 200, closer);
    expect(combat.warnings[0]?.style).toBe("lizard");
    expect(combat.warnings[0]?.area).toMatchObject({ shape: "lane" });
    const lane = combat.warnings[0]!.area;
    if (lane.shape === "lane") expect(lane.to.x).toBeLessThanOrEqual(130);
  });

  it("has Faune throw knives blocked by cover, kite close players, and fan three knives at low HP", () => {
    const combat = start({
      enemies: [{ id: "faune", kind: "faune", x: 40, y: 100 }],
      cover: [{ x: 100, y: 78, width: 16, height: 44 }]
    });
    advance(combat, 380, { x: 180, y: 100 });
    expect(combat.warnings).toHaveLength(1);
    expect(combat.warnings[0]).toMatchObject({ style: "faune", active: false });
    if (combat.warnings[0]?.area.shape === "lane") {
      expect(combat.warnings[0].area.to.x).toBeLessThanOrEqual(100);
    }
    advance(combat, 1060, { x: 180, y: 100 });
    expect(combat.hearts).toBe(4);
    expect(combat.enemies[0]).toMatchObject({ x: 40, y: 100 });

    const fanCombat = start({ enemies: [{ id: "faune", kind: "faune", x: 160, y: 110 }] });
    fanCombat.enemies[0]!.hp = 3;
    const warn = advance(fanCombat, 380, { x: 260, y: 110 });
    expect(warn.events.map(({ type }) => type)).toEqual(["warn-faune"]);
    expect(fanCombat.warnings).toHaveLength(3);
    advance(fanCombat, 640, { x: 260, y: 110 });
    expect(advance(fanCombat, 420, { x: 248, y: 142 }).events.map(({ type }) => type)).toContain("hit");
    expect(fanCombat.hearts).toBe(3);

    const kiteCombat = start({ enemies: [{ id: "faune", kind: "faune", x: 160, y: 110 }] });
    advance(kiteCombat, 200, { x: 135, y: 110 });
    expect(kiteCombat.enemies[0]!.x).toBeGreaterThan(160);
  });

  it("slides Faune around a blocking pillar instead of deadlocking", () => {
    const combat = start({
      enemies: [{ id: "faune", kind: "faune", x: 92, y: 100 }],
      cover: [{ x: 100, y: 80, width: 16, height: 40 }]
    });
    const startY = combat.enemies[0]!.y;
    for (let step = 0; step < 40; step++) {
      advance(combat, 16, { x: 160, y: 100 });
    }
    expect(Math.abs(combat.enemies[0]!.y - startY)).toBeGreaterThan(15);
  });

  it("alternates three-knife fans on Hard and clears all lanes when interrupted by pulse", () => {
    const hardCombat = start({ enemies: [{ id: "faune", kind: "faune", x: 140, y: 110 }] }, "hard");
    advance(hardCombat, 380, { x: 210, y: 110 });
    expect(hardCombat.warnings).toHaveLength(1);
    // Finish warning (486.4ms) + attack (420ms) + recover (682.5ms) with step-by-step ticks so Faune repositions
    for (let i = 0; i < 105; i++) {
      advance(hardCombat, 16, { x: 210, y: 110 });
    }
    expect(hardCombat.warnings).toHaveLength(3);
    const faune = hardCombat.enemies[0]!;
    const stunned = hardCombat.step(
      16,
      { x: faune.x + 40, y: faune.y },
      { ...neutral, pulse: true },
      { pulseUnlocked: true }
    );
    expect(stunned.events.map(({ type }) => type)).toContain("stagger");
    expect(hardCombat.warnings).toHaveLength(0);
    const stunnedPos = { x: faune.x, y: faune.y };
    advance(hardCombat, 200, { x: faune.x + 40, y: faune.y });
    expect({ x: faune.x, y: faune.y }).toEqual(stunnedPos);
    expect(faune.moved).toBe(false);
  });

  it("walks Faune to a new position after each knife throw", () => {
    const combat = start({ enemies: [{ id: "faune", kind: "faune", x: 180, y: 110 }] });
    const target = { x: 80, y: 110 };
    advance(combat, 380, target);
    expect(combat.enemies[0]!.phase).toBe("warning");
    advance(combat, 640, target);
    advance(combat, 420, target);
    expect(combat.enemies[0]!.phase).toBe("recover");
    const afterThrow = { x: combat.enemies[0]!.x, y: combat.enemies[0]!.y };
    for (let i = 0; i < 40; i++) {
      advance(combat, 16, target);
    }
    expect(combat.enemies[0]!.moved).toBe(true);
    expect(Math.hypot(combat.enemies[0]!.x - afterThrow.x, combat.enemies[0]!.y - afterThrow.y)).toBeGreaterThan(25);
  });

  it("shortens dodge cooldown with Faune’s courier pin alone and stacked with the dodge charm", () => {
    const combat = start({ enemies: [{ id: "slime", kind: "slime", x: 75, y: 100 }] });
    combat.step(0, player, { ...neutral, dodge: true }, { courierPin: true });
    advance(combat, 340);
    expect(combat.dodgeProgress).toBeCloseTo(340 / 680);

    const stacked = start({ enemies: [{ id: "slime", kind: "slime", x: 75, y: 100 }] });
    stacked.step(0, player, { ...neutral, dodge: true }, { charm: "dodge", courierPin: true });
    advance(stacked, 225);
    expect(stacked.dodgeProgress).toBeCloseTo(225 / 450);
  });
});
