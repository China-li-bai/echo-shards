"use client";

import { useEffect, useRef } from "react";

export type SessionStage = 1 | 2 | 3 | 4;
export type SessionHotkey = "space" | "enter" | 1 | 2 | 3 | 4;

export const SESSION_STAGE_LABELS: Record<SessionStage, string> = {
  1: "初遇",
  2: "提取",
  3: "激活",
  4: "锚定",
};

export function sessionStageForPhase(
  phase: "answer" | "grade" | "use" | "summary",
): SessionStage {
  if (phase === "use") return 3;
  if (phase === "summary") return 4;
  return 2;
}

export interface SessionHotkeyEvent {
  key: string;
  target?: { tagName?: string; isContentEditable?: boolean } | EventTarget | null;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

function isTypingTarget(target: SessionHotkeyEvent["target"]): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(el.isContentEditable);
}

function isSpaceKey(key: string): boolean {
  return key === " " || key === "Spacebar";
}

/**
 * Map a key event to a session action.
 * Space and 1–4 stay silent while typing so a shortcut cannot steal a letter.
 * Enter still submits inside an input (short-sentence step).
 */
export function sessionHotkeyAction(event: SessionHotkeyEvent): SessionHotkey | null {
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  const typing = isTypingTarget(event.target ?? null);
  if (isSpaceKey(event.key)) return typing ? null : "space";
  if (event.key === "Enter") return "enter";
  if (typing) return null;
  if (event.key === "1" || event.key === "2" || event.key === "3" || event.key === "4") {
    return Number(event.key) as 1 | 2 | 3 | 4;
  }
  return null;
}

export function useSessionHotkeys(handlers: {
  onSpace?: () => void;
  onEnter?: () => void;
  onGrade?: (grade: 1 | 2 | 3 | 4) => void;
  enabled?: boolean;
}): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const enabled = handlers.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;
    function onKey(event: KeyboardEvent) {
      const action = sessionHotkeyAction(event);
      if (!action) return;
      event.preventDefault();
      const current = handlersRef.current;
      if (action === "space") current.onSpace?.();
      else if (action === "enter") current.onEnter?.();
      else current.onGrade?.(action);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
