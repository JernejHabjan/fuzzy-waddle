import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { AuthService } from "../auth/auth.service";
import { LoginComponent } from "./login.component";

describe("LoginComponent", () => {
  it("starts Google sign-in and lets desktop users cancel while waiting for the browser", () => {
    const auth = {
      isAuthenticated: false,
      isDesktopSignInPending: signal(false),
      signInWithGoogle: jest.fn(),
      cancelSignIn: jest.fn()
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }]
    });
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const signIn = page.querySelector<HTMLButtonElement>("main button");
    expect(signIn?.textContent).toContain("Sign In with Google");

    signIn?.click();
    expect(auth.signInWithGoogle).toHaveBeenCalledTimes(1);

    auth.isDesktopSignInPending.set(true);
    fixture.detectChanges();
    const cancel = page.querySelector<HTMLButtonElement>("main button");
    expect(cancel?.textContent).toContain("Cancel Sign In");
    cancel?.click();
    expect(auth.cancelSignIn).toHaveBeenCalledTimes(1);
  });
});
