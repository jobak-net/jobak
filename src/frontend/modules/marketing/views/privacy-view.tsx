import Link from "next/link";

import { PageIntro, PageShell } from "@/frontend/shared/components";

import { LegalProse, LegalSection, LegalUpdated } from "../components/legal-prose";

/**
 * The privacy policy.
 *
 * Written against what the code actually does, not from a template — every
 * claim here corresponds to something in the repository:
 *
 *  - accounts and sign-in                 Clerk; modules/auth, 017_clerk_auth.sql
 *  - the copy of email and name we keep   users table, synced by the webhook
 *  - deletion taking the data with it     ON DELETE CASCADE from users (014)
 *  - preferences, bookmarks, API keys     001_initial_schema.sql (keys encrypted)
 *  - the opt-in public profile            010_public_profiles.sql
 *  - referrals and what a referrer sees   019_referrals.sql, modules/referrals
 *  - the name and CVs kept for the tools  025_applicant_cvs.sql (5 per user)
 *  - saved answers for forms             037_applicant_saved_answers.sql (20 per user)
 *  - text sent to the member's AI         modules/integrations/ai (their key)
 *  - Apify, Steel, LiveKit in the browser job-collection/lib/token-store.ts,
 *                                         ai-tools/shared/lib/steel-key-store.ts,
 *                                         interview-prep/lib/livekit-settings.ts
 *  - jobs found with Apify, shared pool   job-collection/lib/contribution-request.ts,
 *                                         backend job-contributions module
 *                                         (jobs.contributed_by, 035)
 *  - feedback sent to the team's Telegram backend feedback module (notifier)
 *  - error reports to Sentry (EU)         shared/observability (scrubbing),
 *                                         instrumentation*.ts, sentry.*.config.ts
 *  - cookies and browser storage          Clerk; proxy/referral-capture.ts (jobak_ref,
 *                                         deleted by referrals/claim); the
 *                                         localStorage/sessionStorage keys of
 *                                         cookie-notice, dashboard shell, onboarding,
 *                                         the browser tools and research-cache.ts
 *
 * If any of those change, this page is part of the change. The 2026-12-27
 * additions (CVs, the AI tools, the browser tools, Telegram, AI assistants)
 * the 2026-12-30 one (Sentry) and the 2026-12-31 one (jobs found elsewhere
 * going into the shared pool) are a draft awaiting the owner's legal review:
 * see the pre-production checklist.
 */

