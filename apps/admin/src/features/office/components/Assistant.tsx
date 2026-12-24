import { lazy, Suspense, useState, useRef, useEffect } from "react";
import {
  Drawer,
  Text,
  Button as MantineButton,
  ActionIcon as MantineActionIcon,
} from "@mantine/core";
import { Maximize2, Minimize2 } from "lucide-react";
import { useOffice } from "../lib/context";
import "./assistant.css";

const Workspace = lazy(() => import("./AssistantWorkspace"));

export function Assistant() {
  const { d, q } = useOffice();
  const [opened, show] = useState(false);
  const [expanded, expand] = useState(false);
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
        className="btn primary office-helper"
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-keyshortcuts="Control+I Meta+I"
        aria-label="Ask AI"
        title={"Ask AI · " + shortcut}
        onClick={() => show(true)}
      >
        Ask AI
      </MantineButton>
      <Drawer.Root
        classNames={{ content: "helper-panel" + (expanded ? " is-wide" : "") }}
        position="right"
        size={expanded ? "100%" : "min(100%, clamp(520px, 46vw, 760px))"}
        opened={opened}
        onClose={() => show(false)}
      >
        <Drawer.Overlay backgroundOpacity={0.12} />
        <Drawer.Content>
          <Drawer.Header className="helper-heading">
            <Drawer.Title className="helper-name">Ask AI</Drawer.Title>
            <MantineActionIcon
              type="button"
              className="helper-resize"
              aria-label={resize}
              title={resize}
              onClick={() => expand((v) => !v)}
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
