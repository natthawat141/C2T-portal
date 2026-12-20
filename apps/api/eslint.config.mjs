import js from "@eslint/js";
import tseslint from "typescript-eslint";
export default [
  { ignores: ["src/generated/**", "dist/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
];
