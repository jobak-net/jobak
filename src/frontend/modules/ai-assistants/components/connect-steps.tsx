"use client";

import { useRef, useState } from "react";

import { cn } from "@/frontend/shared/lib";

import { connectSnippets } from "../lib/connect";
import { CopyBlock } from "./copy-button";

type ClientId = "claude" | "claude-code" | "cursor" | "other";

const CLIENTS: { id: ClientId; label: string }[] = [
  { id: "claude", label: "Claude" },
  { id: "claude-code", label: "Claude Code" },
  { id: "cursor", label: "Cursor" },
  { id: "other", label: "Other" },
];

const PANEL_ID = "mcp-connect-panel";
const tabId = (id: ClientId) => `mcp-connect-tab-${id}`;

function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="space-y-4">{children}</ol>;
}

/** One step of a client's setup; the steps are a real sequence, so they're numbered. */
function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full border border-border-strong text-[11px] tabular-nums text-fg-tertiary">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2.5 text-[13.5px] leading-relaxed text-fg-secondary">{children}</div>
    </li>
  );
}

function NoAddressYet() {
  return <p className="text-fg-tertiary">Shown here once the address is available.</p>;
}

/**
 * How to add Jobak to each assistant, one assistant at a time (ARIA tabs:
 * arrows move between them). With sign-in on, Claude's connectors come first;
 * in local mode they can't reach the machine, so Claude Code does.
 */
export function ConnectSteps({ address, signIn }: { address: string | null; signIn: boolean }) {
  const [active, setActive] = useState<ClientId>(signIn ? "claude" : "claude-code");
  const refs = useRef<Partial<Record<ClientId, HTMLButtonElement | null>>>({});
  const snippets = connectSnippets(address);

  function onKeyDown(event: React.KeyboardEvent) {
    const index = CLIENTS.findIndex((c) => c.id === active);
    const last = CLIENTS.length - 1;
    const next: Record<string, number> = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    const id = CLIENTS[next[event.key]!]!.id;
    setActive(id);
    refs.current[id]?.focus();
  }

  return (
    <div>
      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-fg-primary">Add it to your assistant</h2>
      <div role="tablist" aria-label="Assistant" onKeyDown={onKeyDown} className="mt-3 flex gap-1 border-b border-border-subtle">
        {CLIENTS.map((client) => {
          const selected = client.id === active;
          return (
            <button
              key={client.id}
              ref={(el) => {
                refs.current[client.id] = el;
              }}
              type="button"
              role="tab"
              id={tabId(client.id)}
              aria-selected={selected}
              aria-controls={PANEL_ID}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(client.id)}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
                selected ? "border-accent text-fg-primary" : "border-transparent text-fg-tertiary hover:text-fg-secondary",
              )}
            >
              {client.label}
            </button>
          );
        })}
      </div>

      <div id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(active)} className="pt-5">
        {active === "claude" &&
          (signIn ? (
            <Steps>
              <Step n={1}>
                <p>
                  In Claude, open Settings → Connectors and choose <strong className="text-fg-primary">Add custom connector</strong>.
                </p>
              </Step>
              <Step n={2}>
                <p>Name it “Jobak” and paste the server address.</p>
              </Step>
              <Step n={3}>
                <p>Press Connect, then sign in with your Jobak account.</p>
              </Step>
            </Steps>
          ) : (
            <p className="text-[13.5px] leading-relaxed text-fg-secondary">
              Claude on the web and on desktop connects from Anthropic&apos;s servers, which need a public HTTPS address,
              so it can&apos;t reach a Jobak running on your own machine. Use Claude Code or Cursor instead.
            </p>
          ))}

        {active === "claude-code" && (
          <Steps>
            <Step n={1}>
              <p>Run this in a terminal:</p>
              {snippets ? <CopyBlock text={snippets.claudeCode} label="the Claude Code command" /> : <NoAddressYet />}
              <p className="text-[12.5px] text-fg-tertiary">
                Add <code className="font-mono">-s user</code> after <code className="font-mono">add</code> to have it in every project.
              </p>
            </Step>
            <Step n={2}>
              {signIn ? (
                <p>
                  In a session, type <code className="font-mono text-fg-primary">/mcp</code>, choose jobak → Authenticate, and
                  sign in.
                </p>
              ) : (
                <p>Start a new session: the Jobak tools are there.</p>
              )}
            </Step>
          </Steps>
        )}

        {active === "cursor" && (
          <Steps>
            <Step n={1}>
              <p>
                Add this to <code className="font-mono text-fg-primary">~/.cursor/mcp.json</code>:
              </p>
              {snippets ? <CopyBlock text={snippets.cursor} label="the Cursor configuration" multiline /> : <NoAddressYet />}
            </Step>
            <Step n={2}>
              <p>Turn it on in Cursor&apos;s MCP settings{signIn ? ", then sign in with your Jobak account" : ""}.</p>
            </Step>
          </Steps>
        )}

        {active === "other" && (
          <p className="text-[13.5px] leading-relaxed text-fg-secondary">
            Any assistant that supports remote MCP servers over HTTP can use the same address
            {signIn ? ", and will ask you to sign in with your Jobak account the first time" : ""}.
          </p>
        )}
      </div>
    </div>
  );
}
