import { animations, frameRects, lookLabel, sourceGroups } from "./layout.mjs";
import { buildModel, exportCharacter, paint } from "./export.mjs";

const ui = Object.fromEntries([...document.querySelectorAll("[id]")].map((element) => [element.id, element]));
let looks = [];
let sources = new Map();
let active;
let previews = [];
let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
let busy = false;

function status(message, error = false) {
  ui.status.textContent = message;
  ui.status.dataset.error = error;
}

function allFrames() {
  return looks.flatMap((look) => [...look.clips.values()].flat());
}

function summary() {
  const count = allFrames().filter((frame) => frame.included).length;
  ui.summary.textContent = count + " frames selected across " + looks.length + " looks";
  ui.export.disabled = busy || !count;
}

function setBusy(value) {
  busy = value;
  ui.folder.disabled = value;
  ui.workspace.inert = value;
  summary();
}

function setPlayback() {
  ui.pause.textContent = paused ? "Play previews" : "Pause previews";
  ui.pause.setAttribute("aria-pressed", String(paused));
}

const bitmap = async (read) => createImageBitmap(await read());

function paintPreview(canvas, frame) {
  if (frame.size !== 64) return paint(canvas, frame);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(frame.image, frame.x, frame.y, 64, 64, 0, 0, canvas.width, canvas.height);
}

/** Decode one character folder and keep the original cropped cell coordinates for every preview. */
async function loadFiles(files) {
  if (busy) return;
  setBusy(true);
  status("Reading LPC exports…");
  const decoded = new Map();
  try {
    const groups = sourceGroups(files.keys());
    if (!groups.length) throw new Error("No recognized LPC export PNGs were found in this folder.");
    const next = [];
    for (const [id, sheets] of groups) {
      const clips = new Map();
      for (const type of Object.keys(animations)) {
        const name = sheets.get(type) ?? sheets.get("universal");
        if (!name) continue;
        if (!decoded.has(name)) decoded.set(name, await bitmap(files.get(name)));
        const image = decoded.get(name);
        const rects = frameRects(name, image.width, image.height, type, !sheets.has(type));
        clips.set(
          type,
          rects.map((rect) => ({
            ...rect,
            image,
            included: true,
            id: [id, type, rect.direction, rect.index + 1].join("/")
          }))
        );
      }
      next.push({ id, label: lookLabel(id), clips });
    }
    for (const image of new Set(allFrames().map((frame) => frame.image))) image.close();
    looks = next;
    sources = files;
    const isMaurai = looks.every((look) => look.id.startsWith("maurai-tivara-"));
    ui.name.value = isMaurai ? "Maurai" : looks[0].id;
    active = looks[0];
    ui.workspace.hidden = false;
    renderLooks();
    renderClips();
    status("Review each look, then export the frames you want to keep.");
  } catch (error) {
    for (const image of decoded.values()) image.close();
    status(error.message, true);
  } finally {
    setBusy(false);
  }
}

function renderLooks() {
  ui.looks.replaceChildren(
    ...looks.map((look) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = look.label;
      button.setAttribute("aria-pressed", String(look === active));
      button.addEventListener("click", () => {
        active = look;
        renderLooks();
        renderClips();
        ui.looks.querySelector('[aria-pressed="true"]').focus();
      });
      return button;
    })
  );
}

function frameOption(frame, onChange) {
  const option = document.createElement("label");
  const canvas = document.createElement("canvas");
  const input = document.createElement("input");
  canvas.width = canvas.height = 48;
  canvas.setAttribute("aria-hidden", "true");
  input.type = "checkbox";
  input.checked = frame.included;
  input.setAttribute("aria-label", "Include frame " + (frame.index + 1));
  input.addEventListener("change", () => {
    frame.included = input.checked;
    onChange();
  });
  paintPreview(canvas, frame);
  option.append(canvas, input, String(frame.index + 1));
  return { option, input, frame };
}

function renderClips() {
  const expanded = new Set([...ui.clips.querySelectorAll("details[open]")].map((details) => details.dataset.type));
  ui.clips.replaceChildren();
  previews = [];
  ui["look-heading"].textContent = active.label;
  for (const [type, frames] of active.clips) {
    const card = ui["clip-card"].content.cloneNode(true);
    const display = card.querySelector("canvas");
    const include = card.querySelector("input");
    const details = card.querySelector("details");
    const info = card.querySelector("summary");
    card.querySelector(".clip-title span").textContent = animations[type].label;
    details.dataset.type = type;
    details.open = expanded.has(type);
    const visible = frames.filter((frame) => frame.direction === ui.direction.value || frame.direction === "any");
    const options = visible.map((frame) => frameOption(frame, refresh));
    const preview = { display, visible, fps: animations[type].fps, last: undefined };
    card.querySelector(".frames").append(...options.map(({ option }) => option));
    include.addEventListener("change", () => {
      for (const frame of frames) frame.included = include.checked;
      refresh();
    });
    function refresh() {
      const included = frames.filter((frame) => frame.included).length;
      include.checked = included > 0;
      include.indeterminate = included > 0 && included < frames.length;
      const visibleIncluded = visible.filter((frame) => frame.included).length;
      info.textContent = visibleIncluded + " / " + visible.length + " frames in this view";
      for (const option of options) option.input.checked = option.frame.included;
      preview.selected = visible.filter((frame) => frame.included);
      preview.last = undefined;
      summary();
    }
    refresh();
    previews.push(preview);
    ui.clips.append(card);
  }
}

