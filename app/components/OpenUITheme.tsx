"use client";

import type { ReactNode } from "react";
import { Renderer } from "@openuidev/react-lang";
import {
  Button,
  Buttons,
  Callout,
  Card,
  CardHeader,
  MarkDownRenderer,
  Tag,
  ThemeProvider,
  createTheme,
  openuiChatLibrary,
} from "@openuidev/react-ui";

export const openuiAtelierLightTheme = createTheme({
  background: "rgba(255, 255, 255, 0.88)",
  foreground: "rgba(255, 255, 255, 0.96)",
  interactiveAccentDefault: "#4f46e5",
  interactiveAccentHover: "#4338ca",
  interactiveAccentPressed: "#3730a3",
  borderDefault: "rgba(15, 23, 42, 0.12)",
  borderInteractive: "rgba(15, 23, 42, 0.2)",
  borderInteractiveEmphasis: "rgba(79, 70, 229, 0.55)",
  textAccentPrimary: "#ffffff",
});

export const openuiAtelierDarkTheme = createTheme({
  background: "rgba(17, 21, 30, 0.9)",
  foreground: "rgba(22, 27, 38, 0.96)",
  interactiveAccentDefault: "#6366f1",
  interactiveAccentHover: "#818cf8",
  interactiveAccentPressed: "#4f46e5",
  borderDefault: "rgba(148, 163, 184, 0.18)",
  borderInteractive: "rgba(148, 163, 184, 0.28)",
  borderInteractiveEmphasis: "rgba(99, 102, 241, 0.65)",
  textAccentPrimary: "#ffffff",
});

export function OpenUIScope({
  themeMode,
  children,
}: {
  themeMode: "light" | "dark";
  children: ReactNode;
}) {
  return (
    <div className="openui-scope">
      <ThemeProvider
        mode={themeMode}
        theme={openuiAtelierLightTheme}
        darkTheme={openuiAtelierDarkTheme}
        cssSelector=".openui-scope"
      >
        {children}
      </ThemeProvider>
    </div>
  );
}

function isOpenUILangPayload(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return /(?:^|\n)\s*root\s*=\s*[A-Z][A-Za-z0-9_]*\s*\(/m.test(trimmed);
}

export function OpenUIAgentMessage({
  text,
  themeMode,
  isStreaming = false,
  hasInteractiveQuestions = false,
}: {
  text: string;
  themeMode: "light" | "dark";
  isStreaming?: boolean;
  hasInteractiveQuestions?: boolean;
}) {
  if (isOpenUILangPayload(text)) {
    return (
      <OpenUIScope themeMode={themeMode}>
        <Renderer
          response={text}
          library={openuiChatLibrary}
          isStreaming={isStreaming}
        />
      </OpenUIScope>
    );
  }

  const isQuestion = !hasInteractiveQuestions && /\?\s*$/.test(text.trim());

  return (
    <OpenUIScope themeMode={themeMode}>
      <Card variant="card" width="full">
        <CardHeader
          title={isQuestion ? "Agent Question" : "Agent Response"}
          actions={[
            <Tag
              key="openui"
              text="OpenUI"
              variant={isQuestion ? "warning" : "info"}
              size="sm"
            />,
          ]}
        />
        <div className="mt-2">
          <MarkDownRenderer variant="clear" textMarkdown={text} />
        </div>
      </Card>
    </OpenUIScope>
  );
}

export function OpenUICallout({
  variant,
  title,
  description,
  themeMode,
  actionLabel,
  onAction,
}: {
  variant: "info" | "danger" | "warning" | "success" | "neutral";
  title: string;
  description: string;
  themeMode: "light" | "dark";
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <OpenUIScope themeMode={themeMode}>
      <div className="space-y-2">
        <Callout variant={variant} title={title} description={description} />
        {actionLabel && onAction && (
          <Buttons variant="horizontal">
            <Button variant="secondary" size="small" onClick={onAction}>
              {actionLabel}
            </Button>
          </Buttons>
        )}
      </div>
    </OpenUIScope>
  );
}
