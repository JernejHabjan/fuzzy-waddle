const sharedPreset = require("../../../../tools/testing/jest-node-preset.cjs");

module.exports = {
  ...sharedPreset,
  displayName: "fly-squasher-gameplay",
  coverageDirectory: "../../../../coverage/libs/games/fly-squasher/gameplay"
};
