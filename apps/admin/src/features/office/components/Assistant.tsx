import { lazy, Suspense, useState, useRef, useEffect } from "react";
import {
  Drawer,
  Text,
  Button as MantineButton,
  ActionIcon as MantineActionIcon,
} from "@mantine/core";
import { useViewportSize } from "@mantine/hooks";
import {
  PanelLeftOpen,
  PanelLeftClose,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { useOffice } from "../lib/context";
import { links } from "../lib/navigation";
import "./assistant.css";

const [assistantName, AssistantIcon] = links.ai;
const Workspace = lazy(() => import("./AssistantWorkspace"));

const widthKey = "c2t.ask.width";
const minWidth = 420;
function preferredWidth() {
  try {
    return Number(localStorage.getItem(widthKey)) || undefined;
  } catch {
    return undefined;
  }
}

export function Assistant() {
  const { d, q } = useOffice();
  const [opened, show] = useState(false);
  const [expanded, expand] = useState(false);
  const [pinned, pin] = useState(true);
  const [overlay, browse] = useState(false);
  const [width, setWidth] = useState(preferredWidth);
  const { width: viewport } = useViewportSize();
  const screen = viewport || window.innerWidth;
  const maxWidth = Math.max(minWidth, screen - 64);
  const clamp = (n: number) =>
    Math.min(maxWidth, Math.max(minWidth, Math.round(n)));
  const size = clamp(width ?? Math.min(760, Math.max(520, screen * 0.46)));
  const wide = (expanded ? screen : size) >= 820;
  const history = wide ? pinned : overlay;
  const historyAction = !history ? "ประวัติแชต" : wide ? "ซ่อนแถบแชต" : "กลับไปแชต";
  const changeWidth = (n: number) => {
    const value = clamp(n);
    setWidth(value);
    try {
      localStorage.setItem(widthKey, String(value));
    } catch {
      /* Optional display preference. */
    }
  };
  const drag = useRef<{ x: number; width: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const member = d.context.role === "M";
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform)
    ? "Command + I"
    : "Ctrl + I";
  useEffect(() => {
    if (member) return;
    function toggle(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.isComposing ||
        e.shiftKey ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== "i"
      )
        return;
      if (
        !opened &&
        (document.querySelector('[role="dialog"],[role="menu"]') ||
          (e.target instanceof HTMLElement &&
            e.target.closest('input,textarea,[contenteditable="true"]')))
      )
        return;
      e.preventDefault();
      if (opened) show(false);
      else button.current?.click();
    }
    document.addEventListener("keydown", toggle);
    return () => document.removeEventListener("keydown", toggle);
  }, [member, opened]);
  if (member) return null;
  const resize = expanded ? "กลับไปแถบด้านข้าง" : "ขยายเต็มจอ";
  return (
    <>
      <MantineButton
        type="button"
        ref={button}
        className="btn office-helper"
        variant="default"
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-keyshortcuts="Control+I Meta+I"
        aria-label={assistantName}
        title={assistantName + " · " + shortcut}
        onClick={() => {
          browse(false);
          show(true);
        }}
      >
        <AssistantIcon size={18} aria-hidden />{" "}
        <span className="helper-label">{assistantName}</span>
      </MantineButton>
      <Drawer.Root
        classNames={{ content: "helper-panel" + (expanded ? " is-wide" : "") }}
        position="right"
        size={expanded || screen <= 520 ? "100%" : size}
        closeOnEscape={wide || !history}
        opened={opened}
        onClose={() => show(false)}
      >
        <Drawer.Overlay backgroundOpacity={0.12} />
        <Drawer.Content
          onKeyDown={(e) => {
            if (!wide && history && e.key === "Escape") {
              e.preventDefault();
              browse(false);
            }
          }}
        >
          {!expanded && screen > 520 && (
            <div
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              className="helper-grip"
              aria-label="ปรับความกว้าง C2T AI"
              aria-valuenow={size}
              aria-valuemin={minWidth}
              aria-valuemax={maxWidth}
              title="ลากเพื่อปรับความกว้าง หรือใช้ปุ่มลูกศรซ้ายขวา"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, width: size };
              }}
              onPointerMove={(e) => {
                if (
                  drag.current &&
                  e.currentTarget.hasPointerCapture(e.pointerId)
                )
                  changeWidth(drag.current.width + drag.current.x - e.clientX);
              }}
              onLostPointerCapture={() => {
                drag.current = null;
              }}
              onKeyDown={(e) => {
                const values: Record<string, number> = {
                  ArrowLeft: size + 32,
                  ArrowRight: size - 32,
                  Home: minWidth,
                  End: maxWidth,
                };
                if (Object.hasOwn(values, e.key)) {
                  e.preventDefault();
                  changeWidth(values[e.key]!);
                }
              }}
            />
          )}
          <Drawer.Header className="helper-heading">
            <MantineActionIcon
              aria-label={historyAction}
              title={historyAction}
              variant="subtle"
              className="helper-history"
              aria-expanded={history}
              onClick={() => (wide ? pin(!pinned) : browse(!overlay))}
            >
              {history ? (
                <PanelLeftClose size={18} />
              ) : (
                <PanelLeftOpen size={18} />
              )}
            </MantineActionIcon>
            <Drawer.Title className="helper-name">
              <AssistantIcon size={20} aria-hidden /> {assistantName}
            </Drawer.Title>
            <MantineActionIcon
              type="button"
              className="helper-resize"
              aria-label={resize}
              title={resize}
              onClick={() => {
                browse(false);
                expand((v) => !v);
              }}
            >
              {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </MantineActionIcon>
            <Drawer.CloseButton className="helper-close" aria-label="ปิดผู้ช่วย" />
          </Drawer.Header>
          <Drawer.Body className="helper-drawer">
            {opened && (
              <Suspense
                fallback={
                  <Text p="md" role="status">
                    กำลังเปิดผู้ช่วย…
                  </Text>
                }
              >
                <Workspace
                  key={[
                    d.context.id,
                    d.context.grant,
                    d.context.cohort,
                    q.view,
                    q.id,
                  ].join("/")}
                  sidebar={{
                    open: history,
                    overlay: !wide,
                    close: () => browse(false),
                  }}
                  close={() => show(false)}
                />
              </Suspense>
            )}
          </Drawer.Body>
        </Drawer.Content>
      </Drawer.Root>
    </>
  );
}
