"use client";

import { Check, Copy } from "lucide-react";

import { cn } from "@/frontend/shared/lib";

import { useCopy } from "../hooks/use-copy";

const LABELS = { idle: "Copy", copied: "Copied", failed: "Select and copy it" } as const;

/**
 * A copy button for `text`. When the browser has no clipboard, it asks the
 * user to select the text instead. `accent` is for the page's one primary
 * copy, the server address.
 */
export function CopyButton({ text, label, tone = "quiet" }: { text: string; label?: string; tone?: "quiet" | "accent" }) {
  const { state, copy } = useCopy(text);
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label ? `Copy ${label}` : "Copy"}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
        tone === "accent"
          ? "bg-accent px-3.5 py-2 text-[13px] text-[#06210f] hover:bg-accent-bright"
          : "border border-border-standard px-2.5 py-1 text-[12px] text-fg-secondary hover:border-border-strong hover:text-fg-primary",
      )}
    >
      {state === "copied" ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      <span aria-live="polite">{LABELS[state]}</span>
    </button>
  );
}

/** Text to copy, in a selectable monospace box with its copy button. */
export function CopyBlock({ text, label, multiline = false }: { text: string; label?: string; multiline?: boolean }) {
  return (
    <div className="flex items-start gap-3 rounded-[10px] border border-border-subtle bg-black/30 p-3">
      {multiline ? (
        <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-[12.5px] leading-relaxed text-fg-primary select-all">{text}</pre>
      ) : (
        <code className="min-w-0 flex-1 font-mono text-[12.5px] leading-relaxed text-fg-primary select-all break-words">{text}</code>
      )}
      <CopyButton text={text} label={label} />
    </div>
  );
}
