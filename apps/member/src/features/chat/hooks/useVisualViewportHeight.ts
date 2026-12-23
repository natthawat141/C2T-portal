import { useEffect, useState } from "react";

export function useVisualViewportHeight(active: boolean) {
  const [height, setHeight] = useState("100dvh");

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const sync = () =>
      setHeight(viewport.scale === 1 ? `${viewport.height}px` : "100dvh");
    sync();
    viewport.addEventListener("resize", sync);
    return () => viewport.removeEventListener("resize", sync);
  }, [active]);

  return height;
}
