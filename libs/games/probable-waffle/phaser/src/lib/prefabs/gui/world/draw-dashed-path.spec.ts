import { drawDashedPath } from "./draw-dashed-path";

it("follows navigation corners while continuing the dash-and-gap distance", () => {
  const graphics = { beginPath: jest.fn(), moveTo: jest.fn(), lineTo: jest.fn(), strokePath: jest.fn() };
  drawDashedPath(graphics, [
    { x: 0, y: 0 },
    { x: 7, y: 0 },
    { x: 7, y: 13 }
  ]);

  expect(graphics.moveTo.mock.calls).toEqual([
    [0, 0],
    [7, 0],
    [7, 8]
  ]);
  expect(graphics.lineTo.mock.calls).toEqual([
    [7, 0],
    [7, 3],
    [7, 13]
  ]);
  expect(graphics.strokePath).toHaveBeenCalledTimes(3);
});
