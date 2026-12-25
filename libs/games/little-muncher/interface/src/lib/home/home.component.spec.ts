import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HomeComponent } from "./home.component";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { SpectateTestComponent } from "./spectate/spectate.component.spec";
import { SpectateComponent } from "./spectate/spectate.component";
import { Component } from "@angular/core";
import { provideRouter, Router } from "@angular/router";

@Component({ selector: "little-muncher-home", template: "", standalone: true, imports: [] })
export class HomeTestingComponent {}

describe("HomeComponent", () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ServerHealthService,
          useValue: serverHealthServiceStub
        },
        {
          provide: AuthService,
          useValue: authServiceStub
        }
      ],
      imports: [HomeComponent]
    })
      .overrideComponent(HomeComponent, {
        remove: {
          imports: [SpectateComponent]
        },
        add: {
          imports: [SpectateTestComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("links guests to the shared sign-in page", () => {
    const navigate = jest.spyOn(TestBed.inject(Router), "navigateByUrl").mockResolvedValue(true);
    const signIn = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>("a[href='/login']");
    expect(signIn?.textContent?.trim()).toBe("Sign In");
    signIn?.click();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0].toString()).toBe("/login");
  });
});
