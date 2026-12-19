import { globSync, statSync } from "node:fs";
import { basename, dirname, extname, relative, resolve, sep } from "node:path";
import { XMLParser } from "fast-xml-parser";

const xml = new XMLParser({ preserveOrder: true, parseTagValue: false, ignoreAttributes: false });

function tag(node) {
  return Object.keys(node)[0];
}

function value(node) {
  const type = tag(node);
  if (type === "true" || type === "false") return type === "true";
  return node[type][0]?.["#text"] ?? "";
}

function settings(nodes) {
  const result = {};
  for (let index = 0; index < nodes.length; index += 2) {
    if (tag(nodes[index]) !== "key") throw new Error("Expected a TexturePacker settings key");
    result[value(nodes[index])] = nodes[index + 1];
  }
  return result;
}

function fields(node) {
  return settings(node[tag(node)]);
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function posix(path) {
  return path.split(sep).join("/");
}

/** Keep TexturePacker's group of consecutive filename keys associated with its following settings. */
function individualSettings(nodes, resolvePath) {
  const result = new Map();
  let group = [];
  for (const node of nodes) {
    if (tag(node) === "key") {
      group.push(resolvePath(value(node)));
      continue;
    }
    const sprite = fields(node);
    check(Number(value(sprite.spriteScale)) === 1, "Individual sprite scaling is unsupported");
    check(!value(sprite.scale9Enabled), "Scale9 is unsupported");
    const [x, y] = value(sprite.pivotPoint).split(",").map(Number);
    for (const path of group) result.set(path, { x, y });
    group = [];
  }
  check(group.length === 0, "Missing individual sprite settings");
  return result;
}

function collectSprites(roots, stripExtension, includeFolder) {
  const sprites = new Map();
  for (const path of roots) {
    const isDirectory = statSync(path).isDirectory();
    const files = isDirectory
      ? globSync("**/*.png", { cwd: path })
          .sort()
          .map((file) => resolve(path, file))
      : [path];
    for (const file of files) {
      check(extname(file) === ".png", `Unsupported source format: ${file}`);
      let name = isDirectory ? posix(relative(path, file)) : basename(file);
      if (isDirectory && includeFolder) name = `${basename(path)}/${name}`;
      if (stripExtension) name = name.slice(0, -4);
      check(!sprites.has(name), `Duplicate frame name: ${name}`);
      sprites.set(name, { name, file });
    }
  }
  check(sprites.size > 0, "No PNG source sprites found");
  return [...sprites.values()].sort((a, b) => (a.name < b.name ? -1 : a.name === b.name ? 0 : 1));
}

/** Read the subset of TexturePacker projects used by the workspace. Reject unsupported layout changes. */
export function readProject(root, projectPath, source, readText) {
  const document = xml.parse(source).find((node) => node.data);
  const project = fields(document.data[0]);
  const resolvePath = (path) => {
    const absolute = resolve(dirname(projectPath), path);
    const local = posix(relative(root, absolute));
    check(
      local && !local.startsWith("../") && local !== ".." && resolve(root, local) === absolute,
      `Path outside workspace: ${path}`
    );
    return absolute;
  };
  const format = value(project.dataFormat);
  const grid = format === "spritesheet-only";
  check(format === "phaser" || grid, `Unsupported output format: ${format}`);
  const sprite = fields(project.globalSpriteSettings);
  const algorithm = fields(project.algorithmSettings);
  const fixedSize = fields(project.fixedTextureSize);
  const variants = project.autoSDSettings.array;
  check(
    variants.length === 1 && Number(value(fields(variants[0]).scale)) === 1 && Number(value(sprite.scale)) === 1,
    "Scaled atlases are unsupported"
  );
  check(
    value(algorithm.algorithm) === (grid ? "Grid" : "MaxRects") && (grid || !value(project.allowRotation)),
    "Unsupported packing algorithm or rotation"
  );
  check(
    Number(value(fixedSize.width)) === -1 && Number(value(fixedSize.height)) === -1,
    "Fixed texture dimensions are unsupported"
  );
  check(
    !project.ignoreFileList.array.length && !project.replaceList.array.length,
    "Ignore and replace lists are unsupported"
  );
  check(value(sprite.trimMode) === (grid ? "None" : "Trim"), "Unsupported trim mode");

  const files = fields(fields(project.fileLists).default).files.array.map(value);
  const sprites = collectSprites(
    files.map(resolvePath),
    value(project.trimSpriteNames),
    value(project.prependSmartFolderName)
  );
  const maxSize = fields(project.maxTextureSize);
  const multiPack = value(project.multiPackMode);
  check(multiPack === "MultiPackOff" || (!grid && multiPack === "MultiPackAuto"), "Unsupported multipack mode");
  const jsonFile = grid ? undefined : resolvePath(value(fields(fields(project.dataFileNames).json).name));
  const imagePath = value(project.textureFileName);
  const imageFile = imagePath
    ? resolvePath(imagePath.replace(/-\{n\}(?=\.png$)/, ""))
    : jsonFile.replace(/\.json$/, ".png");
  const imageLocation = posix(relative(root, imageFile));
  const intermediateTileStrip =
    grid && imageLocation.includes("/src/metadata/") && imageLocation.includes("/spritesheets/");
  check(
    extname(imageFile) === ".png" && (imageLocation.includes("/src/assets/") || intermediateTileStrip),
    "Invalid output image path"
  );
  check(
    !jsonFile || (dirname(jsonFile) === dirname(imageFile) && extname(jsonFile) === ".json"),
    "Invalid output JSON path"
  );
  const [x, y] = value(sprite.defaultPivotPoint).split(",").map(Number);
  const pivots = individualSettings(project.individualSpriteSettings.map, resolvePath);

  let tileset;
  if (grid) {
    const tilePath = resolvePath(`../tilesets/${basename(imageFile, ".png")}.tsx`);
    const tileSource = readText(tilePath);
    const attributes = xml.parse(tileSource).find((node) => node.tileset)[":@"];
    const tileSize = (name) => Number(attributes[`@_${name}`]);
    tileset = {
      source: tileSource,
      width: tileSize("tilewidth"),
      height: tileSize("tileheight"),
      // The intermediate strip is only a subset of the larger terrain tileset used in maps.
      columns: intermediateTileStrip ? sprites.length : tileSize("columns"),
      count: intermediateTileStrip ? sprites.length : tileSize("tilecount")
    };
  }

  return {
    sprites,
    jsonFile,
    imageFile,
    tileset,
    maxWidth: Number(value(maxSize.width)),
    maxHeight: Number(value(maxSize.height)),
    padding: Number(value(project.shapePadding)),
    border: Number(value(project.borderPadding)),
    extrude: Number(value(sprite.extrude)),
    threshold: Number(value(sprite.trimThreshold)),
    margin: Number(value(sprite.trimMargin)),
    pot: value(algorithm.sizeConstraints) === "POT",
    square: value(algorithm.forceSquared),
    multiPack: multiPack === "MultiPackAuto",
    alias: value(project.autoAliasEnabled),
    pivots: value(sprite.writePivotPoints) ? { individual: pivots, default: { x, y } } : undefined
  };
}
