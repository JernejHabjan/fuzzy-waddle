import Phaser from "phaser";
import { foliageAnchorRow, foliageFlex, foliageRowShift, type FoliageObject } from "./weather-foliage";

type Vegetation = {
  image: FoliageObject;
  original: Phaser.Textures.Frame;
  texture: string;
  phase: number;
  flex: number;
  anchorRow: number;
  bucket: string;
};

const bucketSize = 256;
const bendSteps = 5;

function isFoliageObject(object: Phaser.GameObjects.GameObject): object is FoliageObject {
  return object instanceof Phaser.GameObjects.Image || object instanceof Phaser.GameObjects.Sprite;
}

/** Bends authored pixels around a fixed base using shared frames and the regular image batch. */
export class WeatherVegetation {
  private readonly buckets = new Map<string, Vegetation[]>();
  private readonly targets = new Map<Phaser.GameObjects.GameObject, Vegetation>();

  add(object: Phaser.GameObjects.GameObject): void {
    if (!isFoliageObject(object) || this.targets.has(object)) return;
    const original = object.frame;
    if (!original || typeof original.name !== "string" || original.rotated) return;
    const flex = foliageFlex(object);
    if (!flex) return;
    const anchorRow = foliageAnchorRow(original.cutHeight, object.displayOriginY - original.y);
    const texture = `weather-wind/${object.texture.key}/${original.name}/${anchorRow}`;
    const bucket = this.bucket(Math.floor(object.x / bucketSize), Math.floor(object.y / bucketSize));
    const vegetation: Vegetation = {
      image: object,
      original,
      texture,
      flex,
      anchorRow,
      bucket,
      phase: object.x * 0.008 + object.y * 0.006
    };
    const targets = this.buckets.get(bucket) ?? [];
    targets.push(vegetation);
    this.buckets.set(bucket, targets);
    this.targets.set(object, vegetation);
  }

  remove(object: Phaser.GameObjects.GameObject): void {
    const vegetation = this.targets.get(object);
    if (!vegetation) return;
    this.restoreFrame(vegetation);
    const targets = this.buckets.get(vegetation.bucket)!;
    targets.splice(targets.indexOf(vegetation), 1);
    if (targets.length === 0) this.buckets.delete(vegetation.bucket);
    this.targets.delete(object);
  }

  update(view: Phaser.Geom.Rectangle, time: number, wind: (x: number, y: number) => number): void {
    for (let y = Math.floor(view.top / bucketSize); y <= Math.floor((view.bottom + 250) / bucketSize); y++) {
      for (let x = Math.floor((view.left - 100) / bucketSize); x <= Math.floor((view.right + 100) / bucketSize); x++) {
        const targets = this.buckets.get(this.bucket(x, y));
        if (!targets) continue;
        for (const vegetation of targets) {
          const { image, phase } = vegetation;
          if (!image.scene || !image.visible) continue;
          if (image instanceof Phaser.GameObjects.Sprite && image.anims?.isPlaying) continue;
          if (image.frame !== vegetation.original && image.texture.key !== vegetation.texture) {
            if (!this.rebindOriginalFrame(vegetation)) continue;
          }
          const flutter = Math.sin(time * 2.8 + phase) * 0.75 + Math.sin(time * 5 + phase * 2) * 0.25;
          const bend = Math.round(Phaser.Math.Clamp(wind(image.x, image.y) + flutter, -bendSteps, bendSteps));
          this.setBend(vegetation, bend);
        }
      }
    }
  }

  private rebindOriginalFrame(vegetation: Vegetation): boolean {
    const { image } = vegetation;
    const next = image.frame;
    if (!next || typeof next.name !== "string" || next.rotated || image.texture.key.startsWith("weather-wind/")) {
      return false;
    }
    const anchorRow = foliageAnchorRow(next.cutHeight, image.displayOriginY - next.y);
    vegetation.original = next;
    vegetation.anchorRow = anchorRow;
    vegetation.texture = `weather-wind/${image.texture.key}/${next.name}/${anchorRow}`;
    return true;
  }

  reset(): void {
    for (const vegetation of this.targets.values()) this.restoreFrame(vegetation);
  }

  private restoreFrame({ image, original, texture }: Vegetation): void {
    if (image.scene && !image.isDestroyed && image.texture.key === texture) image.setFrame(original, false, false);
  }

  private setBend({ image, original, texture, flex, anchorRow }: Vegetation, bend: number): void {
    const textures = image.scene.textures;
    if (!textures.exists(texture)) this.createFrames(textures, original, texture, anchorRow, flex);
    const frame = String(bend);
    if (image.texture.key !== texture || image.frame.name !== frame)
      image.setFrame(textures.getFrame(texture, frame), false, false);
  }

  private createFrames(
    textures: Phaser.Textures.TextureManager,
    frame: Phaser.Textures.Frame,
    key: string,
    anchorRow: number,
    flex: number
  ): void {
    const padding = Math.ceil(bendSteps * flex);
    const width = frame.cutWidth + padding * 2;
    const height = frame.cutHeight;
    const atlas = textures.createCanvas(key, (width + 1) * (bendSteps * 2 + 1), height)!;
    const source = frame.texture.getSourceImage(frame.name) as CanvasImageSource;
    for (let bend = -bendSteps; bend <= bendSteps; bend++) {
      const offset = (bend + bendSteps) * (width + 1);
      const variant = atlas.add(String(bend), 0, offset, 0, width, height)!;
      // Include a neutral frame so every sway pose has identical quad bounds. Keep the original Y trim.
      variant.setTrim(frame.realWidth, frame.realHeight, frame.x - padding, frame.y, width, height);
      variant.customPivot = frame.customPivot;
      variant.pivotX = frame.pivotX;
      variant.pivotY = frame.pivotY;
      const bentRows = bend === 0 ? 0 : anchorRow;
      for (let row = 0; row < bentRows; row++) {
        atlas.context.drawImage(
          source,
          frame.cutX,
          frame.cutY + row,
          frame.cutWidth,
          1,
          offset + padding + foliageRowShift(row, anchorRow, bend, flex),
          row,
          frame.cutWidth,
          1
        );
      }
      if (bentRows < height) {
        atlas.context.drawImage(
          source,
          frame.cutX,
          frame.cutY + bentRows,
          frame.cutWidth,
          height - bentRows,
          offset + padding,
          bentRows,
          frame.cutWidth,
          height - bentRows
        );
      }
    }
    atlas.refresh();
  }

  private bucket(x: number, y: number): string {
    return `${x}/${y}`;
  }
}
