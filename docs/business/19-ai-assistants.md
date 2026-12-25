# 19. AI assistants

A member can use Jobak from inside the AI assistant they already work in, such as Claude, ChatGPT or Cursor. They add Jobak once and sign in with their Jobak account. After that the assistant can read their job matches, bookmark jobs, and read their preferences and saved CVs, then do the rest of the work in the conversation.

**Previous:** [18. Settings and account](18-settings-and-account.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-ai-assistants -->
```mermaid
flowchart TD
    add["Member adds Jobak to their assistant<br/>with the address jobak.net/api/mcp"]:::fe
    signin["Jobak sign-in opens once<br/>(the member's own account)"]:::ext
    ask["Member asks: 'my best remote matches,<br/>bookmark the top three'"]:::fe
    tools["The assistant calls Jobak's tools,<br/>as that member only"]:::logic
    data[("Their matches, bookmarks,<br/>preferences, saved CVs")]:::db
    answer["The assistant answers, compares,<br/>writes in the conversation"]:::fe
    none["No preferences yet: the assistant<br/>is told to finish onboarding in the app"]:::err

    add --> signin --> ask --> tools --> data --> answer
    tools -->|"no preferences"| none

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

## What the assistant can do

| The member asks for | What Jobak gives the assistant |
|---|---|
| their job matches | the best matches first, up to 50 at a time, with title, company, place, salary, score and link |
| a bookmark, or to remove one | the bookmark, saved straight away. It shows in **Saved** in the app |
| what they're looking for | their saved job preferences |
| their CV | the list of saved CVs, then the text of the one they pick |

With the CV and a job in hand, the assistant can write a cover letter or tailor the CV itself, in the conversation.

## Setting it up

1. Add Jobak in the assistant:
   - **Claude:** Settings → Connectors → Add custom connector, then paste `https://jobak.net/api/mcp`.
   - **Other assistants:** add an MCP server with the same address.
2. Sign in to Jobak when the assistant asks. This happens once per assistant.
3. Ask away.

Engineers will find the exact steps for each assistant in the [MCP server guide](../technical/features/mcp-server.md#connect-a-client).

## What stays in the app

- **Onboarding and preferences:** set them in the app first. The assistant can read them but not change them.
- **Uploading, saving and deleting CVs.**
- **Jobak's own writing tools** (cover letter, CV review, CV tailoring, email to HR), which run on the member's AI key.
- **Company research, finding jobs elsewhere and interview practice.** Their keys stay in the member's browser.

## Rules

- **Only the member's own data.** Every request runs as the signed-in member, and nothing in a request can name someone else.
- **A limit of 120 requests a minute.** It stops a runaway assistant, not a person.
- **When something fails**, the assistant gets the same short messages the app shows, never technical details.
- **Self-hosted copies** (`AUTH_ENABLED=false`) need no sign-in: every request is the owner. Keep such a copy off the open internet.

---

**For engineers:** [MCP server guide](../technical/features/mcp-server.md) · [design spec](../technical/design-records/specs/2026-12-24-mcp-server.md)
