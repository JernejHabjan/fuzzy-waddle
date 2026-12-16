import { door, flag, prop, spot } from "./market-room-design";
import { point, zone, type MarketRoom, type MarketProp } from "./market-world-types";
import { openingSteps, type MarketChapter, type MarketSave } from "./market-save";

export const atLeast = (save: MarketSave, chapter: MarketChapter): boolean =>
  openingSteps.indexOf(save.chapter) >= openingSteps.indexOf(chapter);

/** Flower trails have a fixed footprint so wayfinding and the surface silhouette survive reloads. */
const wellFlowers = (
  [
    [38.7, 42],
    [38.5, 39],
    [40.9, 37.9],
    [38.8, 36],
    [40.7, 34.3],
    [38.6, 32.7]
  ] as const
).map(([x, y]) => prop("flower", x, y));
const flourTrail = Array.from({ length: 22 }, (_, i) => ({
  ...prop("flour", 31.7 - i * 0.8, 35 - i * 0.24 + Math.sin(i * 0.7) * 0.65),
  visible: (save: MarketSave) => atLeast(save, "inspect")
}));
const signMushrooms = (
  [
    [65, 26],
    [68, 25],
    [70, 23],
    [72, 22],
    [74, 24]
  ] as const
).map(([x, y]) => prop("mushroom", x, y));
const trees = (
  [
    [6, 9],
    [8, 16],
    [6, 22],
    [4, 33],
    [5, 39],
    [5, 48],
    [10, 52],
    [17, 56],
    [24, 55],
    [31, 57],
    [38, 55],
    [46, 57],
    [51, 53],
    [58, 55],
    [65, 56],
    [73, 52],
    [76, 43],
    [76, 38],
    [76, 34],
    [77, 29],
    [77, 19],
    [73, 15],
    [70, 10],
    [62, 6],
    [55, 6],
    [25, 7],
    [18, 8],
    [11, 5],
    [25, 19],
    [32, 18],
    [39, 19],
    [47, 19],
    [55, 18],
    [29, 27],
    [52, 27],
    [57, 34],
    [25, 40],
    [22, 33],
    [19, 38],
    [68, 42],
    [73, 32]
  ] as const
).map(([x, y]) => prop("tree", x, y, [14, 12]));
const stalls: MarketProp[] = [
  {
    ...prop("stallBakery", 32, 36, [30, 18]),
    visible: (save) => !atLeast(save, "inspect") || atLeast(save, "library")
  },
  {
    ...prop("stallBooks", 52, 36, [30, 18]),
    visible: (save) => !atLeast(save, "inspect") || atLeast(save, "dispatch")
  },
  {
    ...prop("stallParcels", 44, 44, [30, 18]),
    visible: (save) => !atLeast(save, "inspect") || atLeast(save, "festival")
  },
  prop("stallProduce", 44, 36, [30, 18]),
  prop("stallTea", 32, 44, [30, 18]),
  prop("stallFlowers", 52, 44, [30, 18])
];

