# PromptToInvoice

**PromptToInvoice** turns plain-English work descriptions into structured, editable invoices — then lets you refine them in a conversational assistant.

> Demo: _[add deployed URL here]_  
> Screenshots: _[add hero / editor / chat captures under `docs/` and link them here]_

---

## What it does

Describe the work (“10 hours of consulting for Acme Corp at $120/hour, due in 30 days”) and the app:

1. Calls an LLM through **OpenRouter** with a strict JSON schema
2. Validates the result with **Zod**
3. Grounds numbers and party fields against the prompt (so invented rates / emails / notes are stripped or rejected)
4. Saves the invoice in **Supabase/Postgres** under a guest browser session
5. Lets you edit by chat or with a form, export PDF, and (optionally) drive the same capabilities from an **MCP** client

No account required for the web UI — ownership is a httpOnly guest cookie.

---

## Features

- **Prompt → invoice** create flow with clarifying follow-ups when details are missing
- **Conversational edits** (“make it due in 14 days”, “switch to EUR”, “add 10% tax”)
- **Manual editor** for precise field control
- **PDF download** via `@react-pdf/renderer`
- **Server-computed totals** (Decimal.js) returned on API/MCP responses
- **Safety stack**: schema validation, retry, injection-resistant policy, contextual numeric grounding, rate limits, revision concurrency, guest ownership
- **MCP server** (`/api/mcp`) with bearer-token auth for create / list / get / update tools
- **Eval harness** (`npm run eval`) with ~20 gold prompts including injection and invented-number cases

---

## Architecture

```mermaid
flowchart LR
  subgraph clients [Clients]
    Web[Next.js UI]
    MCPClient[MCP host / Inspector]
  end

  subgraph next [Next.js App Router]
    API["/api/invoices"]
    MCP["/api/mcp Streamable HTTP"]
    AI[aiInvoice + Zod + grounding]
    Svc[invoice-service]
  end

  subgraph external [External]
    OR[OpenRouter LLM]
    SB[(Supabase Postgres)]
  end

  Web --> API
  MCPClient -->|Bearer MCP_API_TOKEN| MCP
  API --> Svc
  MCP --> Svc
  Svc --> AI
  AI --> OR
  Svc --> SB
```

| Layer | Role |
| --- | --- |
| `components/` | Client UI (chat, editor, preview, PDF) |
| `app/api/invoices` | Same-origin REST for the browser guest session |
| `app/api/mcp` | Stateless MCP Streamable HTTP tools |
| `lib/ai-core.ts` | Provider call, schema parse, retry |
| `lib/ai-safety.ts` | Grounding, injection heuristics, safe edit merge |
| `lib/invoice.ts` | Zod schemas + Decimal totals |
| `lib/invoice-service.ts` | Persist/load with server-side totals |
| `supabase/schema.sql` | Tables, RLS lockdown, atomic rate-limit RPC |

---

## How AI safety works (honestly)

| Control | What it actually does |
| --- | --- |
| **Schema-validated output** | OpenRouter is asked for strict `json_schema`; the server re-validates with Zod (`invoiceSchema`) before save. |
| **Retry** | One corrective retry if JSON/schema/edit detection fails. |
| **Injection handling** | System policy treats user text as data; `enforceGrounding` strips party fields / notes that are not literally in the prompt; invented line items throw. This is defense-in-depth, not a formal jailbreak proof. |
| **Numeric grounding** | Quantities, rates, tax, and discount must appear in **field-appropriate context** (e.g. `$120/hour` for a rate) or already exist on the previous invoice. A due-day `30` cannot ground a `$30` rate. |
| **Rate limiting** | Supabase RPC `consume_rate_limit` — fail-closed. Web uses IP + guest hash; MCP reuses the same RPC with token-derived keys. |
| **Revision concurrency** | Optimistic `revision` checks on PATCH / `update_invoice` → HTTP 409 on conflict. |
| **Guest ownership** | Web: random httpOnly cookie → SHA-256 `owner_hash`. MCP: SHA-256 of the bearer token. Rows are filtered by `owner_hash`. |
| **RLS** | Enabled on `invoices` / `rate_limits` with **no policies** and grants revoked from `anon`/`authenticated`. Access is only via the **service role** on the server. That is intentional lockdown, not “RLS policies per user.” |

Money totals are **not** trusted from the model. `totals()` runs on the server with Decimal.js whenever invoices are created, updated, or returned.

---

## Tech stack

- **Next.js 16** (App Router) + **React 19** + **TypeScript**
- **Zod** schemas, **Decimal.js** money math
- **OpenRouter** chat completions (structured outputs)
- **Supabase** Postgres + service role
- **@modelcontextprotocol/sdk** Streamable HTTP (+ optional stdio)
- **Tailwind CSS 4** / shadcn-style UI primitives
- **@react-pdf/renderer** for PDF export

---

## Local setup

### Prerequisites

