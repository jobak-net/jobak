# 04. Connecting an AI provider

Jobak's writing tools run on the member's own AI account. This flow is how they connect one, right after their job preferences, or later from Settings.

**Previous:** [03. Job preferences](03-job-preferences.md) · **Next:** [05. Job matches](05-job-matches.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-connect-ai -->
```mermaid
flowchart TD
    prep["The setup screen<br/>real numbers from Jobak's job pool"]:::logic
    pick["Choose a provider<br/>Groq · Gemini (free tiers) · OpenAI · Claude"]:::fe
    get["Get a key on the provider's site<br/>(link and steps shown)"]:::ext
    paste["Paste the key"]:::fe
    shape{"Looks like a key<br/>for that provider?"}:::logic
    ask["Jobak asks the provider<br/>whether the key works<br/>(costs nothing)"]:::ext
    refused["Refused: stays on the step,<br/>the reason under the field"]:::err
    store[("Key stored encrypted")]:::db
    done(["Connected → dashboard,<br/>AI tools unlocked"]):::fe

    prep --> pick --> get --> paste --> shape
    shape -->|"no"| refused
    shape -->|"yes"| ask
    ask -->|"refused"| refused
    ask -->|"works"| store --> done

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

## The setup screen

Between the job questions and the AI step, Jobak shows three numbers, each a real query against the jobs it has collected:

1. **Your preferences:** how many titles, which countries, which work modes.
2. **Your search as a funnel:** all active jobs → those matching a title → in your locations → in a work mode you accept.
3. **Where the jobs come from:** how many sources Jobak collects from, which of them have jobs for this search, and when the newest one arrived.

A number that can't be computed is shown as skipped. The setup carries on either way.

## The providers

| Provider | Pricing as shown | Notes |
|---|---|---|
| **Groq** | Free tier | recommended, "the quickest way to get started" |
| **Google Gemini** | Free tier | through Google AI Studio |
| **OpenAI** | Pay as you go | billed to their OpenAI account |
| **Claude** (Anthropic) | Pay as you go | billed to their Anthropic account |

A member can connect **several** providers, pick which one is preferred, and choose the **model** each one uses from a short list Jobak keeps current. When a model is retired, Jobak falls back to that provider's default.

## Rules

- **Checked before it's kept.** A key is tested with the provider first, using a free call. A refused key is never stored.
- **Encrypted, and never shown again.** The key is encrypted before it's written. It never comes back to the browser and never appears in a log. Settings shows only which providers are connected.
- **Removable any time** from Settings → AI.
- **Each tool asks which key to use.** When a member has more than one, the tool shows their keys with the model each runs, the preferred one selected.

## When something goes wrong

| What the person sees | Meaning |
|---|---|
| The key format is wrong | it doesn't look like that provider's key; nothing was sent |
| The provider refused the key | wrong, revoked or without access |
| An AI tool says no AI is connected | the key was removed, or can no longer be read |
| The provider is busy / over its limit | the provider's own rate limit. Jobak waits and retries once when the provider names a short wait |

---

**For engineers:** [AI providers](../technical/backend/ai-providers.md) · [call chain C4](../technical/backend/call-chains.md#c4-connecting-an-ai-key) · [data flow E3](../technical/system/data-flow.md#e3-ai-provider-keys)
