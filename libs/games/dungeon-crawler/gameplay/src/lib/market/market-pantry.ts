import { door, flag, prop, spot } from "./market-room-design";
import { point, zone, type MarketRoom } from "./market-world-types";

const floorBarrels = [
  prop("barrel", 5, 6, [12, 12]),
  prop("barrel", 22, 6, [12, 12]),
  prop("barrel", 6, 9.5, [12, 12])
];

export const pantry: MarketRoom = {
  id: "pantry",
  name: "Pantry stairs",
  subtitle: "The self-service pantry • A",
  kind: "stone",
  width: 22,
  height: 15,
  entries: { stairs: point(7.5, 12), cellar: point(12.5, 12), aisle: point(17, 3.2) },
  props: [prop("torch", 3, 3), prop("torch", 18, 3), prop("barrel", 3, 10, [14, 14]), prop("barrel", 19, 10, [14, 14])],
  spots: [
    spot("pantry-note", "Read the pantry note", 4, 9.9, "sign"),
    door("pantry-up", "Old Steps", 7.5, 13.6, "village", "pantry"),
    door("cellar-up", "Flour Lane cellar", 12.5, 13.6, "village", "cellar"),
    door("pantry-aisle", "Barrel aisle", 17, 1.4, "aisle", "pantry", (save) =>
      flag(save, "pantry-cleared") ? undefined : "Clear the hopping slime to open the pantry aisle."
    )
  ],
  encounter: (save) =>
    flag(save, "pantry-cleared")
      ? null
      : {
          bounds: zone(1.35, 1.35, 19.3, 10.2),
          enemies: [
            { id: "pantry-slime", kind: "slime", ...point(11, 6) },
            { id: "pantry-bat", kind: "bat", ...point(15, 5), requiresDifficulty: "hard" }
          ]
        }
};

export const aisle: MarketRoom = {
  id: "aisle",
  name: "Barrel aisle",
  subtitle: "Bakery goods • A",
  kind: "stone",
  width: 24,
  height: 15,
  entries: { pantry: point(12, 12), spices: point(3.2, 8), checkout: point(19, 3) },
  props: [prop("torch", 3, 3), prop("torch", 21, 3), ...floorBarrels],
  spots: [
    door("aisle-pantry", "Pantry stairs", 12, 13.6, "pantry", "aisle"),
    door("aisle-spices", "Spice room", 1.5, 8, "spices", "aisle", undefined, "door"),
    door("aisle-checkout", "Checkout", 19, 1.4, "checkout", "aisle", (save) =>
      flag(save, "aisle-cleared") ? undefined : "Clear the monsters guarding this aisle."
    )
  ],
  encounter: (save) =>
    flag(save, "aisle-cleared")
      ? null
      : {
          bounds: zone(1.35, 1.35, 21.3, 11.3),
          cover: floorBarrels.map(({ at }) => ({ x: at.x - 6, y: at.y - 11, width: 12, height: 12 })),
          enemies: [
            { id: "aisle-bat", kind: "bat", ...point(12.5, 5) },
            { id: "aisle-slime", kind: "slime", ...point(17, 7.5), requiresDifficulty: "normal" }
          ]
        }
};

export const spices: MarketRoom = {
  id: "spices",
  name: "Spice room",
  subtitle: "Behind the shelves • A",
  kind: "stone",
  width: 20,
  height: 13,
  entries: { aisle: point(16.7, 7.5), checkout: point(3, 4) },
  props: [
    prop("torch", 3, 3),
    prop("barrel", 11.5, 5, [13, 13]),
    prop("barrel", 12.5, 5.3, [13, 13]),
    prop("table", 4, 8, [24, 15]),
    prop("apple", 4, 7.4),
    prop("bread", 4.7, 7.4)
  ],
  spots: [
    door("spices-aisle", "Barrel aisle", 18.5, 7.5, "aisle", "spices", undefined, "door"),
    door(
      "spices-checkout",
      "Counter passage",
      1.5,
      4,
      "checkout",
      "spices",
      (save) => (flag(save, "spice-door") ? undefined : "The passage latch is in the spice cupboard."),
      "door"
    ),
    spot("spice-cupboard", "Open the spice cupboard", 15.5, 3.8, "bookcase"),
    { ...spot("spice-cache", "Open the recipe chest", 5, 9.4, "chest"), visible: (save) => !flag(save, "recipe") }
  ],
  encounter: (save) =>
    flag(save, "spice-cleared")
      ? null
      : {
          bounds: zone(1.35, 1.35, 17.3, 10.3),
          enemies: [
            { id: "spice-spore", kind: "spore", ...point(10, 7) },
            { id: "spice-slime", kind: "slime", ...point(7, 5), requiresDifficulty: "normal" }
          ]
        }
};

export const checkout: MarketRoom = {
  id: "checkout",
  name: "Checkout",
  subtitle: "Exact change only • A",
  kind: "stone",
  width: 24,
  height: 16,
  entries: { aisle: point(12, 12.3), spices: point(20.3, 4.5) },
  props: [
    prop("torch", 3, 3),
    prop("torch", 21, 3),
    prop("chest", 10, 4.7),
    prop("chest", 14, 4.7),
    prop("table", 4.5, 11.1, [24, 14])
  ],
  spots: [
    door("checkout-aisle", "Barrel aisle", 12, 14.6, "aisle", "checkout"),
    door(
      "checkout-spices",
      "Counter passage",
      22.5,
      4.5,
      "spices",
      "checkout",
      (save) => (flag(save, "spice-door") ? undefined : "The latch is on the other side."),
      "door"
    ),
    door(
      "checkout-lift",
      "Lift to Flour Lane",
      3,
      1.6,
      "village",
      "lift",
      (save) => (save.doors.includes("receipt-taken") ? undefined : "The lift needs the bakery receipt."),
      "entrance"
    ),
    {
      ...spot("sample", "Take the free sample", 4.6, 11.5, "bread"),
      visible: (save) => !flag(save, "sample") && !flag(save, "receipt") && !save.choices.till
    },
    {
      ...spot("till", "Inspect the sneezing chest", 12, 4.7, "mimic", "Till"),
      visible: (save) => !flag(save, "mimic-active") && !flag(save, "receipt") && !save.choices.till
    },
    {
      ...spot("receipt", "Pick up the bakery receipt", 12, 6.2, "receipt"),
      visible: (save) => flag(save, "receipt") && !save.doors.includes("receipt-taken")
    },
    spot("queue", "Talk to the waiting customer", 20, 10.3, "skeleton")
  ],
  encounter: (save) =>
    !flag(save, "mimic-active") || flag(save, "receipt")
      ? null
      : {
          bounds: zone(1.35, 1.35, 21.3, 13.3),
          barrels: [point(6, 6), point(18, 7.5)],
          enemies: [{ id: "till", kind: "till", ...point(12, 6) }]
        }
};
