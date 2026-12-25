import { Section } from "@/frontend/shared/ui";

/** What the assistant can and can't reach. */
export function GoodToKnow() {
  return (
    <Section title="Good to know">
      <ul className="list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-fg-secondary">
        <li>Your assistant only ever sees your own data.</li>
        <li>
          Interview practice, finding jobs elsewhere and company research stay in the web app: their keys never leave
          your browser.
        </li>
        <li>You can disconnect Jobak at any time from your assistant&apos;s settings.</li>
      </ul>
    </Section>
  );
}
