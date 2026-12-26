import assert from "node:assert/strict";
import test from "node:test";
import {
  TEAM_COLOR_PALETTE,
  encodeToMagentaRamp,
  hexToRgb,
  isMagentaRampPixel,
  recolorMagentaPixel
} from "./team-color-ramp.mjs";

function luminance(rgb) {
  return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
}

test("TEAM_COLOR_PALETTE contains 8 curated RTS colors", () => {
  assert.equal(TEAM_COLOR_PALETTE.length, 8);
  assert.equal(TEAM_COLOR_PALETTE[0].id, "royal-blue");
  assert.equal(TEAM_COLOR_PALETTE[0].hex, "#2563EB");
  assert.equal(TEAM_COLOR_PALETTE[7].id, "ivory-silver");
  assert.equal(TEAM_COLOR_PALETTE[7].hex, "#E2E8F0");
});

test("encodeToMagentaRamp produces canonical detectable magenta pixels", () => {
  const samples = [
    [20, 40, 80], // dark shadow
    [37, 99, 235], // midtone blue
    [220, 38, 38], // red
    [245, 220, 190] // bright highlight
  ];

  for (const [r, g, b] of samples) {
    const [mr, mg, mb] = encodeToMagentaRamp(r, g, b);
    assert.equal(
      isMagentaRampPixel(mr, mg, mb, 255),
      true,
      `Encoded (${mr}, ${mg}, ${mb}) from (${r}, ${g}, ${b}) must match canonical ramp`
    );
  }
});

test("isMagentaRampPixel rejects alpha, dark, washed-out, and non-magenta pixels", () => {
  assert.equal(isMagentaRampPixel(255, 0, 255, 255), true);
  assert.equal(isMagentaRampPixel(32, 0, 32, 255), true);
  assert.equal(isMagentaRampPixel(255, 220, 255, 255), true);
  assert.equal(isMagentaRampPixel(255, 0, 255, 127), false);
  assert.equal(isMagentaRampPixel(31, 0, 31, 255), false);
  assert.equal(isMagentaRampPixel(255, 221, 255, 255), false);
  assert.equal(isMagentaRampPixel(120, 160, 80, 255), false);
});

test("recolorMagentaPixel preserves multi-shade luminance ordering across every palette color", () => {
  const darkEncoded = encodeToMagentaRamp(40, 40, 40);
  const midEncoded = encodeToMagentaRamp(128, 128, 128);
  const lightEncoded = encodeToMagentaRamp(220, 220, 220);

  for (const entry of TEAM_COLOR_PALETTE) {
    const targetRgb = hexToRgb(entry.hex);
    const darkOut = recolorMagentaPixel(...darkEncoded, targetRgb);
    const midOut = recolorMagentaPixel(...midEncoded, targetRgb);
    const lightOut = recolorMagentaPixel(...lightEncoded, targetRgb);

    assert.ok(
      luminance(darkOut) < luminance(midOut),
      `${entry.id}: expected dark (${darkOut}) < mid (${midOut})`
    );
    assert.ok(
      luminance(midOut) < luminance(lightOut),
      `${entry.id}: expected mid (${midOut}) < light (${lightOut})`
    );
  }
});

test("encodeToMagentaRamp + recolorMagentaPixel is deterministic and preserves ramp detection", () => {
  const shades = [
    [30, 50, 120],
    [128, 64, 64],
    [230, 200, 180]
  ];
  const blueRgb = hexToRgb(TEAM_COLOR_PALETTE[0].hex);
  for (const rgb of shades) {
    const encoded = encodeToMagentaRamp(...rgb);
    assert.equal(isMagentaRampPixel(...encoded, 255), true);
    const out1 = recolorMagentaPixel(...encoded, blueRgb);
    const out2 = recolorMagentaPixel(...encoded, blueRgb);
    assert.deepEqual(out1, out2);
  }
});
