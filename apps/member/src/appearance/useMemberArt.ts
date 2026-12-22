import { useContext, useState } from "react";
import { ThemeContext } from "@/shared/ui/appearance";
import roundtable from "@c2t/brand/c2t-roundtable.webp";
import skyline from "@/assets/art/sino-thai-skyline-hero.png";
import garden from "@/assets/art/garden.webp";
import bridge from "@/assets/art/c2t-bridge.webp";
import arrival from "@/assets/art/sino-thai-welcome-arrival.png";
import rubyRoundtable from "@/assets/art/ruby/roundtable-ruby.webp";
import rubySkyline from "@/assets/art/ruby/skyline-ruby.webp";
import rubyGarden from "@/assets/art/ruby/garden-ruby.webp";
import rubyBridge from "@/assets/art/ruby/bridge-ruby.webp";
import rubyArrival from "@/assets/art/ruby/arrival-ruby.webp";

// Only theme illustrations. A member's chosen profile and card are their content.
const artByTheme = {
  modern: undefined,
  classic: { roundtable, skyline, garden, bridge, arrival },
  ruby: {
    roundtable: rubyRoundtable,
    skyline: rubySkyline,
    garden: rubyGarden,
    bridge: rubyBridge,
    arrival: rubyArrival,
  },
};

export function useMemberArt(scene: keyof typeof artByTheme.ruby) {
  const src = artByTheme[useContext(ThemeContext)]?.[scene];
  const [failed, setFailed] = useState<string>();
  // Collapse the decorative slot if the asset fails, without hiding another theme's art.
  if (!src || src === failed) return undefined;
  return { src, onError: () => setFailed(src) };
}
