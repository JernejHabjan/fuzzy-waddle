import Phaser from "phaser";

type Sprite = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
type CornerColors = [number, number, number, number];

export interface FogShade {
  color: number;
  alpha: number;
}

/** Applies the ground tile's fog color to scenery without moving it in the isometric draw order. */
export class FogScenery {
  private readonly applied = new WeakMap<Sprite, { original: CornerColors; shade: FogShade }>();

  static supports(object: Phaser.GameObjects.GameObject): boolean {
    return (
      (object instanceof Phaser.GameObjects.Container ||
        object instanceof Phaser.GameObjects.Image ||
        object instanceof Phaser.GameObjects.Sprite) &&
      typeof object.getBounds === "function"
    );
  }

  apply(object: Phaser.GameObjects.GameObject, shade: FogShade | undefined): void {
    if (object instanceof Phaser.GameObjects.Container) {
      for (const child of object.list) this.apply(child, shade);
      return;
    }
    if (!(object instanceof Phaser.GameObjects.Image || object instanceof Phaser.GameObjects.Sprite)) return;

    const previous = this.applied.get(object);
    if (!shade) {
      if (!previous) return;
      object.setTint(...previous.original).setTintMode(Phaser.TintModes.MULTIPLY);
      this.applied.delete(object);
      return;
    }
    if (previous?.shade.color === shade.color && previous.shade.alpha === shade.alpha) return;
    if (!previous && object.tintMode !== Phaser.TintModes.MULTIPLY) return;

    const original = previous?.original ?? [
      object.tintTopLeft,
      object.tintTopRight,
      object.tintBottomLeft,
      object.tintBottomRight
    ];
    this.applied.set(object, { original, shade });
    if (shade.alpha === 1) {
      object.setTint(shade.color).setTintMode(Phaser.TintModes.FILL);
      return;
    }

    object
      .setTint(
        fogTint(original[0], shade),
        fogTint(original[1], shade),
        fogTint(original[2], shade),
        fogTint(original[3], shade)
      )
      .setTintMode(Phaser.TintModes.MULTIPLY);
  }
}

/** Dim the authored tint by the ground fog's color and opacity. */
function fogTint(tint: number, { color, alpha }: FogShade): number {
  const channel = (shift: number) => {
    const brightness = 1 - alpha + (((color >> shift) & 255) / 255) * alpha;
    return Math.round(((tint >> shift) & 255) * brightness);
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
