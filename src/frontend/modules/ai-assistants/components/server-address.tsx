import { Section } from "@/frontend/shared/ui";

import { CopyBlock } from "./copy-button";

/**
 * The address to paste into an assistant. With auth on and no
 * `MCP_RESOURCE_URL`, the server isn't set up for assistants yet; in local
 * mode the address appears once the page knows the browser's origin.
 */
export function ServerAddress({ address, signIn }: { address: string | null; signIn: boolean }) {
  return (
    <Section title="The address" hint="Paste it where your assistant asks for an MCP server or a custom connector.">
      {address ? (
        <CopyBlock text={address} label="the address" />
      ) : signIn ? (
        <p className="text-[13px] text-fg-secondary">
          Not set up on this server yet. The server&apos;s <code className="font-mono">MCP_RESOURCE_URL</code> isn&apos;t set.
        </p>
      ) : (
        <p className="text-[13px] text-fg-tertiary">Working out the address…</p>
      )}
    </Section>
  );
}
