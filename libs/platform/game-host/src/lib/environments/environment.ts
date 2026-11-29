// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

import type { Environment } from "./environment-type";
// eslint-disable-next-line @nx/enforce-module-boundaries
import packageJson from "../../../../../../package.json";
export const environment: Environment = {
  production: false,
  api: "http://localhost:3333/",
  clientUrl: "http://localhost:4200",
  supabase: {
    // Supabase AWS
    url: "https://bhzetyxjimpabioxoodz.supabase.co",
    key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJoemV0eXhqaW1wYWJpb3hvb2R6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE2NzM3OTQ4NTcsImV4cCI6MTk4OTM3MDg1N30.qXNM5FGjVb9scqNxBL3EHYl1HL-RI2NZNGXceZGTMLs"
    // Local dev:
    // url: "http://127.0.0.1:54321",
    // key: "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH"
  },
  socketIoConfig: {
    url: "http://localhost:3333",
    options: {}
  },
  version: packageJson.version
};
