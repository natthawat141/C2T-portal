import { createRoot } from "react-dom/client";
import { MantineProvider } from "@mantine/core";
import { Toaster } from "sonner";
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
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="light">
    <App />
    <Toaster
      position="bottom-center"
      mobileOffset={{ bottom: 82 }}
      offset={{ bottom: 80 }}
      visibleToasts={2}
      closeButton
      duration={3200}
    />
  </MantineProvider>,
);
