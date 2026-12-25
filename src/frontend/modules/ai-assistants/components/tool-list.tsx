import { Card, Chip, Section } from "@/frontend/shared/ui";
import type { AiAssistantTool } from "@/shared/contracts/ai-assistants";

import { groupTools } from "../lib/connect";

/** What the assistant can do, from the server's own tool list, by group. */
export function ToolList({ tools, signIn }: { tools: AiAssistantTool[]; signIn: boolean }) {
  return (
    <Section title="What your assistant can do" hint="Your assistant picks these by itself when you ask for something.">
      <div className="grid gap-5">
        {groupTools(tools).map((group) => (
          <div key={group.group}>
            <h3 className="text-[13px] font-medium text-fg-secondary">{group.label}</h3>
            <ul className="mt-2 grid gap-2">
              {group.tools.map((tool) => (
                <li key={tool.name}>
                  <Card padding="compact">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14px] font-medium text-fg-primary">{tool.title}</p>
                      <code className="font-mono text-[11.5px] text-fg-tertiary">{tool.name}</code>
                      {!tool.readOnly && <Chip>Can change your data</Chip>}
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-fg-tertiary">{tool.description}</p>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {signIn && (
        <p className="mt-4 text-[12.5px] text-fg-tertiary">
          Your assistant may also offer Clerk&apos;s <code className="font-mono">submit_feedback</code>, which reports
          a problem with the connection.
        </p>
      )}
    </Section>
  );
}
