import { ComponentFixture, TestBed } from "@angular/core/testing";

import { AtlasSpriteComponent } from "./atlas-sprite.component";
import { AtlasService } from "../../services/atlas/atlas.service";
import { atlasServiceStub } from "../../services/atlas/atlas.service.stub";

describe("AtlasSpriteComponent", () => {
  let component: AtlasSpriteComponent;
  let fixture: ComponentFixture<AtlasSpriteComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AtlasSpriteComponent],
      providers: [{ provide: AtlasService, useValue: atlasServiceStub }]
    }).compileComponents();

    fixture = TestBed.createComponent(AtlasSpriteComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput("spriteName", "test-sprite");
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("renders fallback initials when an atlas sprite cannot be resolved", async () => {
    const missingAtlas = {
      ...atlasServiceStub,
      getAtlasSprite: jest.fn().mockResolvedValue(null)
    };
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [AtlasSpriteComponent],
      providers: [{ provide: AtlasService, useValue: missingAtlas }]
    }).compileComponents();

    const missingFixture = TestBed.createComponent(AtlasSpriteComponent);
    missingFixture.componentRef.setInput("atlasKey", "factions");
    missingFixture.componentRef.setInput("spriteName", "missing/frame.png");
    missingFixture.componentRef.setInput("fallbackLabel", "Anubian Mauler");
    missingFixture.detectChanges();
    await missingFixture.whenStable();
    missingFixture.detectChanges();

    expect(missingAtlas.getAtlasSprite).toHaveBeenCalledWith("factions", "missing/frame.png");
    expect(missingFixture.nativeElement.querySelector(".atlas-sprite-fallback")?.textContent?.trim()).toBe("AM");
  });

  it("recolors source pixels before scaling the Common Boat preview and respects teamColor = null", async () => {
    const mockImage = {} as HTMLImageElement;
    const mockAtlas = {
      ...atlasServiceStub,
      getAtlasSprite: jest.fn().mockResolvedValue({ image: mockImage, frame: { x: 0, y: 0, w: 2, h: 1 } })
    };
    const buffer = new Uint8ClampedArray([255, 0, 255, 255, 100, 100, 100, 255]);
    const drawImage = jest.fn();
    const putImageData = jest.fn();
    const getImageData = jest.fn(() => ({ data: buffer }));
    const getContextSpy = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: jest.fn(),
      drawImage,
      getImageData,
      putImageData
    } as unknown as CanvasRenderingContext2D);

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [AtlasSpriteComponent],
      providers: [{ provide: AtlasService, useValue: mockAtlas }]
    }).compileComponents();

    const colorFixture = TestBed.createComponent(AtlasSpriteComponent);
    colorFixture.componentRef.setInput("atlasKey", "units");
    colorFixture.componentRef.setInput("spriteName", "common/boat/common_boat-24.png");
    colorFixture.componentRef.setInput("width", 9);
    colorFixture.componentRef.setInput("height", 5);
    colorFixture.detectChanges();
    await colorFixture.whenStable();

    expect(getImageData).toHaveBeenCalledWith(0, 0, 2, 1);
    expect(putImageData).toHaveBeenCalledTimes(1);
    expect(drawImage).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), 0, 0, 9, 5);
    expect(Array.from(buffer.slice(0, 4))).toEqual([0x25, 0x63, 0xeb, 255]);

    putImageData.mockClear();
    getImageData.mockClear();
    colorFixture.componentRef.setInput("teamColor", null);
    colorFixture.detectChanges();
    await colorFixture.whenStable();

    expect(getImageData).not.toHaveBeenCalled();
    expect(putImageData).not.toHaveBeenCalled();

    getContextSpy.mockRestore();
  });
});
