import { fileURLToPath } from "node:url";

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const offline = here("offline.mjs");

export const previewAliases = {
  "#c2t-transport": here("transport.mjs"),
  "./fixture-runtime.mjs": here("fixture-runtime.mjs"),
  // Dynamic imports can produce chunks even for disabled routes.
  "@/api/officeSession": offline,
  "./officeSession": offline,
  "@/features/access/pages/OfficeLogin": offline,
  "@/features/chat/office/OfficeChatPage": offline,
  "@/features/schedule/pages/OfficeLearning": offline,
  "./OfficeNotices": offline,
};

export function workerPreviewPlugin() {
  return {
    name: "c2t-standalone-member-preview",
    generateBundle(_, bundle) {
      const modules = Object.values(bundle).flatMap((entry) =>
        entry.type === "chunk" ? Object.keys(entry.modules) : [],
      );
      if (
        !modules.includes(here("transport.mjs")) ||
        modules.some((id) =>
          /\/apps\/(admin|api)\/|\/api-client\/src\/(transport|office)\.ts$|\/member\/src\/.*\/office/i.test(
            id,
          ),
        )
      )
        this.error("Expected the member app with browser-only fixtures.");
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source:
          "/*\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  Content-Security-Policy: connect-src 'none'; form-action 'none'; frame-ancestors 'none'\n",
      });
    },
  };
}
