import { useCallback } from "react";

// A phone's keyboard can change the visual viewport without changing 100dvh.
// Attach to the panel itself so a portal mounted after its trigger is handled.
export function useFeedViewport() {
  return useCallback((panel: HTMLDivElement | null) => {
    const viewport = window.visualViewport;
    if (!panel || !viewport) return;
    const resize = () => {
      const zoomed = viewport.scale !== 1;
      const bottom = window.innerHeight - viewport.height - viewport.offsetTop;
      panel.style.setProperty(
        "--editor-height",
        zoomed ? "100dvh" : viewport.height + "px",
      );
      panel.style.setProperty(
        "--editor-top",
        zoomed ? "0px" : viewport.offsetTop + "px",
      );
      panel.style.setProperty(
        "--editor-bottom",
        zoomed ? "0px" : Math.max(0, bottom) + "px",
      );
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, []);
}
