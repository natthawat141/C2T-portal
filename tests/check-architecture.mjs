import assert from "node:assert/strict";
import { test } from "node:test";
import { ESLint, Linter } from "eslint";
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

test("Admin uses the shared theme and Mantine controls, allowing hidden form values", async () => {
  const eslint = new ESLint();
  const violations = async (filePath, code) => {
    const [result] = await eslint.lintText(code, { filePath });
    assert.equal(result.fatalErrorCount, 0);
    return result.messages.filter((m) =>
      ["no-restricted-syntax", "no-restricted-imports"].includes(m.ruleId),
    ).length;
  };
  const office = "apps/admin/src/features/office/pages/Example.tsx";
  for (const name of [
    "select",
    "NativeSelect",
    "button",
    "input",
    "textarea",
    "progress",
    "table",
    "details",
  ]) {
    assert.equal(
      await violations(office, "const field = <" + name + " />"),
      1,
      name,
    );
  }
  assert.equal(
    await violations(
      office,
      'const field = <><AdminSelect/><input type="hidden" name="id" /></>',
    ),
    0,
  );
  const duplicate = 'import {createTheme as localTheme} from "@mantine/core"';
  assert.equal(
    await violations("apps/admin/src/features/office/local.ts", duplicate),
    1,
  );
  assert.equal(await violations("apps/admin/src/app/theme.ts", duplicate), 0);
  assert.equal(
    await violations("apps/member/src/main.tsx", "const field = <select />"),
    0,
  );
});

test("Static lazy imports, type queries and CommonJS respect the same module boundaries", async () => {
  const file = "apps/admin/src/features/home/pages/Home.ts";
  check(file, "import(`@/features/chat/pages/Inbox`)", "private");
  check(file, 'type Data = import("@c2t/member").Data', "app");
  check(file, 'import x = require("@c2t/api")', "app");
  check(file, 'require("../../chat/pages/Inbox")', "private");
  check(file, 'require("@c2t/api-client")');
  const [result] = await new ESLint().lintText(
    'import "@c2t/admin"; export function Ui() { return <section/>; }',
    { filePath: "packages/guide/src/Example.tsx" },
  );
  assert(
    result.messages.some(
      (m) => m.ruleId === "portal/boundaries" && m.messageId === "app",
    ),
  );
});
