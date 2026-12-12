import type Phaser from "phaser";

export const weatherTexture = "probable-waffle-weather";

/** Small point-filtered silhouettes share an atlas and are reused across map restarts. */
export function prepareWeatherTexture(textures: Phaser.Textures.TextureManager): void {
  if (textures.exists(weatherTexture)) return;
  const atlas = textures.createCanvas(weatherTexture, 64, 32)!;
  const ctx = atlas.context;
  atlas.add("rain", 0, 0, 0, 4, 16);
  ctx.fillStyle = "#b9d1df";
  ctx.fillRect(1, 0, 1, 13);
  ctx.fillStyle = "#e2edf0";
  ctx.fillRect(1, 10, 1, 6);

  atlas.add("flake", 0, 6, 0, 6, 6);
  ctx.fillStyle = "#f4f4ed";
  ctx.fillRect(8, 1, 2, 4);
  ctx.fillRect(7, 2, 4, 2);

  atlas.add("grit", 0, 14, 0, 8, 4);
  ctx.fillStyle = "#e2b875";
  ctx.fillRect(15, 1, 6, 2);
  ctx.fillStyle = "#bf8d58";
  ctx.fillRect(17, 3, 4, 1);

  atlas.add("ash", 0, 24, 0, 4, 4);
  ctx.fillStyle = "#c2b9ad";
  ctx.fillRect(25, 0, 2, 3);
  ctx.fillRect(24, 1, 3, 1);

  atlas.add("ember", 0, 30, 0, 4, 4);
  ctx.fillStyle = "#ef9854";
  ctx.fillRect(31, 1, 2, 2);

  atlas.add("ring", 0, 4, 8, 24, 12);
  ctx.strokeStyle = "#d1e2dd";
  ctx.beginPath();
  ctx.ellipse(16, 14, 10, 4, 0, 0, Math.PI * 2);
  ctx.stroke();

  atlas.add("splash", 0, 30, 8, 8, 6);
  ctx.fillStyle = "#c7dce1";
  ctx.fillRect(31, 9, 1, 2);
  ctx.fillRect(33, 11, 2, 2);
  ctx.fillRect(36, 9, 1, 1);

  atlas.add("haze", 0, 40, 4, 24, 24);
  const haze = ctx.createRadialGradient(52, 16, 0, 52, 16, 11);
  haze.addColorStop(0, "rgba(255,255,255,0.65)");
  haze.addColorStop(0.55, "rgba(255,255,255,0.25)");
  haze.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = haze;
  ctx.fillRect(40, 4, 24, 24);
  atlas.refresh();
}
