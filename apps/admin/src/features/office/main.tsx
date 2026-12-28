import { createRoot } from "react-dom/client";
import { MantineProvider, localStorageColorSchemeManager } from "@mantine/core";
import { Notifications } from "./components/Notifications";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import { theme } from "@/app/theme";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-thai";
import "./office.css";
import "./operations.css";
import "./pages/report.css";
import "./pages/surveys.css";
import App from "./App";
const scheme = localStorageColorSchemeManager({ key: "office.appearance" });

// Keep a single live React tree when a shared control triggers a dev reload.
const root =
  import.meta.hot?.data.root ?? createRoot(document.getElementById("root")!);
if (import.meta.hot) import.meta.hot.data.root = root;
root.render(
  <MantineProvider theme={theme} colorSchemeManager={scheme}>
    <App />
    <Notifications />
  </MantineProvider>,
);