- Node.js **≥ 22**
- A Supabase project
- An [OpenRouter](https://openrouter.ai/) API key

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2. Configure env

Fill in `.env.local` (see **Environment variables**). Generate an MCP token:

```bash
openssl rand -hex 32
```

### 3. Database

In the Supabase SQL editor, run [`supabase/schema.sql`](./supabase/schema.sql) once.

### 4. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | Yes (AI) | OpenRouter secret |
| `OPENROUTER_MODEL` | No | Defaults to `openai/gpt-4o-mini` |
| `SUPABASE_URL` | Yes | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only service role |
| `RATE_LIMIT_SALT` | Yes | HMAC salt for hashed rate-limit keys |
| `MCP_API_TOKEN` | Yes (MCP) | Static bearer token for `/api/mcp` (16+ chars) |

Placeholders only live in [`.env.example`](./.env.example). Never commit real secrets.

---

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Behaviour-level unit tests (AI mocked) |
| `npm run eval` | Live model eval set (~20 cases); skips if no API key |
| `npm run mcp:stdio` | Optional MCP stdio transport |

---

## Testing

Unit tests cover Zod validation, totals math, contextual numeric grounding, injection stripping, bearer-token helpers, and `aiInvoice` with a **mocked** provider (no network):

```bash
npm test
```

---

## Evals

Gold prompts live in [`evals/cases.json`](./evals/cases.json) (~20 cases), including prompt-injection and invented-number scenarios.

```bash
npm run eval
```

- Uses `OPENROUTER_MODEL` (or the default named model)
- Prints per-case PASS/FAIL and an overall **pass rate**
- **Exits 0 and skips** when `OPENROUTER_API_KEY` is missing

---

## Connect via MCP

PromptToInvoice exposes invoice tools over **MCP Streamable HTTP** (stateless) at:

```text
https://<your-host>/api/mcp
```

Locally: `http://localhost:3000/api/mcp`

Auth is a **static bearer token** from `MCP_API_TOKEN` (not OAuth). Comparison is constant-time; the raw token is never logged. Tool calls reuse the Supabase rate limiter under MCP-specific keys. Invoices created via MCP are owned by a hash of the token (separate from browser guest cookies).

### 1. Generate and set the token

```bash
openssl rand -hex 32
```

Put it in `.env.local` as `MCP_API_TOKEN`, then restart the app.

### 2. Tools

| Tool | Description |
| --- | --- |
| `create_invoice_from_prompt` | Natural-language → structured invoice |
| `list_invoices` | Recent invoices for this token workspace |
| `get_invoice` | Fetch one invoice + server totals |
| `update_invoice` | AI edit or manual replace (`revision` required) |

### 3. Client config snippets

**Cursor** (`~/.cursor/mcp.json` or project MCP settings):

```json
{
  "mcpServers": {
    "prompt-to-invoice": {
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_MCP_API_TOKEN"
      }
    }
  }
}
```

**Claude Desktop** (HTTP via `mcp-remote`, or use stdio below):

```json
{
  "mcpServers": {
    "prompt-to-invoice": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:3000/api/mcp", "--header", "Authorization: Bearer YOUR_MCP_API_TOKEN"]
    }
  }
}
```

**Claude Code** (CLI MCP add / settings):

```json
{
  "mcpServers": {
    "prompt-to-invoice": {
      "type": "http",
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_MCP_API_TOKEN"
      }
    }
  }
}
```

**Optional stdio** (spawns this repo; needs full `.env` loaded):

```json
{
  "mcpServers": {
    "prompt-to-invoice": {
      "command": "npm",
      "args": ["run", "mcp:stdio"],
      "cwd": "/absolute/path/to/promptToInvoice",
      "env": {
        "MCP_API_TOKEN": "YOUR_MCP_API_TOKEN",
        "OPENROUTER_API_KEY": "YOUR_OPENROUTER_KEY",
        "OPENROUTER_MODEL": "openai/gpt-4o-mini",
        "SUPABASE_URL": "https://YOUR_PROJECT.supabase.co",
        "SUPABASE_SERVICE_ROLE_KEY": "YOUR_SERVICE_ROLE_KEY",
        "RATE_LIMIT_SALT": "YOUR_RATE_LIMIT_SALT"
      }
    }
  }
}
```

### 4. Quick test (curl / Inspector)

Initialize handshake:

```bash
curl -s http://localhost:3000/api/mcp \
  -H "Authorization: Bearer YOUR_MCP_API_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"curl","version":"0.0.1"}}}'
```

Or open [MCP Inspector](https://github.com/modelcontextprotocol/inspector) against `http://localhost:3000/api/mcp` and set the `Authorization` header.

---

## Screenshots

| | |
| --- | --- |
| Landing / prompt | _TODO_ |
| Invoice + assistant | _TODO_ |
| MCP tool call | _TODO_ |

---

## License

Private portfolio project — all rights reserved unless otherwise noted.
