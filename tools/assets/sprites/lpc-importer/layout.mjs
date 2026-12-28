export const directions = ["north", "west", "south", "east"];
export const canvasSize = 192;
// All exports use the same feet origin, including 64px cells centered in the 192px canvas.
export const feetOrigin = { x: 0.5, y: 120 / canvasSize };

export const animations = {
  idle: { label: "Idle", row: 8, column: 9, frames: 2, fps: 3, loop: true },
  walk: { label: "Walk", row: 8, column: 1, frames: 8, fps: 10, loop: true },
  slash: { label: "Slash", row: 12, column: 1, frames: 5, fps: 10 },
  islash: { label: "Reverse slash", row: 12, column: 7, frames: 5, fps: 10 },
  thrust: { label: "Thrust", row: 4, column: 1, frames: 7, fps: 10 },
  shoot: { label: "Shoot", row: 16, column: 1, frames: 12, fps: 12 },
  cast: { label: "Cast", row: 0, column: 1, frames: 6, fps: 8 },
  hurt: { label: "Hurt / death", row: 20, column: 1, frames: 5, fps: 8, undirected: true }
};

const mauraiArmor = { basic: "Basic", "medium-armor": "Medium armor", "full-armor": "Full armor" };
const maurai = Object.keys(mauraiArmor).flatMap((armor) =>
  ["-empty", ""].map((suffix) => "maurai-tivara-" + armor + suffix)
);

export function sourceGroups(names) {
  const groups = new Map();
  for (const name of names) {
    const match = /^([a-z0-9][a-z0-9_-]*)_([a-z]+)\.png$/i.exec(name);
    if (!match) continue;
    const [, id, suffix] = match;
    if (suffix !== "universal" && !Object.hasOwn(animations, suffix)) continue;
    if (!groups.has(id)) groups.set(id, new Map());
    groups.get(id).set(suffix, name);
  }
  const known = (id) => maurai.indexOf(id);
  return [...groups].sort(
    ([a], [b]) =>
      (known(a) < 0 ? maurai.length : known(a)) - (known(b) < 0 ? maurai.length : known(b)) || a.localeCompare(b)
  );
}

export function lookLabel(id) {
  const appearance = lookAppearance(id);
  if (!appearance) return id.replaceAll("-", " ");
  return mauraiArmor[appearance.armor] + " · " + (appearance.equipment === "unarmed" ? "Unarmed" : "Equipped");
}

/** Describe the known pilot looks without deriving gameplay equipment from file names. */
export function lookAppearance(id) {
  if (!maurai.includes(id)) return undefined;
  return {
    armor: id.slice("maurai-tivara-".length).replace(/-empty$/, ""),
    equipment: id.endsWith("-empty") ? "unarmed" : "equipped"
  };
}

/** Decode the pflat LPC export. Individual sheets override their universal counterparts. */
export function frameRects(name, width, height, type, universal) {
  const animation = animations[type];
  const rows = animation.undirected ? ["any"] : directions;
  const size = universal ? 64 : height / rows.length;
  if (universal ? width !== 832 || height !== 1344 : ![64, 192].includes(size) || width !== size * animation.frames) {
    throw new Error(
      name + " is " + width + " × " + height + ". Expected the default pflat LPC layout for " + type + "."
    );
  }
  return rows.flatMap((direction, row) =>
    Array.from({ length: animation.frames }, (_, index) => {
      const column = universal ? animation.column : 0;
      const startRow = universal ? animation.row : 0;
      return { direction, index, size, x: (column + index) * size, y: (startRow + row) * size };
    })
  );
}
