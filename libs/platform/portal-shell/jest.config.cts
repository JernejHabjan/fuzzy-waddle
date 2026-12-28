const sharedPreset = require("../../../tools/testing/jest-angular-preset.cjs");

module.exports = {
  ...sharedPreset,
  displayName: "platform-portal-shell",
  coverageDirectory: "../../../coverage/libs/platform/portal-shell"
};
