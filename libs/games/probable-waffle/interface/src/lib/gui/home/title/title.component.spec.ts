import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AtlasService } from "../../../services/atlas/atlas.service";
import { TitleComponent } from "./title.component";

describe("TitleComponent", () => {
  let component: TitleComponent;
  let fixture: ComponentFixture<TitleComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TitleComponent],
      providers: [
        {
          provide: AtlasService,
          useValue: {
            atlasImage: new Image(),
            getSpriteFrame: jest.fn().mockResolvedValue(null)
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(TitleComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("renders the condensed AOTA logo above the main heading", () => {
    const logo = fixture.nativeElement.querySelector("probable-waffle-aota-logo");
    const canvas = logo?.querySelector("canvas") as HTMLCanvasElement | null;
    const heading = fixture.nativeElement.querySelector("h1.title-main");
    expect(logo).toBeTruthy();
    expect(canvas?.width).toBe(80);
    expect(canvas?.height).toBe(32);
    expect(heading?.textContent?.trim()).toBe("Ashes of the Ancients");
  });
});
