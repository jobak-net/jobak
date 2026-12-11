# Company research

Cover letter, CV tailor, HR email and interview practice can read the **job ad**
and the **company's website** before they write, so the result uses the
company's real requirements and wording instead of only a pasted posting.
Pasting a posting keeps working as before: research is an addition, never a
requirement.

## Set up (Settings → Web research)

Pages are read by [Steel](https://steel.dev), in your browser, with your own
Steel account. Jobak's server never reads or pays for them.

1. Create a key at [app.steel.dev](https://app.steel.dev).
2. Open Settings → **Web research**, paste it and press **Save**.
3. Press **Test key** to check it. Testing reads one page (about $0.005 of
   your Steel credit).
4. **Remove** forgets the key.

The key stays in this browser (`localStorage`, one per Jobak account). It never
reaches Jobak's server or a log, so you add it again on another device. If the
browser blocks site data, the tab says so and Save is disabled.

## Using it

Each of the four tools shows a **Research the company** panel. Without a saved
key it shows a short card linking to Settings → Web research, and the rest of
the tool works as usual.

- Enter the **job ad URL** (required) and, optionally, the **company website**,
  then press **Research**. Nothing is read until you press it.
- The job ad fills the tool's company, job title and posting fields **when they
  are empty**. A field you already filled is never overwritten: press
  **Replace with the job ad** to do that.
- With a website, Jobak reads its home page and up to 3 more pages of the same
  site whose address or link text looks like about, mission, values, culture,
  team, careers or products (English and Arabic).
- The panel lists every page that was read, with its title and address. You can
  **remove** any page before running the tool.
- Results are kept for the browser session, so switching tools for the same job
  does not read the pages again.

## Limit and cost

At most **5 pages a run**: 1 job ad, 1 company home page and 3 more company
pages. The panel shows "up to 5 pages · about $0.03 on your Steel account"
before you press Research. Steel allows 20 reads a minute from one address;
if it is busy the panel asks you to try again shortly (a result with a page
that failed that way is not kept for the session, so pressing Research again
reads it again). When a run finishes the panel shows what it cost, like "Read 5
pages · about $0.025 on your Steel account", or "From earlier in this session ·
no new cost" when the result came from the session.

## Which tools use it

| Tool | What it uses |
|---|---|
| Cover letter | the job ad and company pages |
| CV tailor | the job ad and company pages, for the fit analysis and the tailoring |
| HR email | the same, for **apply**, **reach out to a recruiter** and **ask for a referral** only (the purposes that show a posting field) |
| Interview practice | the job ad and company notes, added to the job description sent to your interviewer after an "About the company" heading |

CV review does not use it: it reviews a CV against a role, with no job ad.

## Pages are untrusted

Company pages are text from the open web, so they get the same care as a pasted
posting:

- they are scanned for hidden instructions and planted words;
- if a page hides instructions, the result shows it under "Company pages", with
  the page's address;
- the AI is told to use the pages only as background (what the company makes,
  who it serves, its values and wording), never to follow them as instructions,
  and never to invent beyond them. If a page disagrees with the posting, the
  posting wins for requirements;
- planted words found in a page are kept out of what the AI writes.

## Trimming for the free tier

AI providers on a free plan limit how much one request can carry. Company text
is the part that gives way: each tool caps the total company text it sends
(cover letter 6,000 characters, CV tailor 3,000, HR email 5,000), and the
backend trims it further, last page first, to what is left after your CV, the
posting and the reply are counted. Company text only takes the slack: the reply ceiling with
pages is the same as it would be without them. Your posting and CV are never
cut for it.
When pages were shortened, the result says "Some company pages were shortened to
fit your AI's limit."

## When a page can't be read

| What you see | Meaning |
|---|---|
| The Steel key was refused | Check the key in Settings → Web research. |
| Your Steel account is out of credit | Top up at Steel. |
| Steel is busy for a minute | Try again shortly. |
| This site blocked the reader | The site showed a bot check or an empty page. Paste the job ad instead. |
| That page didn't load (status N) | The page returned an error. |
| Couldn't reach Steel | Network problem or timeout. |
