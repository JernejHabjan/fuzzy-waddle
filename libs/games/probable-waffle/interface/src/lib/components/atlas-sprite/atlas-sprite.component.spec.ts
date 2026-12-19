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
});
