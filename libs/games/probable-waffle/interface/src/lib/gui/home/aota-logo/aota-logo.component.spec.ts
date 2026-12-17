import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AtlasService } from "../../../services/atlas/atlas.service";
import type { AtlasFrameRect } from "../../../services/atlas/atlas.service.interface";
import { AotaLogoComponent } from "./aota-logo.component";

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve();
  }
}

function createCanvasContextMock() {
  return {
    clearRect: jest.fn(),
    drawImage: jest.fn(),
    fillRect: jest.fn(),
    imageSmoothingEnabled: true,
    globalCompositeOperation: "source-over",
    fillStyle: ""
  };
}

describe("AotaLogoComponent", () => {
  let fixture: ComponentFixture<AotaLogoComponent>;
  let atlasServiceStub: {
    atlasImage: HTMLImageElement;
    getSpriteFrame: jest.Mock<Promise<AtlasFrameRect | null>, [string]>;
  };
  let ctxMock: ReturnType<typeof createCanvasContextMock>;

  beforeEach(async () => {
    jest.useFakeTimers();
    ctxMock = createCanvasContextMock();
    jest
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(ctxMock as unknown as CanvasRenderingContext2D);

    atlasServiceStub = {
      atlasImage: new Image(),
      getSpriteFrame: jest.fn(async (name: string) => {
        if (name.startsWith("logo/normal/")) {
          return { x: 1, y: 1, w: 128, h: 32 };
        }
        if (name.startsWith("logo/condensed/")) {
          return { x: 445, y: 1, w: 80, h: 32 };
        }
        return null;
      })
    };

    await TestBed.configureTestingModule({
      imports: [AotaLogoComponent],
      providers: [{ provide: AtlasService, useValue: atlasServiceStub }]
    }).compileComponents();

    fixture = TestBed.createComponent(AotaLogoComponent);
  });

  afterEach(() => {
    fixture.destroy();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("renders normal variant dimensions and steps through all 8 reveal frames once", async () => {
    fixture.detectChanges();
    await flushMicrotasks();

    const canvas = fixture.nativeElement.querySelector("canvas") as HTMLCanvasElement;
    expect(canvas.width).toBe(128);
    expect(canvas.height).toBe(32);
    expect(ctxMock.drawImage).toHaveBeenCalledTimes(1);
    expect(ctxMock.fillRect).toHaveBeenCalledWith(0, 0, 128, 32);

    jest.advanceTimersByTime(1000);
    expect(ctxMock.drawImage).toHaveBeenCalledTimes(8);
  });

  it("uses condensed variant dimensions (80x32) and 7 frames", async () => {
    fixture.componentRef.setInput("variant", "condensed");
    fixture.detectChanges();
    await flushMicrotasks();

    const canvas = fixture.nativeElement.querySelector("canvas") as HTMLCanvasElement;
    expect(canvas.width).toBe(80);
    expect(canvas.height).toBe(32);

    jest.advanceTimersByTime(1000);
    expect(ctxMock.drawImage).toHaveBeenCalledTimes(7);
  });

  it("jumps directly to the final frame when prefers-reduced-motion is enabled", async () => {
    const matchMediaMock = jest.fn().mockReturnValue({ matches: true });
    Object.defineProperty(window, "matchMedia", { value: matchMediaMock, configurable: true });

    fixture.detectChanges();
    await flushMicrotasks();

    expect(ctxMock.drawImage).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1000);
    expect(ctxMock.drawImage).toHaveBeenCalledTimes(1);
  });

  it("hides the canvas when logo frames are missing from the atlas", async () => {
    atlasServiceStub.getSpriteFrame.mockResolvedValue(null);

    fixture.detectChanges();
    await flushMicrotasks();
    fixture.detectChanges();

    const canvas = fixture.nativeElement.querySelector("canvas") as HTMLCanvasElement;
    expect(canvas.hidden).toBe(true);
  });
});
