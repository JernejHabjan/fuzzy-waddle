import Phaser from "phaser";

const minimumResolution = 2;
const maximumResolution = 4;

/** Applies text-only sampling to the standard Phaser factory and Editor-created text. */
export class ReadableTextScenePlugin extends Phaser.Plugins.ScenePlugin {
  private readonly configured = new WeakSet<Phaser.GameObjects.Text>();

  override boot(): void {
    this.systems?.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.configureText, this);
    this.systems?.events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
  }

  override destroy(): void {
    this.systems?.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, this.configureText, this);
    super.destroy();
  }

  private configureText(object: Phaser.GameObjects.GameObject): void {
    if (!(object instanceof Phaser.GameObjects.Text) || this.configured.has(object)) return;
    this.configured.add(object);

    const updateText = object.updateText.bind(object);
    object.updateText = () => {
      // Phaser rasterizes at this density without changing the text's logical bounds.
      const displayDensity = object.canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1;
      object.style.resolution = Math.min(
        maximumResolution,
        Math.max(minimumResolution, Math.ceil(displayDensity), object.style.resolution)
      );

      const text = updateText();
      // Pixel-art mode uses nearest-neighbor by default. Phaser restores that default on each
      // WebGL text upload, so apply linear sampling after text or styles change.
      text.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
      return text;
    };
    object.updateText();
  }
}
