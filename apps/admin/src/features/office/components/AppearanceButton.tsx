import { useComputedColorScheme, useMantineColorScheme } from "@mantine/core";
import { Moon, Sun } from "lucide-react";
import { IconButton } from "./Controls";

export function AppearanceButton() {
  const dark =
    useComputedColorScheme("light", { getInitialValueInEffect: false }) ===
    "dark";
  const { setColorScheme } = useMantineColorScheme();
  return (
    <IconButton
      type="button"
      title={dark ? "เปลี่ยนเป็นโหมดกลางวัน" : "เปลี่ยนเป็นโหมดกลางคืน"}
      icon={dark ? Sun : Moon}
      onClick={() => setColorScheme(dark ? "light" : "dark")}
    />
  );
}
