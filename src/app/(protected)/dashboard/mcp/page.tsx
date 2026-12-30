import type { Metadata } from "next";

import { AiAssistantsView } from "@/frontend/modules/ai-assistants";
import { loadAiAssistantsPage } from "@/frontend/modules/ai-assistants/server";

export const metadata: Metadata = { title: "MCP" };

export default async function McpPage() {
  const info = await loadAiAssistantsPage();
  return <AiAssistantsView info={info} />;
}
