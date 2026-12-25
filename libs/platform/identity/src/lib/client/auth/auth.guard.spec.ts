import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { AuthService } from "./auth.service";
import { AuthGuard } from "./auth.guard";

describe("AuthGuard", () => {
  const authService = {
    isAuthenticated: false,
    ensureAuthReady: jest.fn().mockResolvedValue(null)
  };

  beforeEach(() => {
    jest.clearAllMocks();
    authService.isAuthenticated = false;
    TestBed.configureTestingModule({
      providers: [provideRouter([]), AuthGuard, { provide: AuthService, useValue: authService }]
    });
  });

  it("allows authenticated users", async () => {
    authService.isAuthenticated = true;

    await expect(TestBed.inject(AuthGuard).canActivate()).resolves.toBe(true);
  });

  it("redirects unauthenticated users", async () => {
    await expect(TestBed.inject(AuthGuard).canActivate()).resolves.toEqual(TestBed.inject(Router).parseUrl("/login"));
  });
});
