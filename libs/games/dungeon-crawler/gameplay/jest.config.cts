const preset = require("../../../../tools/testing/jest-angular-preset.cjs");

module.exports = {
  ...preset,
  displayName: "dungeon-crawler-gameplay",
  coverageDirectory: "../../../../coverage/libs/games/dungeon-crawler/gameplay"
};
