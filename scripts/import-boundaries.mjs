import { dirname, relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");

function inspect(context) {
  const [group, app, , layer, feature] = relative(root, context.filename).split(
    sep,
  );
  const src = resolve(root, group, app, "src");

  function check({ source }) {
    const specifier =
      source?.type === "TemplateLiteral" && source.expressions.length === 0
        ? source.quasis[0].value.cooked
        : source?.value;
    if (typeof specifier !== "string") return;
    const name = specifier.split(/[?#]/, 1)[0];
    const fail = (messageId) => context.report({ node: source, messageId });
    const portable = app === "member" && layer === "shared";

    if (/^@c2t\/(member|admin|api)(\/|$)/.test(name)) return fail("app");
    if (
      portable &&
      (/^(react-router(-dom)?|react-dom)(\/|$)/.test(name) ||
        /\.css$/.test(name))
    ) {
      return fail("web");
    }

    const target = name.startsWith("@/")
      ? resolve(src, name.slice(2))
      : name.startsWith(".")
        ? resolve(dirname(context.filename), name)
        : null;
    if (!target) return;

    const [directory, owner, folder, area, domain, ...parts] = relative(
      root,
      target,
    ).split(sep);
    if (directory !== "apps") return;
    if (group !== "apps" || owner !== app) return fail("app");
    if (portable && (folder !== "src" || area !== "shared")) return fail("web");
    if (
      folder === "src" &&
      layer === "features" &&
      area === "features" &&
      feature !== domain
    ) {
      if (!/^@\/features\/[^/]+(\/public)?$/.test(name) || parts.length > 1)
        return fail("private");
    }
  }

  return {
    ImportDeclaration: check,
    ExportNamedDeclaration: check,
    ExportAllDeclaration: check,
    ImportExpression: check,
    TSImportType(node) {
      check({ source: node.source ?? node.argument });
    },
    TSExternalModuleReference(node) {
      check({ source: node.expression });
    },
    CallExpression(node) {
      if (node.callee.type === "Identifier" && node.callee.name === "require")
        check({ source: node.arguments[0] });
    },
  };
}

const rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      app: "Applications are independent. Share contracts via packages/.",
      web: "Keep browser dependencies outside member/src/shared.",
      private:
        "Import from @/features/<name>/public or @/features/<name>. Keep private files within their feature.",
    },
  },
  create: inspect,
};

export const boundaries = {
  plugins: { portal: { rules: { boundaries: rule } } },
  rules: { "portal/boundaries": "error" },
};
