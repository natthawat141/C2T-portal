import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme, Checkbox } from "@mantine/core";
import { Toaster } from "sonner";
import "@mantine/core/styles.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-thai";
import "./office.css";
import "./operations.css";
import "./pages/report.css";
import "./pages/surveys.css";
import App from "./App";
const theme = createTheme({
  fontFamily: "'Inter Variable','Noto Sans Thai Variable',sans-serif",
  primaryColor: "dark",
  cursorType: "pointer",
  respectReducedMotion: true,
  defaultRadius: "md",
  components: {
    Checkbox: Checkbox.extend({ defaultProps: { size: "xs", radius: 4 } }),
  },
});
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="light">
    <App />
    <Toaster
      position="bottom-center"
      visibleToasts={2}
      closeButton
      duration={3200}
    />
  </MantineProvider>,
);
