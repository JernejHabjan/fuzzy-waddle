import { door, flag, prop, spot } from "./market-room-design";
import { point, zone, type MarketRoom } from "./market-world-types";
import type { MarketEncounter } from "./market-combat";

export const landing: MarketRoom = {
  id: "landing",
  name: "Well landing",
  subtitle: "The last collection • C",
  kind: "stone",
  width: 18,
  height: 13,
  entries: { well: point(9, 10), square: point(9, 3) },
  props: [prop("torch", 3, 3), prop("torch", 15, 3), prop("barrel", 3.5, 6), prop("vase", 14.5, 6)],
  spots: [
    door("landing-well", "Back to the well", 9, 11.6, "village", "well"),
    door("landing-square", "Underground square", 9, 1.5, "under-market", "landing"),
    spot("landing-checkpoint", "Refill and save", 14, 9.5, "tea"),
    spot("landing-scout", "Talk to Faune", 6.4, 5.8, "scout", "Faune"),
    spot("landing-note", "Read the delivery address", 4.2, 8.6, "sign")
  ]
};

export const underground: MarketRoom = {
  id: "under-market",
  name: "The Market Below",
  subtitle: "Underground square • C",
  kind: "stone",
  width: 29,
  height: 17,
  entries: { landing: point(14, 13.9), guests: point(3.2, 8), dispatch: point(22, 3.15), vault: point(4, 3.3) },
  props: [
    prop("stallBakery", 6, 4.5, [24, 15]),
    prop("stallBooks", 12, 4.5, [24, 15]),
    { ...prop("stallParcels", 18, 5, [24, 15]), visible: (save) => !flag(save, "parcels") },
    prop("stallTea", 22, 10.1, [24, 15]),
    prop("torch", 3, 3),
    prop("torch", 26, 3),
    prop("table", 8, 10.1, [20, 13]),
    prop("table", 12, 10.1, [20, 13]),
    prop("parcel", 18.5, 7.3),
    prop("parcel", 19.5, 7.8)
  ],
  spots: [
    door("square-landing", "Well landing", 14, 15.6, "landing", "square"),
    door("square-guests", "Guest tables", 1.5, 8, "guest-tables", "square", undefined, "door"),
    door("square-dispatch", "Dispatch hall", 22, 1.5, "dispatch", "square"),
    door("square-vault", "Lamp vault", 4, 1.7, "lamp-vault", "square", (save) =>
      flag(save, "vault-commission") ? undefined : "Wick has the vault key."
    ),
    spot("below-skeleton", "Talk to Rook", 8, 11.1, "skeleton", "Rook"),
    spot("wick-vault", "Talk to Wick about the vault", 6.4, 7.5, "wizard", "Wick"),
    spot("below-vendor", "Talk to the tea seller", 22.8, 11.1, "goblin"),
    spot("dispatch-orders", "Read the parcel orders", 17.6, 6.4, "receipt"),
    spot("below-supplies", "Refill and save", 11.9, 11.3, "tea")
  ]
};

export const guestTables: MarketRoom = {
  id: "guest-tables",
  name: "Guest tables",
  subtitle: "Festival cellar • C",
  kind: "stone",
  width: 24,
  height: 16,
  entries: { square: point(20.3, 8), dispatch: point(18.5, 3.5) },
  props: [
    prop("torch", 3, 3),
    prop("torch", 21, 3),
    prop("picnic", 7.5, 7, [22, 14]),
    prop("picnic", 15.4, 7, [22, 14]),
    prop("table", 11.2, 10.7, [22, 14]),
    prop("tea", 11.2, 10),
    prop("flower", 7.5, 6.3),
    { ...prop("banner", 11.5, 5.3), visible: (save) => save.choices.venue === "guest-tables" },
    { ...prop("banner", 17, 7.7), visible: (save) => save.choices.venue === "guest-tables" }
  ],
  spots: [
    door("guests-square", "Underground square", 22.5, 8, "under-market", "guests", undefined, "door"),
    door("guests-well", "Return stairs to the well", 5.5, 1.5, "village", "well", undefined, "stair"),
    door(
      "guests-dispatch",
      "Dispatch service door",
      18.5,
      1.5,
      "dispatch",
      "guests",
      (save) => (flag(save, "dispatch-cleared") ? undefined : "The parcel crates are blocking the door."),
      "door"
    ),
    {
      ...spot("festival-cache", "Open the decorations chest", 5.1, 10.2, "chest"),
      visible: (save) => !flag(save, "festival-decor")
    },
    {
      ...spot("wick-down", "Talk to Wick", 13, 7.8, "wizard", "Wick"),
      visible: (save) => save.choices.venue === "guest-tables"
    },
    {
      ...spot("festival-down", "Join the festival", 11.5, 6.6, "banner", "Porter’s Picnic"),
      visible: (save) => save.choices.venue === "guest-tables"
    },
    {
      ...spot("festival-bea", "Talk to Bea", 8.8, 7.8, "bea"),
      visible: (save) => save.choices.venue === "guest-tables"
    },
    {
      ...spot("festival-clover", "Talk to Clover", 15.5, 8.3, "visitor"),
      visible: (save) => save.choices.venue === "guest-tables"
    }
  ]
};

export const dispatchEncounter: MarketEncounter = {
  bounds: zone(1.3, 1.35, 19.4, 12.5),
  enemies: [{ id: "bram", kind: "bram", ...point(11, 6.5) }],
  bays: [point(4, 5.5), point(18, 5.5), point(11, 11.8)]
};
export const dispatch: MarketRoom = {
  id: "dispatch",
  name: "Dispatch hall",
  subtitle: "Unloading bays • C",
  kind: "stone",
  width: 22,
  height: 16,
  entries: { square: point(11, 13.15), guests: point(11, 13.15) },
  props: [prop("torch", 3, 3), prop("torch", 19, 3)],
  spots: [
    door("dispatch-square", "Underground square", 11, 14.55, "under-market", "dispatch"),
    {
      ...door("dispatch-guests", "Guest tables", 18.5, 13.9, "guest-tables", "dispatch", undefined, "door"),
      visible: (save) => flag(save, "dispatch-cleared")
    },
    { ...spot("wick", "Talk to Wick", 11, 3.2, "wizard", "Wick"), visible: (save) => !save.choices.venue },
    {
      ...spot("bram-rest", "Offer Bram tea", 11, 7.6, "ogre", "Bram"),
      visible: (save) => flag(save, "dispatch-cleared")
    }
  ],
  encounter: (save) => (flag(save, "dispatch-cleared") ? null : dispatchEncounter)
};

/** An isolated patch of the Common for the optional drill. It is never a saved checkpoint. */
export const picnicDrill: MarketRoom = {
  id: "picnic-drill",
  name: "Picnic clearing",
  subtitle: "Mushroom Common • Surface",
  kind: "garden",
  width: 22,
  height: 16,
  entries: { common: point(11, 13.15) },
  paths: [zone(3, 3, 16, 10), zone(9, 12, 4, 4)],
  props: [
    prop("tree", 2, 5),
    prop("tree", 20, 6),
    prop("tree", 21, 11),
    prop("stump", 3, 11),
    prop("stump", 2, 8),
    prop("stump", 20, 9),
    prop("stump", 19, 13),
    prop("picnic", 6, 3),
    prop("picnic", 15.5, 3),
    prop("mushroom", 4, 4.5),
    prop("mushroom", 17.5, 4.5),
    prop("banner", 11, 3.2)
  ],
  spots: [door("drill-exit", "Back to the Common", 11, 14.55, "village", "common", undefined, "sign")]
};
