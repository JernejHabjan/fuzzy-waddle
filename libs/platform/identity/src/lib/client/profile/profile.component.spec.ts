import { ComponentFixture, TestBed } from "@angular/core/testing";

import { ProfileComponent } from "./profile.component";
import { ProfileNavTestingComponent } from "./profile-nav/profile-nav.component.spec";
import { AuthService } from "../auth/auth.service";
import { authServiceStub } from "../auth/auth.service.stub";
import { ProfileNavComponent } from "./profile-nav/profile-nav.component";
import { CurrentUserProfileService } from "../profile-data/current-user-profile.service";
import { currentUserProfileServiceStub } from "../profile-data/current-user-profile.service.stub";
import { AvatarProviderService } from "../avatar-provider/avatar-provider.service";
import { UserInstanceService } from "./user-instance.service";
import { userInstanceServiceStub } from "./user-instance.service.stub";
import { provideRouter } from "@angular/router";
import { HttpClient } from "@angular/common/http";
import { of } from "rxjs";
import { FriendshipDirection } from "../../social/friendship";

describe("ProfileComponent", () => {
  let component: ProfileComponent;
  let fixture: ComponentFixture<ProfileComponent>;
  const auth = { ...authServiceStub, isAuthenticated: false, userId: null as string | null };
  const get = jest.fn(() =>
    of({
      relationships: [
        { direction: FriendshipDirection.Friend, user: { id: "friend", displayName: "Accepted Friend" } },
        { direction: FriendshipDirection.Outbound, user: { id: "pending", displayName: "Pending Friend" } }
      ]
    })
  );

  beforeEach(async () => {
    auth.isAuthenticated = false;
    auth.userId = null;
    get.mockClear();
    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: HttpClient, useValue: { get } },
        { provide: CurrentUserProfileService, useValue: currentUserProfileServiceStub },
        { provide: UserInstanceService, useValue: userInstanceServiceStub },
        {
          provide: AvatarProviderService,
          useValue: {
            getAvatar: () => "https://example.com/avatar.png"
          }
        }
      ]
    })
      .overrideComponent(ProfileComponent, {
        remove: {
          imports: [ProfileNavComponent]
        },
        add: {
          imports: [ProfileNavTestingComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
  });

  it("should create", () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it("should render profile content after loading", async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain("Test User");
    expect(text).not.toContain("Loading profile data...");
  });

  it("loads accepted friends only for the signed-in user's own profile", async () => {
    auth.isAuthenticated = true;
    auth.userId = "viewer";
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(get).toHaveBeenCalledWith(expect.stringMatching(/api\/social$/));
    expect(fixture.nativeElement.textContent).toContain("Accepted Friend");
    expect(fixture.nativeElement.textContent).not.toContain("Pending Friend");

    get.mockClear();
    fixture.componentRef.setInput("userId", "different-user");
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(get).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).not.toContain("Accepted Friend");
  });
});
