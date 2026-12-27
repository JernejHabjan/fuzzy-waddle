import { TestBed } from "@angular/core/testing";
import { provideZonelessChangeDetection } from "@angular/core";
import { AppBackService } from "../../services/app-back.service";
import { PrivacyPolicyComponent } from "./privacy-policy.component";

describe("PrivacyPolicyComponent", () => {
  const appBackService = { back: jest.fn() };

  beforeEach(async () => {
    appBackService.back.mockReset();
    await TestBed.configureTestingModule({
      imports: [PrivacyPolicyComponent],
      providers: [provideZonelessChangeDetection(), { provide: AppBackService, useValue: appBackService }]
    }).compileComponents();
  });

  it("renders privacy policy sections and wires the back button", () => {
    const fixture = TestBed.createComponent(PrivacyPolicyComponent);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain("Privacy Policy");
    expect(el.textContent).toContain("Supabase");
    expect(el.textContent).toContain("Steamworks");

    el.querySelector<HTMLButtonElement>("button.back-btn")?.click();
    expect(appBackService.back).toHaveBeenCalledWith("/");
  });
});
