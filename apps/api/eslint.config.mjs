import js from "@eslint/js";
import tseslint from "typescript-eslint";
import { boundaries } from "../../scripts/import-boundaries.mjs";
export default [
  { files: ["src/**/*.ts", "scripts/**/*.ts", "test/**/*.ts"], ...boundaries },
  { ignores: ["src/generated/**", "dist/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
];
