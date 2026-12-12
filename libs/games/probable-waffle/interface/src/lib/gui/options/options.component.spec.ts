import { ComponentFixture, TestBed } from "@angular/core/testing";

import { OptionsComponent } from "./options.component";
import { ActivatedRoute } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { OptionsService } from "./options.service";

describe("OptionsComponent", () => {
  let component: OptionsComponent;
  let fixture: ComponentFixture<OptionsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [{ provide: ActivatedRoute, useValue: {} }],
      imports: [OptionsComponent, FormsModule]
    }).compileComponents();

    fixture = TestBed.createComponent(OptionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("saves an in-game weather quality change", async () => {
    const options = TestBed.inject(OptionsService);
    const save = jest.spyOn(options, "saveChanges").mockImplementation(() => undefined);
    await fixture.whenStable();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector("#weatherQuality");
    select.value = "reduced";
    select.dispatchEvent(new Event("change"));
    expect(options.gameSettings.weatherQuality).toBe("reduced");
    expect(save).toHaveBeenCalledWith("game");
  });

  it("saves the development weather preview mode", async () => {
    const options = TestBed.inject(OptionsService);
    const save = jest.spyOn(options, "saveChanges").mockImplementation(() => undefined);
    await fixture.whenStable();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector("#weatherPreview");
    select.value = "peak-and-zones";
    select.dispatchEvent(new Event("change"));
    expect(options.gameSettings.weatherPreview).toBe("peak-and-zones");
    expect(save).toHaveBeenCalledWith("game");
  });
});
