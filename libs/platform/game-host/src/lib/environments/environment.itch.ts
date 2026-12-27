import { type Environment } from "./environment-type";
import { environment as prodEnvironment } from "./environment.prod";

export const environment: Environment = {
  ...prodEnvironment,
  distribution: "itch-web"
};
