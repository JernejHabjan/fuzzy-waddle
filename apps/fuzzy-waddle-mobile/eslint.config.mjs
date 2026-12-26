import baseConfig from "../../eslint.config.mjs";
import angular from "angular-eslint";
import nx from "@nx/eslint-plugin";

export default [
  {
    ignores: ["**/src-tauri/**"]
  },
  ...baseConfig,
  ...nx.configs["flat/angular"],
  {
    files: ["**/*.ts"],
    rules: {
      "@angular-eslint/directive-selector": [
        "error",
        {
          type: "attribute",
          prefix: "fuzzyWaddle",
          style: "camelCase"
        }
      ],
      "@angular-eslint/component-selector": "off",
      "@angular-eslint/prefer-standalone": "error"
    }
  },
  ...angular.configs.templateRecommended.map((config) => ({
    ...config,
    files: ["**/*.html"]
  })),
  {
    files: ["**/*.html"],
    rules: {
      "@angular-eslint/template/prefer-self-closing-tags": "error"
    }
  }
];
