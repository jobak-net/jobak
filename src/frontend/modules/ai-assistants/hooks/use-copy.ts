"use client";

import { useEffect, useState } from "react";

import { copyText } from "../lib/copy-text";

export type CopyState = "idle" | "copied" | "failed";

/** Copies on demand; says "copied" for 2 s, or "failed" until the next try (the text stays selectable). */
export function useCopy(text: string): { state: CopyState; copy: () => Promise<void> } {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  return {
    state,
    copy: async () => setState((await copyText(text)) ? "copied" : "failed"),
  };
}
