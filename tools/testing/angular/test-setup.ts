import "jest-canvas-mock";
import { setupZonelessTestEnv } from "jest-preset-angular/setup-env/zoneless";
import failOnConsole from "jest-fail-on-console";

setupZonelessTestEnv();

globalThis.structuredClone ??= <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

failOnConsole();

// Mock Phaser for game-related tests
// The Phaser mock is imported via jest moduleNameMapper from test/mocks/phaser.js
// This ensures the global.Phaser is set up correctly
require("./mocks/phaser");

// Mock DiceBear's ESM packages for the CommonJS Jest environment:
// import * as license from './utils/license.js';
// ^^^^^^
//
// SyntaxError: Cannot use import statement outside a module
jest.mock("@dicebear/core", () => {
  return {
    createAvatar: () => {
      return "";
    }
  };
});

jest.mock("@dicebear/pixel-art", () => {
  return {
    sprites: {}
  };
});

jest.mock("@dicebear/bottts", () => ({ sprites: {} }));
