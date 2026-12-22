import type { Route } from "@angular/router";

export const LOGIN_PATH = "login";
export const LOGIN_URL = "/" + LOGIN_PATH;

export const loginRoute: Route = {
  path: LOGIN_PATH,
  title: "Sign In",
  loadComponent: () => import("./login.component").then((m) => m.LoginComponent)
};
