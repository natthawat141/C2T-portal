import { createContext, useContext } from "react";
import { colors } from "./tokens";

// Layout and palette stay independent so a card-specific colourway can
// reuse a layout without duplicating the controls or business logic.
const modern = {
  ...colors,
  "ink-primary": "#101828",
  "ink-body": "#233047",
  "ink-secondary": "#52617a",
  "ink-muted": "#606f84",
  "border-hairline": "#243b6017",
  "border-control": "#dce3ed",
  "control-surface": "#f1f4f8",
  "control-edge": "#d4ddeb",
  "control-focus": "#2563eb",
  "action-primary-bg": "#2563eb",
  "action-primary-border": "#2563eb",
  "action-primary-hover": "#1d54d4",
  "action-primary-active": "#1646b9",
  "brand-accent": "#205cda",
  "brand-accent-soft": "#eaf1ff",
  "status-danger": "#cd304b",
};

export const themes = {
  modern: { layout: "modern", palette: modern, name: "Modern" },
  classic: { layout: "classic", palette: colors, name: "Classic" },
} as const;
export type ThemeId = keyof typeof themes;
export const defaultTheme: ThemeId = "modern";
export const ThemeContext = createContext<ThemeId>(defaultTheme);

export function usePalette() {
  return themes[useContext(ThemeContext)].palette;
}
