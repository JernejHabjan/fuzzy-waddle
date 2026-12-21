import { door, flag, prop, spot } from "./market-room-design";
import { point, zone, type MarketRoom } from "./market-world-types";

const books = (y: number, ...xs: number[]) => xs.map((x) => prop("bookcase", x, y, [20, 13]));
export const statueDirections = [0, 3, 1] as const;

export const reading: MarketRoom = {
  id: "reading",
  name: "Reading room",
  subtitle: "The overdue library • B",
  kind: "stone",
  width: 21,
  height: 14,
  entries: { east: point(10.5, 11), gallery: point(16.5, 3.25), stacks: point(3.5, 7) },
  props: [...books(3.4, 4, 7, 11), prop("table", 12, 7, [22, 13]), prop("torch", 18, 3), prop("book", 12, 6.4)],
  spots: [
    door("reading-east", "East Gate", 10.5, 12.6, "village", "east"),
    door("reading-gallery", "Statue gallery", 16.5, 1.5, "gallery", "reading"),
    door("reading-stacks", "Quiet stacks", 1.5, 7, "stacks", "reading", undefined, "door"),
    { ...spot("dot", "Speak to Dot", 11, 8.6, "skeleton", "Dot"), visible: (save) => !flag(save, "dot-invited") },
    spot("library-rules", "Read the library rules", 4.7, 5.6, "sign")
  ]
};

const galleryCover = prop("statue", 7, 8, [15, 13]);
export const gallery: MarketRoom = {
  id: "gallery",
  name: "Statue gallery",
  subtitle: "Main aisle • B",
  kind: "stone",
  width: 24,
  height: 15,
  entries: { reading: point(10, 12), stacks: point(3.5, 7.5), registry: point(19, 3.2) },
  props: [galleryCover, prop("statue", 17, 5, [15, 13]), prop("torch", 3, 3), prop("torch", 21, 3)],
  spots: [
    door("gallery-reading", "Reading room", 10, 13.6, "reading", "gallery"),
    door("gallery-stacks", "Quiet stacks", 1.5, 7.5, "stacks", "gallery", undefined, "door"),
    door("gallery-registry", "Registry", 19, 1.5, "registry", "gallery", (save) =>
      flag(save, "gallery-cleared") ? undefined : "Clear the archer and any sentinels to open the registry."
    ),
    spot("gallery-reminder", "Read Dot’s sign", 4.4, 11.1, "sign")
  ],
  encounter: (save) =>
    flag(save, "gallery-cleared")
      ? null
      : {
          bounds: zone(1.35, 1.35, 21.3, 11.1),
          cover: [{ x: galleryCover.at.x - 7, y: galleryCover.at.y - 12, width: 14, height: 12 }],
          enemies: [
            { id: "gallery-archer", kind: "archer", ...point(15, 6) },
            { id: "gallery-sentinel", kind: "sentinel", ...point(9, 6), requiresDifficulty: "normal" }
          ]
        }
};

export const stacks: MarketRoom = {
  id: "stacks",
  name: "Quiet stacks",
  subtitle: "Side aisle • B",
  kind: "stone",
  width: 22,
  height: 15,
  entries: { reading: point(11, 12), gallery: point(18.5, 7.5), registry: point(5, 3.2) },
  props: [
    ...books(4.5, 9, 11, 14, 16, 18),
    ...books(8.2, 5, 8, 10, 12),
    ...books(11, 4, 6, 8, 14, 16),
    prop("torch", 3, 3),
    prop("torch", 19, 3),
    prop("table", 5, 5.8, [15, 12])
  ],
  spots: [
    door("stacks-reading", "Reading room", 11, 13.6, "reading", "stacks"),
    door("stacks-gallery", "Statue gallery", 20.5, 7.5, "gallery", "stacks", undefined, "door"),
    door(
      "stacks-registry",
      "Registry side door",
      5,
      1.5,
      "registry",
      "stacks",
      (save) => (flag(save, "bookmark") ? undefined : "Dot’s bookmark is also a spare key."),
      "door"
    ),
    { ...spot("bookmark", "Pick up Dot’s bookmark", 3.4, 5.3, "book"), visible: (save) => !flag(save, "bookmark") },
    spot("stacks-help", "Read the shelf labels", 15, 9.7, "sign")
  ]
};

export const registry: MarketRoom = {
  id: "registry",
  name: "Registry",
  subtitle: "Well wishes and addresses • B",
  kind: "stone",
  width: 24,
  height: 16,
  entries: { gallery: point(12, 12.9), stacks: point(4, 12.9) },
  props: [...books(3.3, 6, 9, 12, 15, 18), ...books(7.5, 3, 21), prop("torch", 3, 3), prop("torch", 21, 3)],
  spots: [
    door("registry-gallery", "Statue gallery", 12, 14.6, "gallery", "registry"),
    door("registry-stacks", "Quiet stacks", 4, 14.6, "stacks", "registry"),
    door("registry-common", "Mushroom Common", 20, 1.5, "village", "common", (save) =>
      flag(save, "poster") ? undefined : "Read the registry to release the exit latch."
    ),
    spot("statue-0", "Turn the north knight", 9, 7.5, "statue"),
    spot("statue-1", "Turn the west knight", 6, 10, "statue"),
    spot("statue-2", "Turn the east knight", 18, 9.6, "statue"),
    spot("registry-book", "Read the registry", 13, 4.4, "book", "Registry"),
    {
      ...spot("dot-registry", "Invite Dot upstairs", 16, 4.7, "skeleton", "Dot"),
      visible: (save) => flag(save, "poster") && !flag(save, "dot-invited")
    }
  ],
  encounter: (save) =>
    flag(save, "reading-cleared") || !save.doors.includes("registry-bat")
      ? null
      : {
          bounds: zone(1.35, 1.35, 21.3, 12.4),
          enemies: [
            { id: "registry-bat", kind: "bat", ...point(13, 9) },
            { id: "registry-spore", kind: "spore", ...point(9, 6), requiresDifficulty: "normal" },
            { id: "registry-sentinel", kind: "sentinel", ...point(17, 7), requiresDifficulty: "hard" }
          ]
        }
};
