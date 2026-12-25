"use client";

import { PageHeader } from "@/frontend/shared/ui";
import type { AiAssistantsInfo } from "@/shared/contracts/ai-assistants";

import { ConnectSteps } from "../components/connect-steps";
import { ExampleExchange } from "../components/example-exchange";
import { GoodToKnow } from "../components/good-to-know";
import { ServerAddress } from "../components/server-address";
import { ToolList } from "../components/tool-list";
import { useMcpAddress } from "../hooks/use-mcp-address";

/**
 * /dashboard/mcp: the server address first (the one thing to take away), then
 * how to add it to each assistant beside what the assistant then does, then
 * what it can use.
 */
export function AiAssistantsView({ info }: { info: AiAssistantsInfo }) {
  const address = useMcpAddress(info);
  return (
    <div className="space-y-12">
      <PageHeader
        className="mb-12 [&_p]:max-w-[68ch]"
        title="MCP"
        description="MCP is how AI assistants connect to apps. Connect Jobak to Claude, Cursor or another assistant, and it can read your saved CVs and preferences and write with Jobak's own methods."
      />
      <div className="space-y-10">
        <ServerAddress address={address} signIn={info.signIn} />
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
          <ConnectSteps address={address} signIn={info.signIn} />
          <ExampleExchange tools={info.tools} />
        </div>
      </div>
      <ToolList tools={info.tools} signIn={info.signIn} />
      <GoodToKnow />
    </div>
  );
}
