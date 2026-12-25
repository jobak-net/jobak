import { Chip, Section } from "@/frontend/shared/ui";
import type { AiAssistantTool } from "@/shared/contracts/ai-assistants";

import { groupTools } from "../lib/connect";
import { toolSummary } from "../lib/examples";

/**
 * What the assistant can use, from the server's own tool list, one column per
 * group. Plain rows, not cards: it's a reference list. The tool's name stays
 * visible, quietly, because assistants show it when they call one.
 */
export function ToolList({ tools, signIn }: { tools: AiAssistantTool[]; signIn: boolean }) {
  return (
    <Section title="What your assistant can use" hint="It picks these by itself when you ask for something.">
      <div className="grid gap-x-10 gap-y-8 md:grid-cols-3">
        {groupTools(tools).map((group) => (
          <div key={group.group}>
            <h3 className="border-b border-border-standard pb-2 text-[13px] font-medium text-fg-secondary">{group.label}</h3>
            <ul className="divide-y divide-border-subtle">
              {group.tools.map((tool) => (
                <li key={tool.name} className="py-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-[14px] text-fg-primary">{tool.title}</p>
                    {!tool.readOnly && <Chip>Can change your data</Chip>}
                  </div>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-fg-tertiary">{toolSummary(tool)}</p>
                  <code className="mt-1 block font-mono text-[11.5px] text-fg-quaternary">{tool.name}</code>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {signIn && (
        <p className="mt-6 text-[12.5px] text-fg-tertiary">
          Your assistant may also offer Clerk&apos;s <code className="font-mono">submit_feedback</code>, which reports a
          problem with the connection.
        </p>
      )}
    </Section>
  );
}
