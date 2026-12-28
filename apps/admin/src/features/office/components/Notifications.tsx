import { useComputedColorScheme } from "@mantine/core";
import { Toaster } from "sonner";

export function Notifications() {
  const current = useComputedColorScheme("light");
  return (
    <Toaster
      theme={current}
      position="bottom-center"
      mobileOffset={{ bottom: 82 }}
      offset={{ bottom: 80 }}
      visibleToasts={2}
      closeButton
      duration={3200}
    />
  );
}
