"use client";

import { Check, Copy } from "lucide-react";

import { useCopy } from "../hooks/use-copy";

const LABELS = { idle: "Copy", copied: "Copied", failed: "Select and copy it" } as const;

/** A copy button for `text`. When the browser has no clipboard, it asks the user to select the text instead. */
export function CopyButton({ text, label }: { text: string; label?: string }) {
  const { state, copy } = useCopy(text);
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label ? `Copy ${label}` : "Copy"}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-standard px-2.5 py-1 text-[12px] text-fg-secondary transition-colors hover:border-border-strong hover:text-fg-primary"
    >
      {state === "copied" ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      <span aria-live="polite">{LABELS[state]}</span>
    </button>
  );
}

/** Text to copy, in a selectable monospace box with its copy button. */
export function CopyBlock({ text, label, multiline = false }: { text: string; label?: string; multiline?: boolean }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border-subtle bg-black/20 p-3">
      {multiline ? (
        <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-[12.5px] leading-relaxed text-fg-primary select-all">{text}</pre>
      ) : (
        <code className="min-w-0 flex-1 break-all font-mono text-[12.5px] leading-relaxed text-fg-primary select-all">{text}</code>
      )}
      <CopyButton text={text} label={label} />
    </div>
  );
}
