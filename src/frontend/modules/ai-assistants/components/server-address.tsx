import { CopyButton } from "./copy-button";

/** The address with a break opportunity after each slash, so a narrow screen wraps it at a slash, never mid-word. */
function BreakableUrl({ url }: { url: string }) {
  const parts = url.split(/(?<=\/)/);
  return parts.map((part, i) => (
    <span key={i}>
      {part}
      {i < parts.length - 1 && <wbr />}
    </span>
  ));
}

/**
 * The address to paste into an assistant: the page's primary action. With
 * auth on and no `MCP_RESOURCE_URL`, the server isn't set up for assistants
 * yet; in local mode the address appears once the page knows the browser's
 * origin.
 */
export function ServerAddress({ address, signIn }: { address: string | null; signIn: boolean }) {
  return (
    <div>
      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-fg-primary">Server address</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-fg-tertiary">
        Paste it where your assistant asks for an MCP server or a custom connector.
      </p>
      <div className="mt-3 flex min-h-13 max-w-3xl items-center gap-3 rounded-xl border border-border-standard bg-black/30 py-1.5 pr-1.5 pl-4">
        {address ? (
          <>
            <code className="min-w-0 flex-1 font-mono text-[13px] text-fg-primary select-all break-words sm:text-[14px]">
              <BreakableUrl url={address} />
            </code>
            <CopyButton text={address} label="the address" tone="accent" />
          </>
        ) : signIn ? (
          <p className="text-[13px] text-fg-secondary">
            Not set up on this server yet. The server&apos;s <code className="font-mono">MCP_RESOURCE_URL</code> isn&apos;t set.
          </p>
        ) : (
          <p className="text-[13px] text-fg-tertiary">Working out the address…</p>
        )}
      </div>
    </div>
  );
}
