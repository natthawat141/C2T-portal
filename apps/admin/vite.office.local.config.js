import { mergeConfig } from "vite";
import office from "./vite.office.config.js";

// This config is used exclusively by build:portal:local:web, never by the release build.
export default mergeConfig(office, {
  define: { "import.meta.env.C2T_LOCAL_PICKER": "true" },
  plugins: [
    {
      name: "local-workspace",
      transformIndexHtml: () => [
        {
          tag: "meta",
          attrs: { name: "c2t-local-workspace", content: "1" },
          injectTo: "head",
        },
      ],
    },
  ],
});
