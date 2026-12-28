import office from "./vite.office.config.js";

// Rehearsal only. The release entry and bundle never receive test codes.
export default (env) => {
  const config = office(env);
  config.define["import.meta.env.C2T_LOCAL_PICKER"] = "true";
  config.plugins.push({
    name: "local-member",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { name: "c2t-local-workspace", content: "1" },
        injectTo: "head",
      },
    ],
  });
  return config;
};
