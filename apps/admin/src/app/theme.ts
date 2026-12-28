import {
  createTheme,
  defaultVariantColorsResolver,
  ActionIcon,
  Anchor,
  Button,
  Checkbox,
  Combobox,
  Drawer,
  Menu,
  Modal,
  Paper,
  Select,
  MultiSelect,
  TextInput,
  Textarea,
  NumberInput,
  Radio,
  Tabs,
} from "@mantine/core";
import "dayjs/locale/th";
import "./theme.css";

const menu = { shadow: "sm", radius: "md" } as const;
const options = {
  nothingFoundMessage: "ไม่พบตัวเลือก",
  maxDropdownHeight: 270,
  checkIconPosition: "right" as const,
};
export const theme = createTheme({
  fontFamily: "var(--cuw-font-sans)",
  headings: { fontFamily: "var(--cuw-font-sans)", fontWeight: "600" },
  primaryColor: "ink",
  primaryShade: 8,
  variantColorResolver: (input) => {
    const colors = defaultVariantColorsResolver(input);
    return input.color === "ink" && input.variant === "filled"
      ? {
          ...colors,
          background: "var(--ink)",
          hover: "var(--text)",
          color: "var(--paper)",
        }
      : colors;
  },
  radius: { xs: "4px", sm: "6px", md: "7px", lg: "10px", xl: "14px" },
  colors: {
    ink: [
      "#fafafa",
      "#f5f5f5",
      "#ededed",
      "#dedede",
      "#bdbdbd",
      "#777777",
      "#555555",
      "#333333",
      "#171717",
      "#080808",
    ],
    ocean: [
      "#eff6ff",
      "#dceaff",
      "#bad2f9",
      "#89b5f2",
      "#5795ed",
      "#357ad9",
      "#2465c9",
      "#2855c5",
      "#19478b",
      "#153260",
    ],
  },
  cursorType: "pointer",
  defaultRadius: "md",
  respectReducedMotion: true,
  components: {
    Anchor: Anchor.extend({
      defaultProps: {
        c: "var(--accent)",
        size: "sm",
        fw: 500,
        underline: "hover",
      },
    }),
    Button: Button.extend({ defaultProps: { size: "sm", fw: 520 } }),
    ActionIcon: ActionIcon.extend({
      defaultProps: { variant: "subtle", color: "ink" },
    }),
    Menu: Menu.extend({ defaultProps: menu }),
    Combobox: Combobox.extend({ defaultProps: menu }),
    Select: Select.extend({
      defaultProps: { ...options, allowDeselect: false },
    }),
    MultiSelect: MultiSelect.extend({ defaultProps: options }),
    Checkbox: Checkbox.extend({ defaultProps: { size: "sm", radius: 4 } }),
    Radio: Radio.extend({ defaultProps: { size: "sm" } }),
    Tabs: Tabs.extend({ defaultProps: { color: "ink" } }),
    TextInput: TextInput.extend({ defaultProps: { size: "sm" } }),
    Textarea: Textarea.extend({ defaultProps: { size: "sm" } }),
    NumberInput: NumberInput.extend({
      defaultProps: { hideControls: true, clampBehavior: "none" },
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
