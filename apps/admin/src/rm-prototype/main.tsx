import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme, Modal } from "@mantine/core";
import "@mantine/core/styles.css";
import "../base.css";
import App from "./App";
const theme = createTheme({
  fontFamily: "var(--cuw-font-sans)",
  cursorType: "pointer",
  respectReducedMotion: true,
  defaultRadius: "md",
  components: {
    Modal: Modal.extend({
      defaultProps: {
        centered: true,
        closeButtonProps: { "aria-label": "ปิดหน้าต่าง" },
      },
    }),
  },
});
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="light">
    <App />
  </MantineProvider>,
);
