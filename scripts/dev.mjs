import { startWorkspace } from "./workspace.mjs";

const { memberUrl, adminUrl, close } = await startWorkspace({
  mode: process.argv.includes("--sqlite") ? "sqlite" : "development",
});
console.log(
  "Member",
  memberUrl,
  "\nAdmin",
  adminUrl,
  "\nAdmin (shared origin)",
  memberUrl + "admin",
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, async () => {
    await close();
    process.exit(0);
  });