export const village: MarketRoom = {
  id: "village",
  name: "Market village",
  subtitle: "Glasswick • Surface",
  kind: "outside",
  width: 80,
  height: 60,
  entries: {
    inn: point(18, 49.5),
    study: point(62, 49.5),
    pantry: point(15, 15.6),
    cellar: point(11, 29.8),
    lift: point(16, 29),
    east: point(66, 15.6),
    common: point(42, 9),
    well: point(40, 32),
    square: point(39, 41)
  },
  paths: [
    zone(12, 12, 5, 20),
    zone(10, 28, 58, 5),
    zone(64, 12, 5, 31),
    zone(12, 30, 5, 22),
    zone(14, 47, 54, 4),
    zone(30, 34, 24, 12),
    zone(29, 38, 28, 4),
    zone(38, 29, 5, 21),
    zone(13, 9, 53, 3),
    zone(13, 9, 4, 7),
    zone(64, 9, 4, 7),
    zone(35, 7, 13, 7),
    zone(62, 46, 5, 5)
  ],
  props: [
    ...trees,
    ...wellFlowers,
    ...flourTrail,
    ...stalls,
    ...signMushrooms,
    prop("house", 18, 48, [35, 20]),
    prop("house2", 62, 48, [35, 20]),
    prop("house2", 27, 47, [32, 16]),
    prop("house", 56, 49, [32, 16]),
    prop("barrel", 13, 29, [9, 9]),
    prop("barrel", 13.5, 25, [9, 9]),
    prop("barrel", 18, 27, [9, 9]),
    prop("picnic", 37, 10, [19, 12]),
    prop("picnic", 46, 8, [19, 12]),
    prop("mushroom", 34, 9),
    prop("mushroom", 45, 11),
    prop("mushroom", 48, 9),
    prop("mushroom", 40, 6),
    prop("flower", 16, 47),
    prop("flower", 20, 48),
    prop("flower", 59, 49),
    prop("flower", 64, 48),
    { ...prop("banner", 41, 12), visible: (save) => save.choices.venue === "common" },
    { ...prop("banner", 36, 11), visible: (save) => save.choices.venue === "common" }
  ],
  spots: [
    door("inn-door", "Glasswick Inn", 18, 48.8, "inn", "door", undefined, "door"),
    door("study-door", "Cartographer’s study", 62, 48.8, "study", "door", undefined, "door"),
    door(
      "old-steps",
      "Old Steps",
      14,
      14,
      "pantry",
      "stairs",
      (save) => (atLeast(save, "pantry") ? undefined : "Bea’s delivery comes first."),
      "entrance"
    ),
    {
      ...door(
        "cellar-door",
        "Flour Lane cellar",
        10,
        29,
        "pantry",
        "cellar",
        (save) => (flag(save, "flour") ? undefined : "Follow the flour and catch the hopping bag first."),
        "entrance"
      ),
      visible: (save) => atLeast(save, "chase")
    },
    door(
      "east-gate",
      "East Gate",
      66,
      14,
      "reading",
      "east",
      (save) => (atLeast(save, "library") ? undefined : "Book emblem • Requires Bea’s library pass."),
      "entrance2"
    ),
    spot("well", "Use the well", 40, 30, "well", "Wishing Well"),
    spot("bea", "Talk to Bea", 33, 37.1, "bea", "Bea"),
    { ...spot("bare-patch", "Inspect the bare patch", 31.9, 35.6), visible: (save) => save.chapter === "inspect" },
    { ...spot("flour-slime", "Catch the flour bag", 13.1, 29.7, "slime"), visible: (save) => save.chapter === "chase" },
    spot("apple-basket", "Check the apple basket", 16.7, 28, "apple"),
    spot("produce", "Talk to Fern", 45, 37.2, "visitor"),
    spot("tea", "Get a tea refill", 32, 45, "tea"),
    spot("flowers", "Talk to Clover", 52, 45, "flower"),
    spot("porch-mill", "Talk to the miller", 27, 48, "visitor2"),
    spot("porch-post", "Talk to the postkeeper", 56, 50.1, "visitor3"),
    spot("wood-west", "Read the west sign", 61, 29.3, "sign"),
    spot("wood-centre", "Read the fork sign", 68, 27, "sign"),
    spot("wood-east", "Read the east sign", 69.5, 18.5, "sign"),
    spot("nib", "Talk to Nib", 66.8, 31.5, "goblin", "Nib"),
    {
      ...spot("woods-tea", "Get Nib’s free refill", 69, 30.5, "stallTea"),
      visible: (save) => save.choices.nib === "advert"
    },
    {
      ...spot("wood-cache", "Open the mushroom cache", 74.4, 24.9, "chest"),
      visible: (save) => !flag(save, "wood-cache")
    },
    {
      ...spot("west-shortcut", "Check the Common gate", 14.7, 12, "gate"),
      visible: (save) => !flag(save, "gate-open")
    },
    {
      ...spot("common-flower", "Pick a pressed flower", 39.5, 8.3, "flower"),
      visible: (save) => flag(save, "gate-open") && !flag(save, "pressed-flower")
    },
    {
      ...spot("dot-up", "Talk to Dot", 53, 37.2, "skeleton", "Dot"),
      visible: (save) => flag(save, "dot-invited") && atLeast(save, "dispatch")
    },
    {
      ...spot("till-up", "Talk to Till", 30.4, 38.1, "mimic", "Till"),
      visible: (save) => atLeast(save, "library") && (save.choices.till === "fed" || atLeast(save, "dispatch"))
    },
    { ...spot("parcel-counter", "Send a snack", 44.8, 45.1, "parcel"), visible: (save) => atLeast(save, "festival") },
    { ...spot("bram-practice", "Talk to Bram", 43.8, 9, "ogre", "Bram"), visible: (save) => atLeast(save, "festival") },
    {
      ...spot("wick-up", "Talk to Wick", 39.4, 10.1, "wizard", "Wick"),
      visible: (save) => save.choices.venue === "common"
    },
    {
      ...spot("festival-up", "Join the festival", 40.2, 8.8, "banner", "Porter’s Picnic"),
      visible: (save) => save.choices.venue === "common"
    }
  ]
};

export const inn: MarketRoom = {
  id: "inn",
  name: "Glasswick Inn",
  subtitle: "Your room • Surface",
  kind: "indoors",
  width: 18,
  height: 12,
  entries: { bed: point(5, 8), door: point(9, 8.9) },
  props: [
    prop("bookcase", 14, 3.2, [20, 12]),
    prop("table", 12.5, 6, [22, 14]),
    prop("bread", 12.5, 5.2),
    prop("barrel", 3, 5.4, [12, 10]),
    prop("flower", 5, 4)
  ],
  spots: [
    spot("bed", "Rest at the inn", 5, 6.7, "bed"),
    spot("breakfast", "Read the breakfast note", 11.6, 6.6, "bread"),
    door("inn-exit", "Market village", 9, 10.5, "village", "inn", undefined, "door")
  ]
};

export const study: MarketRoom = {
  id: "study",
  name: "Cartographer’s study",
  subtitle: "Charms and collections • Surface",
  kind: "indoors",
  width: 18,
  height: 12,
  entries: { door: point(9, 8.9) },
  props: [prop("bookcase", 5, 3.4, [23, 12]), prop("bookcase", 9, 3.4, [23, 12]), prop("bookcase", 13, 3.4, [23, 12])],
  spots: [
    spot("charms", "Change equipment", 8.3, 5.8, "desk"),
    spot("collections", "Inspect your collection", 13.7, 6.8, "book"),
    door("study-exit", "Market village", 9, 10.5, "village", "study", undefined, "door")
  ]
};