function tick(time) {
  if (!document.hidden) {
    for (const preview of previews) {
      const frames = preview.selected.length ? preview.selected : preview.visible;
      const step = paused ? 0 : Math.floor((time * preview.fps) / 1000);
      const frame = frames[step % frames.length];
      if (frame && frame !== preview.last) {
        paintPreview(preview.display, frame);
        preview.last = frame;
      }
    }
  }
  requestAnimationFrame(tick);
}

function setLookSelection(included) {
  for (const frames of active.clips.values()) {
    for (const frame of frames) frame.included = included;
  }
  renderClips();
}

function selection() {
  return {
    version: 1,
    name: ui.name.value,
    looks: looks.map((look) => look.id),
    excluded: allFrames()
      .filter((frame) => !frame.included)
      .map((frame) => frame.id)
  };
}

ui.open.addEventListener("click", () => ui.folder.click());
ui.load.addEventListener("click", () => ui.restore.click());
ui.folder.addEventListener("change", () => {
  const files = [...ui.folder.files];
  ui.folder.value = "";
  if (!files.length) return;
  const paths = new Set(files.map((file) => file.webkitRelativePath.split("/").slice(0, -1).join("/")));
  if (paths.size !== 1) return status("Open one character's folder, such as campaign/maurai.", true);
  void loadFiles(new Map(files.map((file) => [file.name, () => file])));
});
ui.direction.addEventListener("change", renderClips);
ui.pause.addEventListener("click", () => {
  paused = !paused;
  setPlayback();
});
ui["select-all"].addEventListener("click", () => setLookSelection(true));
ui.clear.addEventListener("click", () => setLookSelection(false));
ui.save.addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(selection(), null, 2) + "\n"], { type: "application/json" })
  );
  link.download = "lpc-selection.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
});
ui.restore.addEventListener("change", async () => {
  const [file] = ui.restore.files;
  ui.restore.value = "";
  if (!file) return;
  setBusy(true);
  try {
    const saved = JSON.parse(await file.text());
    const frames = allFrames();
    const known = new Set(frames.map((frame) => frame.id));
    if (
      saved?.version !== 1 ||
      typeof saved.name !== "string" ||
      !Array.isArray(saved.looks) ||
      saved.looks.length !== looks.length ||
      new Set(saved.looks).size !== looks.length ||
      looks.some((look) => !saved.looks.includes(look.id)) ||
      !Array.isArray(saved.excluded) ||
      saved.excluded.some((id) => !known.has(id))
    ) {
      throw new Error("This selection file does not match the loaded looks and frames.");
    }
    const excluded = new Set(saved.excluded);
    for (const frame of frames) frame.included = !excluded.has(frame.id);
    ui.name.value = saved.name;
    renderClips();
    status("Saved selection loaded.");
  } catch (error) {
    status(error.message, true);
  } finally {
    setBusy(false);
  }
});
ui.export.addEventListener("click", async () => {
  if (busy) return;
  setBusy(true);
  try {
    const model = buildModel(ui.name.value, looks);
    if (!window.showDirectoryPicker) throw new Error("Open in Chrome or Edge to export a local folder.");
    const parent = await showDirectoryPicker({ mode: "readwrite" });
    status("Packing selected frames into atlas pages…");
    const folder = await exportCharacter(parent, model, sources, selection());
    status(
      "Exported " + model.sprites.length + " frames to " + folder + ". Give that folder to Codex for integration."
    );
  } catch (error) {
    if (error.name !== "AbortError") status(error.message, true);
  } finally {
    setBusy(false);
  }
});

setPlayback();
requestAnimationFrame(tick);

async function openLaunchFolder() {
  try {
    const index = await fetch("/source");
    if (!index.ok) throw new Error("Couldn't read the launch folder.");
    const names = await index.json();
    if (names.length && !looks.length) {
      await loadFiles(
        new Map(
          names.map((name) => [
            name,
            async () => {
              const response = await fetch("/source/" + encodeURIComponent(name));
              if (!response.ok) throw new Error("Couldn't read " + name);
              return response.blob();
            }
          ])
        )
      );
    }
  } catch (error) {
    status(error.message, true);
  }
}
void openLaunchFolder();
