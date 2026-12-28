import {
  useLayoutEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useLocalStorage, useSplitter, useViewportSize } from "@mantine/hooks";
import { useOffice } from "../lib/context";
import "./resizable-side.css";

const rail = 55;
const minWidth = 202;
const collapseBelow = (rail + minWidth) / 2;
const maximumWidth = (screen: number) =>
  Math.max(minWidth, Math.min(360, screen - 680, Math.floor(screen * 0.29)));

export function ResizableSide({
  side,
  children,
}: {
  side: ReactNode;
  children: ReactNode;
}) {
  const { compact, toggle, isMobile } = useOffice();
  const { width: viewport } = useViewportSize();
  const screen = viewport || window.innerWidth;
  const defaultWidth = screen <= 1180 ? 202 : screen >= 1500 ? 238 : 222;
  const maxWidth = maximumWidth(screen);
  const [saved, save, clear] = useLocalStorage<number>({
    key: "office.nav.width",
    getInitialValueInEffect: false,
    sync: false,
  });
  const [preview, setPreview] = useState<number>();
  const expanded = Math.max(
    minWidth,
    Math.min(
      maxWidth,
      preview ??
        (typeof saved === "number" && Number.isFinite(saved)
          ? Math.round(saved)
          : defaultWidth),
    ),
  );
  const width = compact ? rail : expanded;
  const splitter = useSplitter<HTMLDivElement>({
    enabled: !isMobile,
    panels: [
      {
        defaultSize: `${defaultWidth}px`,
        min: `${rail}px`,
        max: `${maxWidth}px`,
      },
      { defaultSize: 100 },
    ],
    sizes: [`${width}px`, 100],
    step: "12px",
    shiftStep: "36px",
    onSizeChange: ([value]) =>
      setPreview(Math.round(parseFloat(String(value)))),
  });

  // Keep the previous expanded width when a drag ends on the icon rail.
  useLayoutEffect(() => {
    if (preview === undefined) return;
    const collapse = preview < collapseBelow;
    if (collapse !== compact) toggle();
    if (splitter.activeHandle === -1) {
      if (!collapse && expanded !== (saved ?? defaultWidth)) save(expanded);
      setPreview(undefined);
    }
  }, [
    compact,
    defaultWidth,
    expanded,
    preview,
    save,
    saved,
    splitter.activeHandle,
    toggle,
  ]);

  const grip = splitter.getHandleProps({ index: 0 });
  function reset() {
    clear();
    if (compact) toggle();
  }
  return (
    <div
      ref={splitter.ref}
      className={"office-app" + (compact ? " shrunk" : "")}
      style={{ "--office-nav-width": `${width}px` } as CSSProperties}
    >
      {side}
      {!isMobile && (
        <div
          {...grip}
          className="office-nav-grip"
          aria-orientation="vertical"
          aria-label="ปรับความกว้างเมนูด้านข้าง"
          aria-controls="office-side"
          aria-valuenow={width}
          aria-valuetext={compact ? "ย่อเมนูแล้ว" : `${width} พิกเซล`}
          title="ลากหรือใช้ลูกศรซ้ายขวาเพื่อปรับเมนู ดับเบิลคลิกเพื่อคืนขนาดเดิม"
          onDoubleClick={reset}
          onKeyDown={(event) => {
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.key === "End") {
              // A resize can precede the viewport hook's next render. Persist
              // the current limit instead of the previous screen's width.
              event.preventDefault();
              save(maximumWidth(window.innerWidth));
              if (compact) toggle();
            } else if (event.key === "0") {
              event.preventDefault();
              reset();
            } else if (
              event.key === "Enter" ||
              (compact && event.key === "ArrowRight") ||
              (width === minWidth && event.key === "ArrowLeft")
            ) {
              event.preventDefault();
              toggle();
            } else grip.onKeyDown(event);
          }}
        />
      )}
      {children}
    </div>
  );
}
