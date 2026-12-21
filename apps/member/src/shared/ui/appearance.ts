import { createContext, useContext } from "react";
import { colors } from "./tokens";

// Layout and palette stay independent so a card-specific colourway can
// reuse a layout without duplicating the controls or business logic.
const modern = {
  ...colors,
  "ink-primary": "#101828",
  "surface-canvas": "#f3f4f6",
  "ink-body": "#233047",
  "ink-secondary": "#566172",
  "ink-muted": "#606f84",
  "border-hairline": "#243b6017",
  "border-control": "#dce3ed",
  "control-surface": "#f2f4f6",
  "control-edge": "#d4ddeb",
  "control-focus": "#2160bf",
  "action-primary-bg": "#2160bf",
  "action-primary-border": "#2160bf",
  "action-primary-hover": "#194f9e",
  "action-primary-active": "#173f7f",
  "brand-accent": "#1b5bb9",
  "brand-accent-soft": "#eaf1fa",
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
