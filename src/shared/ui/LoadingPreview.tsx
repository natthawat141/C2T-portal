import { isWeb, View } from "@tamagui/core";
import { colors } from "./tokens";

type PreviewProps = {
  kind: "home" | "feed" | "chats" | "schedule";
  label: string;
};

export function LoadingPreview({ kind, label }: PreviewProps) {
  const fill = colors["surface-subtle"];
  const home = kind === "home";
  const rows = kind === "chats" ? 5 : kind === "schedule" ? 3 : 1;
  return (
    <View
      role="progressbar"
      aria-label={label}
      aria-busy
      {...(isWeb ? { className: "c2t-skeleton" } : {})}
      gap={home ? 16 : 24}
      paddingVertical={home ? 8 : 18}
      paddingHorizontal={home ? 0 : 16}
    >
      {home && (
        <View gap={10}>
          <View
            backgroundColor={fill}
            height={30}
            width="70%"
            borderRadius={8}
          />
          <View
            backgroundColor={fill}
            height={30}
            width="88%"
            borderRadius={8}
          />
        </View>
      )}
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} flexDirection="row" alignItems="center" gap={12}>
          {!home && (
            <View
              backgroundColor={fill}
              height={48}
              width={48}
              borderRadius={kind === "schedule" ? 10 : 24}
            />
          )}
          <View gap={10} flex={1}>
            <View
              backgroundColor={fill}
              height={16}
              width={i % 2 ? "60%" : "75%"}
              borderRadius={6}
            />
            <View
              backgroundColor={fill}
              height={14}
              width={i % 2 ? "82%" : "52%"}
              borderRadius={6}
            />
          </View>
        </View>
      ))}
      {home && (
        <View flexDirection="row" alignItems="center" gap={16}>
          <View
            backgroundColor={fill}
            height={48}
            width="46%"
            borderRadius={12}
          />
          <View
            backgroundColor={fill}
            height={18}
            width="34%"
            borderRadius={6}
          />
        </View>
      )}
      {kind === "feed" && <View backgroundColor={fill} height={240} />}
    </View>
  );
}
