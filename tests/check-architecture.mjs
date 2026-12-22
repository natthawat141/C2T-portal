import assert from "node:assert/strict";
import { test } from "node:test";
import { Linter } from "eslint";
import tseslint from "typescript-eslint";
import { boundaries } from "../scripts/import-boundaries.mjs";

const linter = new Linter();
function check(filename, code, expected) {
  const messages = linter.verify(
    code,
    {
      files: ["**/*.ts"],
      languageOptions: { parser: tseslint.parser },
      ...boundaries,
    },
    { filename },
  );
  assert.deepEqual(
    messages.map((m) => m.messageId),
    expected ? [expected] : [],
    code,
  );
}

test("member, admin, API and shared packages stay independently buildable", () => {
  check("apps/member/src/main.ts", 'import "@c2t/api-client"');
  check(
    "apps/admin/src/main.ts",
    'import type { A } from "@c2t/member"',
    "app",
  );
  check("apps/api/src/main.ts", 'export * from "../../admin/src/app"', "app");
  check(
    "packages/types/src/main.ts",
    'import "../../../apps/member/src/main"',
    "app",
  );
});

test("features expose only public entries and the router may load pages directly", () => {
  for (const app of ["member", "admin"]) {
    const file = "apps/" + app + "/src/features/home/pages/Home.ts";
    check(file, 'import "../components/Button"');
    check(file, 'import "@/features/chat"');
    check(file, 'export { A } from "@/features/chat/public"');
    check(file, 'import("@/features/chat/pages/Inbox")', "private");
    check(file, 'import type { A } from "../../chat/models"', "private");
    check(
      "apps/" + app + "/src/app/routes.ts",
      'import("@/features/chat/pages/Inbox")',
    );
  }
});

test("member shared logic can use portable UI and types without the web shell", () => {
  const file = "apps/member/src/shared/agenda.ts";
  check(file, 'import { Text } from "@tamagui/core"');
  check(file, 'import type { A } from "@c2t/types"');
  check(file, 'import "./agenda.css"', "web");
  check(file, 'import "react-router"', "web");
  check(file, 'import "@/app/App"', "web");
});
