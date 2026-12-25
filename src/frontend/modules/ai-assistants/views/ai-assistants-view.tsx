"use client";

import { PageHeader } from "@/frontend/shared/ui";
import type { AiAssistantsInfo } from "@/shared/contracts/ai-assistants";

import { ConnectSteps } from "../components/connect-steps";
import { GoodToKnow } from "../components/good-to-know";
import { HowItWorks } from "../components/how-it-works";
import { ServerAddress } from "../components/server-address";
import { ToolList } from "../components/tool-list";
import { useMcpAddress } from "../hooks/use-mcp-address";

/**
 * /dashboard/ai-assistants: what Jobak's MCP server is, how to connect an
 * assistant to it, and what the assistant can then do.
 */
export function AiAssistantsView({ info }: { info: AiAssistantsInfo }) {
  const address = useMcpAddress(info);
  return (
    <div className="space-y-10">
      <PageHeader
        title="AI assistants"
        description="Use Jobak from Claude, ChatGPT, Cursor and other AI assistants, with your saved CVs and preferences and Jobak's writing methods."
      />
      <HowItWorks signIn={info.signIn} />
      <ServerAddress address={address} signIn={info.signIn} />
      <ConnectSteps address={address} signIn={info.signIn} />
      <ToolList tools={info.tools} signIn={info.signIn} />
      <GoodToKnow />
    </div>
  );
}
