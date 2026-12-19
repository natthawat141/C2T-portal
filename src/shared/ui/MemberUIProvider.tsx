import { createTamagui, TamaguiProvider } from "@tamagui/core";
import type { ReactNode } from "react";
import { colors, controls } from "./tokens";

const config = createTamagui({
  themes: {
    light: {
      background: colors["surface-card"],
      color: colors["ink-primary"],
    },
  },
  tokens: {
    color: colors,
    radius: { true: controls.radius },
    size: { true: controls.minTarget },
    space: { true: 8 },
    zIndex: { true: 0 },
  },
});

export function MemberUIProvider({ children }: { children: ReactNode }) {
  return (
    <TamaguiProvider config={config} defaultTheme="light">
      {children}
    </TamaguiProvider>
  );
}
