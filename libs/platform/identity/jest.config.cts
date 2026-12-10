const sharedPreset = require("../../../tools/testing/jest-angular-preset.cjs");

module.exports = {
  ...sharedPreset,
  displayName: "platform-identity",
  coverageDirectory: "../../../coverage/libs/platform/identity",
  // With NODE_OPTIONS=--experimental-vm-modules (required by NestJS 12), Jest loads ESM natively;
  // transforming node_modules .mjs files to CJS causes "ReferenceError: module is not defined".
  transformIgnorePatterns: ["node_modules/"]
};
