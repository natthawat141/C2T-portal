import { createContext, useContext } from "react";
import { ThemeContext, themes, type ThemeId } from "@/shared/ui/appearance";

export const SelectThemeContext = createContext<{
  select: (theme: ThemeId) => void;
  temporary: boolean;
  hasSelection: boolean;
} | null>(null);

export function useAppearance() {
  return themes[useContext(ThemeContext)].layout;
}
