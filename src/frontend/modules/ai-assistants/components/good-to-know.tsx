import { Lock, MonitorSmartphone, Unplug } from "lucide-react";

const FACTS = [
  { icon: Lock, title: "Only your data", body: "Your assistant acts as you and never sees anyone else's CVs or preferences." },
  {
    icon: MonitorSmartphone,
    title: "Some tools stay here",
    body: "Interview practice, finding jobs elsewhere and company research run in the web app: their keys never leave your browser.",
  },
  { icon: Unplug, title: "Disconnect any time", body: "Remove Jobak from your assistant's settings, and it loses access." },
];

/** Three facts about what the assistant can and can't reach, in one quiet row. */
export function GoodToKnow() {
  return (
    <section aria-label="Good to know" className="grid gap-6 border-t border-border-subtle pt-8 sm:grid-cols-3">
      {FACTS.map(({ icon: Icon, title, body }) => (
        <div key={title} className="flex gap-3">
          <Icon className="mt-0.5 size-4 shrink-0 text-fg-tertiary" aria-hidden />
          <div>
            <h3 className="text-[13px] font-medium text-fg-secondary">{title}</h3>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-fg-tertiary">{body}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
