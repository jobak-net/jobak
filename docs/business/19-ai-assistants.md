# 19. AI assistants

A member can use Jobak from inside the AI assistant they already work in, such as Claude, ChatGPT or Cursor. The **MCP** page in the dashboard shows them how: the address, the steps for each assistant, an example of what the assistant does with Jobak, and what it can use. They add Jobak once and sign in with their Jobak account. After that they ask for a cover letter, a CV review, a tailored CV, an email to HR or answers to a form's questions, and the assistant writes it in the conversation, following Jobak's own method with their saved CV and preferences. It can also read and bookmark their job matches.

**Previous:** [18. Settings and account](18-settings-and-account.md) · **Next:** [20. Application questions](20-application-questions.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-ai-assistants -->
```mermaid
flowchart TD
    page["Member opens MCP<br/>in the dashboard"]:::fe
    add["Member adds Jobak to their assistant<br/>with the address from the page"]:::fe
    signin["Jobak sign-in opens once<br/>(the member's own account)"]:::ext
    ask["Member asks: 'write a cover letter<br/>for this job'"]:::fe
    method["The assistant takes Jobak's method<br/>for that piece of writing"]:::logic
    tools["…and the member's saved CV<br/>and preferences, as that member only"]:::logic
    data[("Their saved CVs, preferences,<br/>matches, bookmarks")]:::db
    answer["The assistant writes it<br/>in the conversation"]:::fe
    nocv["No CV saved: the assistant<br/>asks the member for one"]:::err

    page --> add --> signin --> ask --> method --> tools --> data --> answer
    tools -->|"no CV saved"| nocv

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

## What the assistant can do

| The member asks for | What Jobak gives the assistant |
|---|---|
| a cover letter, a CV review, a tailored CV, an email to HR or answers to a form's questions | Jobak's method for that piece of writing, the same one the web app's AI tools follow, and a reminder to use the saved CV instead of asking for an upload |
| their job matches | the best matches first, up to 50 at a time, with title, company, place, salary, score and link |
| a bookmark, or to remove one | the bookmark, saved straight away. It shows in **Saved** in the app |
| what they're looking for | their saved job preferences |
| their CV | the list of saved CVs, then the text of the one they pick |
| their saved answers | the facts they keep for forms, such as expected salary or notice period |

The assistant writes with its own AI, so the member's AI key in Jobak isn't used, and nothing it writes is saved in Jobak.

## Setting it up

The **MCP** page (dashboard sidebar, under AI tools) has the address with a Copy button and ready-to-copy steps for Claude, Claude Code and Cursor. In short:

1. Add Jobak in the assistant:
   - **Claude:** Settings → Connectors → Add custom connector, then paste `https://jobak.net/api/mcp`.
   - **Other assistants:** add an MCP server with the same address.
2. Sign in to Jobak when the assistant asks. This happens once per assistant.
3. Ask away.

Engineers will find the exact steps for each assistant in the [MCP server guide](../technical/features/mcp-server.md#connect-a-client).

## What stays in the app

- **Onboarding and preferences:** set them in the app first. The assistant can read them but not change them.
- **Uploading, saving and deleting CVs.**
- **Running Jobak's writing tools on the member's AI key.** From an assistant, the assistant writes with Jobak's method instead.
- **Company research, finding jobs elsewhere and interview practice.** Their keys stay in the member's browser.

## Rules

- **Only the member's own data.** Every request runs as the signed-in member, and nothing in a request can name someone else.
- **A limit of 120 requests a minute.** It stops a runaway assistant, not a person.
- **When something fails**, the assistant gets the same short messages the app shows, never technical details.
- **Self-hosted copies** (`AUTH_ENABLED=false`) need no sign-in: every request is the owner. Keep such a copy off the open internet. Claude's web and desktop connectors can't reach a copy on the owner's own machine; the page says so and points to Claude Code or Cursor.

---

**For engineers:** [MCP server guide](../technical/features/mcp-server.md) · [design spec](../technical/design-records/specs/2026-12-24-mcp-server.md) · [skill tools and guide page](../technical/design-records/specs/2026-12-25-mcp-skills-and-guide.md)
