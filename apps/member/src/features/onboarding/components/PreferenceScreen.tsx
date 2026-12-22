import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { Language } from "@/api/types";
import { themes, type ThemeId } from "@/shared/ui/appearance";
import { DialogTitle } from "@/components/ui/dialog";
import bridge from "@/assets/art/c2t-bridge.webp";
import rubyBridge from "@/assets/art/ruby/bridge-ruby.webp";
import wordmark from "@c2t/brand/c2t-wordmark.svg";
import "./PreferenceScreen.css";

export function PreferenceScreen({
  language,
  theme,
  title,
  action,
  inDialog = false,
  children,
}: {
  language: Language;
  theme: ThemeId;
  title: string;
  action?: ReactNode;
  inDialog?: boolean;
  children: ReactNode;
}) {
  const Root = inDialog ? "div" : "main";
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!inDialog) heading.current?.focus();
  }, [inDialog, title]);

  const preview = Object.fromEntries(
    Object.entries(themes[theme].palette).map(([key, value]) => [
      "--" + key,
      value,
    ]),
  ) as CSSProperties;
  const pageTitle = (
    <h1 tabIndex={-1} ref={heading}>
      {title}
    </h1>
  );
  return (
    <Root className="first-visit" lang={language} style={preview}>
      <img
        className="first-visit-art"
        alt=""
        src={theme === "ruby" ? rubyBridge : bridge}
        fetchPriority="high"
      />
      {action}
      <div className="first-visit-body">
        <img src={wordmark} alt="C2T" className="first-visit-brand" />
        {inDialog ? <DialogTitle asChild>{pageTitle}</DialogTitle> : pageTitle}
        {children}
      </div>
    </Root>
  );
}
