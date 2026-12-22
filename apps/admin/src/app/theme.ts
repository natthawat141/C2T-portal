import { createTheme, Button, Drawer, Modal, Paper } from "@mantine/core";
import { isLocalDemo } from "@c2t/api-client";
export const theme = createTheme({
  fontFamily: "var(--cuw-font-sans)",
  headings: { fontFamily: "var(--cuw-font-sans)", fontWeight: "650" },
  primaryColor: "ocean",
  primaryShade: 7,
  colors: {
    ocean: [
      "#eff6ff",
      "#dceaff",
      "#bad2f9",
      "#89b5f2",
      "#5795ed",
      "#357ad9",
      "#2465c9",
      isLocalDemo ? "#2056ac" : "#2855c5",
      "#19478b",
      "#153260",
    ],
  },
  cursorType: "pointer",
  defaultRadius: isLocalDemo ? "md" : "sm",
  respectReducedMotion: true,
  components: {
    Button: Button.extend({
      defaultProps: { size: isLocalDemo ? "md" : "sm" },
    }),
    Paper: Paper.extend({ defaultProps: { radius: "lg", withBorder: true } }),
    Modal: Modal.extend({
      defaultProps: {
        centered: true,
        closeButtonProps: { "aria-label": "ปิด" },
      },
    }),
    Drawer: Drawer.extend({
      defaultProps: {
        position: "right",
        size: 470,
        padding: "lg",
        closeButtonProps: { "aria-label": "ปิด" },
      },
    }),
  },
});
