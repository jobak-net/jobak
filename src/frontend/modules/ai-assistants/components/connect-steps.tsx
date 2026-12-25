import { Card, Section } from "@/frontend/shared/ui";

import { connectSnippets } from "../lib/connect";
import { CopyBlock } from "./copy-button";

function Client({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <Card padding="compact">
      <h3 className="text-[14px] font-medium text-fg-primary">{name}</h3>
      <div className="mt-2 space-y-3 text-[13px] leading-relaxed text-fg-secondary">{children}</div>
    </Card>
  );
}

function NoAddressYet() {
  return <p className="text-fg-tertiary">Shown here once the address is available.</p>;
}

/** Steps for each assistant, with the real address in every command. */
export function ConnectSteps({ address, signIn }: { address: string | null; signIn: boolean }) {
  const snippets = connectSnippets(address);
  return (
    <Section title="Connect your assistant">
      <div className="grid gap-3">
        <Client name="Claude (web and desktop)">
          {signIn ? (
            <p>
              Settings → Connectors → <strong>Add custom connector</strong>. Name it “Jobak”, paste the address, press
              Connect, then sign in with your Jobak account.
            </p>
          ) : (
            <p>
              Claude&apos;s connectors connect from Anthropic&apos;s servers and need a public HTTPS address, so they
              can&apos;t reach a Jobak running on your own machine. Use Claude Code or Cursor below instead.
            </p>
          )}
        </Client>
        <Client name="Claude Code">
          <p>Run this in a terminal:</p>
          {snippets ? <CopyBlock text={snippets.claudeCode} label="the Claude Code command" /> : <NoAddressYet />}
          <p>
            {signIn ? (
              <>
                Then type <code className="font-mono">/mcp</code>, choose <strong>jobak</strong> → Authenticate, and
                sign in.
              </>
            ) : (
              <>Then start a new session: the Jobak tools are there.</>
            )}{" "}
            Add <code className="font-mono">-s user</code> after <code className="font-mono">add</code> to have it in
            every project.
          </p>
        </Client>
        <Client name="Cursor">
          <p>
            Add this to <code className="font-mono">~/.cursor/mcp.json</code>:
          </p>
          {snippets ? (
            <CopyBlock text={snippets.cursor} label="the Cursor configuration" multiline />
          ) : (
            <NoAddressYet />
          )}
          <p>
            Then turn it on in Cursor&apos;s MCP settings{signIn ? " and sign in with your Jobak account" : ""}.
          </p>
        </Client>
        <Client name="Other assistants">
          <p>
            Any assistant that supports remote MCP servers over HTTP{signIn ? ", with OAuth sign-in," : ""} can use
            the same address.
          </p>
        </Client>
      </div>
    </Section>
  );
}
