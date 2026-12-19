import { computeMapPreviewLayout, projectStartPositionsToPreview } from "./map-preview-projection";
import { getMapMaxPlayers, ProbableWaffleLevels, ProbableWaffleMapEnum } from "./probable-waffle";

describe("map-preview-projection", () => {
  describe("computeMapPreviewLayout", () => {
    it("fits and centers a wide thumbnail inside a square container", () => {
      const layout = computeMapPreviewLayout(400, 400, 800, 400);
      expect(layout).toEqual({
        scale: 0.5,
        x: 0,
        y: 100,
        width: 800,
        height: 400,
        drawWidth: 400,
        drawHeight: 200
      });
    });

    it("returns null for non-positive dimensions", () => {
      expect(computeMapPreviewLayout(0, 200, 400, 200)).toBeNull();
      expect(computeMapPreviewLayout(400, 200, 0, 200)).toBeNull();
    });
  });

  describe("projectStartPositionsToPreview", () => {
    it("projects isometric tile coordinates including elevation offset", () => {
      const layout = computeMapPreviewLayout(400, 200, 400, 200)!;
      const points = projectStartPositionsToPreview(
        {
          widthTiles: 50,
          heightTiles: 50,
          startPositionsOnTile: [
            { x: 10, y: 20, z: 0 },
            { x: 40, y: 40, z: 2 }
          ]
        },
        layout
      );

      expect(points).toHaveLength(2);
      // Tile (10, 20, 0): imageTileWidth=8, imageTileHeight=4, worldWidthHalf=200
      // isoX = 200 + (-10 * 8)/2 + 4 = 164, isoY = (30 * 4)/2 = 60
      expect(points[0]).toEqual({ x: 164, y: 60 });
      // Tile (40, 40, 2): isoX = 200 + 0 + 4 = 204, isoY = (80 * 4)/2 - 2*4 = 152
      expect(points[1]).toEqual({ x: 204, y: 152 });
    });

    it("returns an empty list when map tile dimensions are non-positive", () => {
      const layout = computeMapPreviewLayout(400, 200, 400, 200)!;
      expect(
        projectStartPositionsToPreview(
          { widthTiles: 0, heightTiles: 50, startPositionsOnTile: [{ x: 1, y: 1, z: 0 }] },
          layout
        )
      ).toEqual([]);
    });

    it("returns an empty list for Sandbox (no authored spawns) while preserving maxPlayers fallback", () => {
      const layout = computeMapPreviewLayout(400, 200, 320, 160)!;
      const sandbox = ProbableWaffleLevels[ProbableWaffleMapEnum.Sandbox];
      expect(sandbox.mapInfo.startPositionsOnTile).toEqual([]);
      expect(projectStartPositionsToPreview(sandbox.mapInfo, layout)).toEqual([]);
      expect(getMapMaxPlayers(sandbox.mapInfo)).toBe(2);
    });
  });
});
