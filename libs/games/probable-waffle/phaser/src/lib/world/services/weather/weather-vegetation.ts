import Phaser from "phaser";

type Vegetation = {
  image: Phaser.GameObjects.Image;
  original: Phaser.Textures.Frame;
  texture: string;
  phase: number;
};

const bucketSize = 256;
const bendSteps = 3;

/** Bends authored pixels around a fixed base using shared frames and the regular image batch. */
export class WeatherVegetation {
  private readonly buckets = new Map<string, Vegetation[]>();
  private readonly targets: Vegetation[] = [];

  constructor(objects: readonly Phaser.GameObjects.GameObject[]) {
    for (const object of objects) {
      if (!(object instanceof Phaser.GameObjects.Image) || object.texture.key !== "outside") continue;
      const original = object.frame;
      const name = original.name;
      if (typeof name !== "string" || original.rotated) continue;
      const tree = name === "foliage/trees/resources/tree7.png";
      if (!tree && !name.startsWith("foliage/tall_grass/") && !name.startsWith("nature/grass/reeds_")) continue;
      const texture = `weather-wind/${name}`;
      const vegetation = { image: object, original, texture, phase: object.x * 0.008 + object.y * 0.006 };
      const bucket = this.bucket(Math.floor(object.x / bucketSize), Math.floor(object.y / bucketSize));
      const targets = this.buckets.get(bucket) ?? [];
      targets.push(vegetation);
      this.buckets.set(bucket, targets);
      this.targets.push(vegetation);
    }
  }

  update(view: Phaser.Geom.Rectangle, time: number, wind: (x: number, y: number) => number): void {
    for (let y = Math.floor(view.top / bucketSize); y <= Math.floor((view.bottom + 250) / bucketSize); y++) {
      for (let x = Math.floor((view.left - 100) / bucketSize); x <= Math.floor((view.right + 100) / bucketSize); x++) {
        const targets = this.buckets.get(this.bucket(x, y));
        if (!targets) continue;
        for (const vegetation of targets) {
          const { image, phase } = vegetation;
          if (
            !image.scene ||
            !image.visible ||
            (image.frame !== vegetation.original && image.texture.key !== vegetation.texture)
          )
            continue;
          const flutter = Math.sin(time * 2.8 + phase) * 0.55 + Math.sin(time * 5 + phase * 2) * 0.22;
          const bend = Math.round(Phaser.Math.Clamp(wind(image.x, image.y) + flutter, -bendSteps, bendSteps));
          this.setBend(vegetation, bend);
        }
      }
    }
  }

  reset(): void {
    for (const vegetation of this.targets) {
      if (vegetation.image.scene && vegetation.image.texture.key === vegetation.texture) this.setBend(vegetation, 0);
    }
  }

  private setBend({ image, original, texture }: Vegetation, bend: number): void {
    if (bend === 0) {
      if (image.texture.key === texture) image.setFrame(original, false, false);
      return;
    }
    const textures = image.scene.textures;
    if (!textures.exists(texture)) this.createFrames(textures, original, texture, image.originY);
    const frame = String(bend);
    if (image.texture.key !== texture || image.frame.name !== frame)
      image.setFrame(textures.getFrame(texture, frame), false, false);
  }

  private createFrames(
    textures: Phaser.Textures.TextureManager,
    frame: Phaser.Textures.Frame,
    key: string,
    originY: number
  ): void {
    const width = frame.realWidth;
    const height = frame.realHeight;
    const atlas = textures.createCanvas(key, width * bendSteps * 2, height)!;
    const source = frame.texture.getSourceImage(frame.name) as CanvasImageSource;
    const base = Math.max(1, Math.round(height * originY));
    for (let bend = -bendSteps; bend <= bendSteps; bend++) {
      if (bend === 0) continue;
      const offset = (bend + bendSteps - (bend > 0 ? 1 : 0)) * width;
      atlas.add(String(bend), 0, offset, 0, width, height);
      atlas.context.save();
      atlas.context.beginPath();
      atlas.context.rect(offset, 0, width, height);
      atlas.context.clip();
      for (let row = 0; row < frame.cutHeight; row++) {
        const y = frame.y + row;
        const weight = Math.max(0, 1 - y / base) ** 2;
        atlas.context.drawImage(
          source,
          frame.cutX,
          frame.cutY + row,
          frame.cutWidth,
          1,
          offset + frame.x + Math.round(bend * 1.8 * weight),
          y,
          frame.cutWidth,
          1
        );
      }
      atlas.context.restore();
    }
    atlas.refresh();
  }

  private bucket(x: number, y: number): string {
    return `${x}/${y}`;
  }
}
