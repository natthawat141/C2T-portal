import { usePalette } from "./appearance";
import { isWeb, Text, View } from "@tamagui/core";
import { controls } from "./tokens";

type AppButtonProps = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "soft" | "plain";
  busy?: boolean;
  disabled?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
};

export function AppButton({
  label,
  onPress,
  variant = "primary",
  busy = false,
  disabled = false,
  compact = false,
  accessibilityLabel,
}: AppButtonProps) {
  const colors = usePalette();
  const primary = variant === "primary";
  const locked = disabled || busy;
  return (
    <View
      {...(isWeb ? { render: "button", type: "button" as const } : {})}
      role="button"
      aria-label={accessibilityLabel ?? label}
      aria-busy={busy}
      aria-disabled={locked}
      disabled={locked}
      onPress={locked ? undefined : onPress}
      minHeight={compact ? controls.minTarget : controls.height}
      paddingHorizontal={compact ? 16 : 20}
      paddingVertical={8}
      alignItems="center"
      justifyContent="center"
      borderWidth={0}
      borderRadius={compact ? 24 : controls.radius}
      backgroundColor={{
        default: primary
          ? colors["action-primary-bg"]
          : variant === "soft"
            ? colors["brand-accent-soft"]
            : "transparent",
        hover: locked
          ? undefined
          : primary
            ? colors["action-primary-hover"]
            : colors["surface-subtle"],
        press: locked
          ? undefined
          : primary
            ? colors["action-primary-active"]
            : colors["border-hairline"],
      }}
      opacity={locked ? 0.55 : 1}
      cursor={locked ? "default" : "pointer"}
      outlineWidth={{ "focus-visible": 2 }}
      outlineColor={colors["control-focus"]}
      outlineOffset={3}
      outlineStyle={{ "focus-visible": "solid" }}
    >
      <Text
        color={primary ? colors["action-primary-fg"] : colors["brand-accent"]}
        fontFamily={isWeb ? "inherit" : undefined}
        fontSize={controls.text}
        lineHeight={
          isWeb ? controls.lineHeight / controls.text : controls.lineHeight
        }
        fontWeight="600"
        textAlign="center"
      >
        {busy ? "…" : label}
      </Text>
    </View>
  );
}
