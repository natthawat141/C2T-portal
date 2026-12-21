import { usePalette } from "./appearance";
import { isWeb, Text, View } from "@tamagui/core";

export function UnreadBadge({ count }: { count: number }) {
  const colors = usePalette();
  if (count <= 0) return null;
  return (
    <View
      aria-hidden
      minWidth={18}
      minHeight={18}
      paddingHorizontal={4}
      borderRadius={18}
      alignItems="center"
      justifyContent="center"
      backgroundColor={colors["brand-accent"]}
    >
      <Text
        color={colors["surface-card"]}
        fontWeight="700"
        fontFamily={isWeb ? "inherit" : undefined}
        fontSize={11}
        lineHeight={isWeb ? 1.4 : 16}
      >
        {count > 99 ? "99+" : count}
      </Text>
    </View>
  );
}
