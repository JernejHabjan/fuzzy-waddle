import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import Phaser from "phaser";

const CLOUD_OFFSET_Y = -24;
const FLY_COUNT = 20;

function createFlySpecs() {
  const palette = [0x1c1f14, 0x2a311c, 0x3b4528, 0x151710];
  return Array.from({ length: FLY_COUNT }, (_, i) => ({
    phase: (i * 2.399963229728653) % (Math.PI * 2),
    speedX: 2.6 + (i % 5) * 0.65,
    speedY: 3.1 + ((i * 3) % 5) * 0.55,
    radiusX: 7 + (i % 4) * 4.5,
    radiusY: 4.5 + ((i * 2) % 4) * 3.0,
    size: i % 3 === 0 ? 2 : 1.5,
    color: palette[i % palette.length]!
  }));
}

/**
 * Cosmetic buzzing fly-cloud container for the FlySwarm summoned actor.
 * Uses lightweight procedural Phaser Graphics particles with single-owner timer cleanup.
 */
export default class FlySwarm extends Phaser.GameObjects.Container {
  override name = ObjectNames.FlySwarm;

  private readonly flies = createFlySpecs();
  private readonly cloudGraphics?: Phaser.GameObjects.Graphics;
  private readonly swarmTimer?: Phaser.Time.TimerEvent;
  private elapsedSeconds = 0;

  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 0, y ?? 0);

    this.setInteractive(new Phaser.Geom.Circle(0, CLOUD_OFFSET_Y, 24), Phaser.Geom.Circle.Contains);

    if (scene.add?.graphics) {
      this.cloudGraphics = scene.add.graphics();
      this.add(this.cloudGraphics);
      this.redrawCloud();
    }

    if (scene.time?.addEvent) {
      this.swarmTimer = scene.time.addEvent({
        delay: 50,
        loop: true,
        callback: () => {
          this.elapsedSeconds += 0.05;
          this.redrawCloud();
        }
      });
    }

    this.once(Phaser.GameObjects.Events.DESTROY, this.cleanupSwarm, this);
  }

  private redrawCloud(): void {
    const g = this.cloudGraphics;
    if (!g || g.active === false) return;

    const t = this.elapsedSeconds;
    g.clear();

    // Subtle ground shadow directly under the hovering cloud
    g.fillStyle(0x11150d, 0.22);
    g.fillEllipse(0, 0, 32, 14);

    // Soft translucent swarm haze
    const pulse = 1 + Math.sin(t * 5) * 0.06;
    g.fillStyle(0x2e3a1f, 0.2);
    g.fillEllipse(0, CLOUD_OFFSET_Y, 44 * pulse, 28 * pulse);
    g.fillStyle(0x1f2714, 0.16);
    g.fillEllipse(0, CLOUD_OFFSET_Y, 28 * pulse, 18 * pulse);

    // Individual buzzing flies + faint wing glints
    for (const fly of this.flies) {
      const fx = Math.cos(t * fly.speedX + fly.phase) * fly.radiusX;
      const fy = CLOUD_OFFSET_Y + Math.sin(t * fly.speedY + fly.phase * 1.3) * fly.radiusY;
      g.fillStyle(fly.color, 0.92);
      g.fillCircle(fx, fy, fly.size);
      g.fillStyle(0xcfd8b8, 0.45);
      g.fillCircle(fx - 1.2, fy - 1.2, 0.8);
    }
  }

  private cleanupSwarm(): void {
    this.swarmTimer?.destroy();
    this.cloudGraphics?.destroy();
  }
}
