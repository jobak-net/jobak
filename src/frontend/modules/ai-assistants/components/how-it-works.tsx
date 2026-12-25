import { Card, Section } from "@/frontend/shared/ui";

const EXAMPLES = [
  "Review my saved CV",
  "Write a cover letter for this job: …",
  "Tailor my CV to this posting",
  "Write an email to the recruiter at …",
];

/** The three steps, from adding Jobak to asking for something. */
export function HowItWorks({ signIn }: { signIn: boolean }) {
  const steps = [
    { title: "Add Jobak to your assistant", body: "Use the address below. Steps for each assistant follow." },
    ...(signIn ? [{ title: "Sign in with your Jobak account", body: "Once. Your assistant then acts as you, and only ever sees your own data." }] : []),
    { title: "Ask", body: EXAMPLES.map((e) => `“${e}”`).join(" · ") },
  ];
  return (
    <Section
      title="How it works"
      hint="Your assistant writes; Jobak gives it your data and its method. Nothing it writes is saved in Jobak."
    >
      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.title}>
            <Card padding="compact" className="h-full">
              <p className="font-mono text-[11px] text-fg-tertiary">{i + 1}</p>
              <p className="mt-1 text-[14px] font-medium text-fg-primary">{step.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-fg-tertiary">{step.body}</p>
            </Card>
          </li>
        ))}
      </ol>
    </Section>
  );
}
