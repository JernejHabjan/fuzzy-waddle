import { TestBed } from "@angular/core/testing";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { AtlasService } from "./atlas.service";
import { provideHttpClient } from "@angular/common/http";

describe("AtlasService", () => {
  let service: AtlasService;

  const mockAtlasData = {
    textures: [
      {
        image: "gui.png",
        frames: [
          {
            filename: "test/sprite.png",
            frame: { x: 10, y: 20, w: 30, h: 40 },
            sourceSize: { w: 32, h: 32 }
          }
        ]
      }
    ]
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AtlasService);
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("should get a sprite frame", async () => {
    service.atlasData = mockAtlasData;
    service.atlasLoaded = true;

    const frame = await service.getSpriteFrame("test/sprite.png");

    expect(frame).toEqual({ x: 10, y: 20, w: 30, h: 40 });
  });

  it("should return null for non-existent sprite frames", async () => {
    service.atlasData = mockAtlasData;
    service.atlasLoaded = true;

    const frame = await service.getSpriteFrame("non-existent.png");

    expect(frame).toBeNull();
  });

  it("delegates gui lookup via getAtlasSprite and returns null for unregistered atlas keys", async () => {
    service.atlasData = mockAtlasData;
    service.atlasLoaded = true;

    const resolved = await service.getAtlasSprite("gui", "test/sprite.png");
    expect(resolved?.frame).toEqual({ x: 10, y: 20, w: 30, h: 40 });
    expect(resolved?.image).toBe(service.atlasImage);

    await expect(service.getAtlasSprite("unknown-atlas", "foo.png")).resolves.toBeNull();
    await expect(service.getAtlasSprite("gui", "")).resolves.toBeNull();
  });
  it.each(["mobs_golems", "mobs_plants", "animals_2"])("loads an existing actor portrait from %s", async (key) => {
    const source = jest.spyOn(HTMLImageElement.prototype, "src", "set").mockImplementation(function (
      this: HTMLImageElement
    ) {
      this.dispatchEvent(new Event("load"));
    });
    try {
      const http = TestBed.inject(HttpTestingController);
      const sprite = service.getAtlasSprite(key, "test/sprite.png");
      http.expectOne(`/assets/probable-waffle/atlas/${key}.json`).flush(mockAtlasData);
      await expect(sprite).resolves.toMatchObject({ frame: { x: 10, y: 20, w: 30, h: 40 } });
      http.verify();
    } finally {
      source.mockRestore();
    }
  });
});