export function PrivacyView() {
  return (
    <PageShell>
      <PageIntro
        eyebrow="Legal"
        title={
          <>
            Privacy
            <br />
            <span className="text-muted-foreground">policy.</span>
          </>
        }
        lead="What Jobak holds about you when you create an account and use it, who else handles it, and how to have it deleted."
      />

      <LegalUpdated date="31 December 2026" />

      <LegalProse>
        <LegalSection id="who-we-are" heading="Who we are">
          <p>
            Jobak is an AI-assisted job matching service, operated from Egypt and
            reachable at{" "}
            <a
              href="mailto:hello@jobak.net"
              className="text-accent-text underline underline-offset-2"
            >
              hello@jobak.net
            </a>
            . For anything in this policy — including a request to delete your
            data — that address reaches a person.
          </p>
        </LegalSection>

        <LegalSection id="what-we-collect" heading="What we collect">
          <p>When you create an account:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-foreground">
                Your email address and name
              </strong>{" "}
              — held by Clerk, which runs sign-in for us, and copied to our own
              database so your settings and matches can be attached to you.
            </li>
            <li>
              <strong className="text-foreground">How you sign in</strong> — a
              password, or the social account you chose. Passwords are handled
              entirely by Clerk; we never see or store them.
            </li>
          </ul>
          <p>As you use Jobak, anything you choose to add is stored against your account:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-foreground">Your job preferences</strong>{" "}
              — the fields, titles, countries and ways of working you want
              matches for.
            </li>
            <li>
              <strong className="text-foreground">Matches and bookmarks</strong>{" "}
              — the jobs scored for you, and the ones you saved.
            </li>
            <li>
              <strong className="text-foreground">API keys you connect</strong>{" "}
              — for the AI provider that ranks your matches and runs the AI
              tools. These are stored encrypted and only decrypted to make the
              requests you asked for.
            </li>
            <li>
              <strong className="text-foreground">
                The name and CVs you apply with
              </strong>{" "}
              — so the AI tools don&apos;t ask for them every time. A CV is
              read in your browser and only its text is sent to us; we keep the
              five you used most recently, and you can delete any of them. The
              same goes for the saved answers you keep for application forms,
              such as your expected salary or notice period: up to twenty, edited
              on the Application questions page, and sent only to your own AI
              with the questions you ask it to answer.
            </li>
            <li>
              <strong className="text-foreground">Who referred you</strong> — if
              you signed up through a friend&apos;s link, we record that, and they
              see your first name and last initial in their list of referrals.
              Never your email.
            </li>
            <li>
              <strong className="text-foreground">A public profile</strong> — only
              if you turn it on. It is off by default, and turning it off removes
              it from the talent directory.
            </li>
          </ul>
        </LegalSection>

        <LegalSection id="automatically" heading="What is collected automatically">
          <p>
            Signing in uses cookies. Clerk sets them to keep you signed in and to
            recognise your session securely; they are needed for an account to
            work at all. Clerk also processes your IP address and browser details
            to protect sign-in from abuse.
          </p>
          <p>
            When something breaks, an error report is sent to Sentry so we can
            fix it: what went wrong, the page and browser it happened in, and
            your account id if you were signed in. Reports never include what
            you typed or uploaded, your search terms, your cookies or your IP
            address.
          </p>
          <p>
            We do not use analytics, advertising or tracking cookies. Every
            cookie we set is listed{" "}
            <a href="#cookies" className="text-accent-text underline underline-offset-2">
              below
            </a>
            .
          </p>
        </LegalSection>

        <LegalSection id="cookies" heading="Cookies and browser storage">
          <p>Jobak sets two kinds of cookie, both needed for something you asked for:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-foreground">Signing in.</strong> Clerk&apos;s
              cookies (names such as <code>__session</code> and{" "}
              <code>__client_uat</code>) keep you signed in. Without them an
              account can&apos;t work.
            </li>
            <li>
              <strong className="text-foreground">Referrals.</strong>{" "}
              <code>jobak_ref</code> is set only when you open a friend&apos;s
              referral link to the sign-up page. It holds their referral code
              so they are credited when you create your account, and it is
              deleted once that is done, or after 30 days.
            </li>
          </ul>
          <p>
            There are no analytics, advertising or third-party tracking
            cookies, so there is nothing to opt out of.
          </p>
          <p>
            Some settings are kept in your browser&apos;s own storage instead.
            They stay on your device and are not sent to us: that you dismissed
            the cookie notice, whether the dashboard sidebar is collapsed, your
            onboarding answers until you finish, the keys for the tools that
            run in your browser (sent only to that service), and company
            research results for as long as the tab is open.
          </p>
          <p>
            You can clear cookies and site data in your browser&apos;s
            settings at any time. Clearing the sign-in cookies signs you out.
          </p>
        </LegalSection>

        <LegalSection id="jobs" heading="The job listings">
          <p>
            The{" "}
            <Link href="/jobs" className="text-accent-text underline underline-offset-2">
              jobs board
            </Link>{" "}
            is public and needs no account. Browsing it while signed out stores
            nothing about you.
          </p>
          <p>
            The listings themselves are collected from public sources — job
            boards and companies&apos; own career pages — and each one links back
            to where it was published. If you are an employer and would rather a
            listing were not shown here, email us and it will be removed.
          </p>
        </LegalSection>

        <LegalSection id="browser-tools" heading="Tools that run in your browser">
          <p>
            Three features use an account you hold with another service, and
            run entirely in your browser:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-foreground">Finding jobs elsewhere</strong>{" "}
              uses your Apify account to search other job sites. The search
              runs from your browser, and the jobs it finds are added to
              Jobak&apos;s shared job pool, so other members see them too.
              With them go the job title and country you searched for (not the
              city). Your name is never shown with them. We keep a record of
              which account added each job, only so we can remove them if
              that&apos;s ever needed; deleting your account removes that link
              and leaves the jobs.
            </li>
            <li>
              <strong className="text-foreground">Company research</strong> uses
              your Steel account to read a company&apos;s public website.
            </li>
            <li>
              <strong className="text-foreground">Interview practice</strong>{" "}
              uses your LiveKit project. Your voice, and the role, company, job
              description and name you enter, go to that project.
            </li>
          </ul>
          <p>
            The keys for these services are kept in your browser and sent only
            to that service. They never reach our servers, and apart from the
            jobs above, we can&apos;t see what you do with them. What those services do with your data is
            covered by your own agreement with them.
          </p>
        </LegalSection>

        <LegalSection id="why" heading="Why we are allowed to hold it">
          <p>
            To provide the account you asked for. Your email, preferences, keys
            and saved CVs are what Jobak needs to find and rank jobs for you, and they are
            used for that and nothing else. A public profile is held on your
            consent, which you withdraw by turning it off.
          </p>
        </LegalSection>

        <LegalSection id="sharing" heading="Who else sees it">
          <p>We do not sell your data, and we do not share it for advertising.</p>
          <p>Five services process it on our behalf:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-foreground">Clerk</strong> — runs sign-in
              and accounts, and sends account emails such as verification codes.
            </li>
            <li>
              <strong className="text-foreground">Supabase</strong> — hosts the
              database your preferences and matches are stored in.
            </li>
            <li>
              <strong className="text-foreground">Vercel</strong> — runs the
              website itself.
            </li>
            <li>
              <strong className="text-foreground">Telegram</strong> — delivers
              feedback you send through the site to our team&apos;s chat: its
              category, message, the page it was sent from, and your email if
              you gave one.
            </li>
            <li>
              <strong className="text-foreground">Sentry</strong> — records
              errors so we can fix them, as described above. Its data is stored
              in the European Union.
            </li>
          </ul>
          <p>
            When you connect an AI provider&apos;s key, what a request needs is
            sent to that provider under your key, as you asked: the jobs being
            ranked and the titles you want, and when you use an AI tool, the CV
            and job details you gave it, and your saved answers for application
            questions. Each service is bound to use the data
            only to provide that service. We will also disclose data where the
            law requires it.
          </p>
          <p>
            If you connect an AI assistant to Jobak (see the{" "}
            <Link href="/dashboard/mcp" className="text-accent-text underline underline-offset-2">
              MCP page
            </Link>
            ), it can read your preferences, matches, saved CVs and saved answers, and bookmark
            jobs or refresh your matches for you, after you sign in to approve
            it. Your agreement
            with that assistant covers what it does with them.
          </p>
        </LegalSection>

        <LegalSection id="how-long" heading="How long we keep it">
          <p>
            For as long as your account exists. Deleting it removes your
            preferences, matches, keys, saved CVs and answers, and profile from our database. Feedback
            you sent through the site is kept, with nothing left linking it to
            you.
          </p>
        </LegalSection>

        <LegalSection id="your-rights" heading="Your rights">
          <p>
            You can ask us to show you what we hold about you, correct it, delete
            it, or send it to you in a portable form. Email{" "}
            <a
              href="mailto:hello@jobak.net"
              className="text-accent-text underline underline-offset-2"
            >
              hello@jobak.net
            </a>{" "}
            and we will act within 30 days.
          </p>
        </LegalSection>

        <LegalSection id="security" heading="Security">
          <p>
            The site is served over HTTPS, the database is reachable only by the
            application over an encrypted connection, and API keys are encrypted
            before they are stored. Passwords never reach us at all.
          </p>
          <p>
            No system is perfectly secure. If something does go wrong in a way
            that affects you, we will tell you rather than hope you do not
            notice.
          </p>
        </LegalSection>

        <LegalSection id="changes" heading="Changes to this policy">
          <p>
            Jobak is still being built, so this policy will change as it grows.
            The date at the top always reflects the current version, and
            material changes will be emailed to account holders before they take
            effect.
          </p>
        </LegalSection>
      </LegalProse>
    </PageShell>
  );
}
