"use client";

import { useState } from "react";

import { cn } from "@/frontend/shared/lib";
import type { AiAssistantTool } from "@/shared/contracts/ai-assistants";

import { EXAMPLE_REQUESTS, exampleCalls } from "../lib/examples";

/**
 * What connecting changes, shown instead of told: pick a request and see the
 * Jobak tools an assistant calls for it, in order, joined by one wire, then
 * the gist of its answer. The calls are the server's own tool titles.
 */
export function ExampleExchange({ tools }: { tools: readonly AiAssistantTool[] }) {
  const [activeId, setActiveId] = useState(EXAMPLE_REQUESTS[0]!.id);
  const example = EXAMPLE_REQUESTS.find((e) => e.id === activeId) ?? EXAMPLE_REQUESTS[0]!;
  const calls = exampleCalls(example, tools);

  return (
    <div className="flex h-full flex-col">
      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-fg-primary">Then ask for something</h2>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Example requests">
        {EXAMPLE_REQUESTS.map((e) => {
          const selected = e.id === activeId;
          return (
            <button
              key={e.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setActiveId(e.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-[12.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
                selected
                  ? "border-accent/40 bg-[var(--accent-bg)] text-accent-text"
                  : "border-border-standard text-fg-tertiary hover:border-border-strong hover:text-fg-secondary",
              )}
            >
              {e.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex-1 rounded-2xl border border-border-subtle bg-bg-panel p-5" aria-live="polite">
        <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-white/6 px-3.5 py-2 text-[13.5px] text-fg-primary">
          {example.prompt}
        </p>

        <ol key={example.id} className="relative mt-6 space-y-3 pl-7" aria-label="Jobak tools your assistant calls">
          <span aria-hidden className="absolute top-2 bottom-2 left-[7px] w-px bg-linear-to-b from-accent/70 to-accent/15" />
          {calls.map((title, i) => (
            <li key={title} className="mcp-call relative flex items-center gap-2 text-[13px]" style={{ "--i": i } as React.CSSProperties}>
              <span aria-hidden className="absolute top-1/2 -left-7 flex size-[15px] -translate-y-1/2 items-center justify-center rounded-full border border-accent/50 bg-bg-panel">
                <span className="size-1.5 rounded-full bg-accent" />
              </span>
              <span className="text-fg-tertiary">Jobak</span>
              <span className="text-fg-primary">{title}</span>
            </li>
          ))}
        </ol>

        <p
          key={`${example.id}-reply`}
          className="mcp-call mt-6 max-w-[60ch] text-[13.5px] leading-relaxed text-fg-secondary"
          style={{ "--i": calls.length } as React.CSSProperties}
        >
          {example.reply}
        </p>
      </div>

      <p className="mt-3 text-[12.5px] leading-relaxed text-fg-tertiary">
        Your assistant writes the answer with its own AI. Jobak hands it your data and its method, and saves nothing it
        writes.
      </p>
    </div>
  );
}
