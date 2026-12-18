# EasyBillz AI Assistant

Ask questions in plain language and get answers computed from your own
EasyBillz data — a short narrative plus a report card (KPIs, table, chart,
insights), follow-up suggestions and CSV export.

## Two engines, honestly labelled

- **Built-in query engine (default, no setup):** parses your question
  (intent, period, branch, named item/customer/supplier/…) and computes the
  answer directly from your database rows. `engine: "rule-based"`, labelled
  "not a generative LLM". It never invents numbers; if data is missing it
  says so and suggests what is available.
- **LLM engine (optional):** when the owner configures `AI_API_KEY`, an
  OpenAI-compatible chat model answers using **tool calls** that run the
  same authorized queries as the built-in engine. The LLM never touches the
  database directly and must use the tool numbers. Its system prompt keeps
  the same conversational tone (greetings/small talk handled naturally,
  clarifying question when a request is ambiguous, markdown answers). If
  the LLM call fails, the built-in engine answers instead and the `engine`
  field says so.

## What you can ask

- **Sales:** "Revenue today / yesterday / this week / last month / last 45
  days", "sales between 1 Dec and 10 Dec", "orders on 5 December", "average
  order value this month", "compare this month vs last month"
- **Why:** "Why is revenue down vs last month?" — decomposes order count,
  AOV, biggest item gains/drops and branch changes with real numbers
- **Items & categories:** "Top 5 items by profit", "bottom 3 by quantity",
  "how much butter chicken sold last 30 days", "biryani sales",
  "category performance", "Main Course revenue"
- **Profit:** "Profit this month", "P&L summary", "food cost percent",
  "gross margin"
- **Expenses:** "Expenses by category this month", "pending approvals"
- **Inventory:** "What is low in stock?", "stock value", "expiring soon",
  "wastage by reason this month"
- **Purchases:** "Spend by supplier", "pending purchase orders", "unpaid
  supplier invoices", "how much do we owe Dairy Fresh Co?"
- **Employees:** "Attendance today", "shifts today", "headcount by role",
  "salary cost", "how many orders did Ravi create?"
- **Customers:** "Top customers by spend/visits", "loyalty points
  outstanding", "new customers this month", "feedback rating",
  "how much has Anitha Rao spent?"
- **Branches:** "Compare branches", "revenue for Anna Nagar branch"
  (branch names are matched fuzzily; access is validated)
- **Payments:** "Payments mix (cash/card/UPI)", "refunds this month",
  "unpaid bills", "discounts and coupon usage"
- **Operations:** "Peak hours", "order type mix", "table occupancy now",
  "kitchen tickets / delayed orders / station load"
- **GST:** "GST summary this month" (taxable, CGST, SGST, total)

### Just chatting, and clarifying questions

It also chats like a normal assistant. Greetings ("hi", "good morning"),
thanks, goodbyes, "how are you", "who are you" and other small talk get a
natural reply (intents `greeting` / `thanks` / `smalltalk`, `report: null`,
role-aware suggestion follow-ups) and are allowed for every role. A greeting
in front of a data question ("hi, revenue this month?") still goes straight
to the data. Genuinely ambiguous asks — "show me a report", "compare",
"details", "branch report" when there are several branches — return intent
`clarify` with a friendly question and quick-reply `follow_ups` (e.g.
"Revenue for Anna Nagar branch this month") instead of guessing. Report
answers are phrased naturally (varied openers/closers, **bold** headline
figure, a plain-language "In short:" line from the report insights) while
every number still comes from your data.

### Follow-ups (conversation context)

The response includes a `context` object; the client passes it back (with
optional `history`) so these work:

- "and last month?" / "what about yesterday?" — same question, new period
- "only for Anna Nagar branch" / "all branches" — branch switch
- "show as chart" / "as a table" — re-render the same report
- "top 10 instead" — change ranking size
- "compare with previous" — add previous-period comparison
- "export this" / "download csv" — returns a `csv` file in the response

## Role restrictions

Everyone can open the assistant; topics are restricted server-side:

| Role | Can ask about |
|---|---|
| Owner / Manager / Super-admin (view-as) | Everything |
| Cashier | Sales & orders, payments, unpaid bills, discounts/coupons, customers, menu, tables, peak hours (no profit, expenses, employees, purchases) |
| Kitchen | Low stock, stock value, expiry, wastage, kitchen tickets, menu |
| Waiter | Orders & sales, tables, customers, feedback, menu, peak hours, order types |

A restricted question gets a polite refusal naming the allowed topics — no
data is leaked. Users restricted to specific branches only ever see those
branches. Every AI query is audit-logged (`ai.query` with question, intent
and engine).

## API

```
POST /api/ai/chat         {question, branch_id?, history?: [{role, text}], context?}
POST /api/ai/chat/stream  same body -> Server-Sent Events (see below)
POST /api/ai/ask          same as /ai/chat (back-compat alias)
POST /api/ai/export       same body -> text/csv attachment (re-runs server-side;
                          400 when the answer has no table, e.g. a greeting)
GET  /api/ai/status       {llm_configured, engine, label, suggestions}
```

Response: `{answer, engine, label, llm_configured, intent, follow_ups,
context, report{title, subtitle, kpis, table, chart, insights}|null, data,
chart, csv}` — `report` (and `chart`/`csv`) are `null` for conversational
and clarifying answers. See `docs/api.md` for the full shape.

#### Streaming (`POST /api/ai/chat/stream`)

`text/event-stream`; permissions, branch validation and audit logging match
`/ai/chat` (validation failures are HTTP errors before the stream starts,
and exactly one `ai.query` audit entry is written per stream). Events, in
order:

| Event | Data | Notes |
|---|---|---|
| `meta` | `{engine, label, llm_configured}` | engine that will answer |
| `token` | `{text}` | answer chunks; concatenating all `text` values gives the full answer (markdown) |
| `report` | `{report, follow_ups, context, intent, csv, answer, data, chart}` | `report`/`csv`/`chart` may be `null` (conversation/clarify); `answer` is the complete text |
| `done` | `{}` | stream finished |
| `error` | `{message}` | failure; may follow a partial answer (see below), then `report`/`done` still arrive when a report is available |

The built-in engine chunks its computed answer into word groups. With an
LLM configured, tool-call rounds run first and the final completion is
streamed token-by-token (`stream: true`). If the LLM fails before any token
is sent, the built-in engine answers instead and `meta.engine` says
`rule-based`; if it fails mid-stream after tokens were sent, an `error`
event follows the partial answer, then the `report` event and `done`.

## Enabling the LLM (owner only)

Works **without** a key. To enable the LLM engine:

1. Get an API key from your provider (OpenAI or any OpenAI-compatible API).
2. On the server, edit **`backend/.env` only** (never the frontend, never
   commit it):

   ```env
   AI_API_KEY=sk-...
   AI_BASE_URL=https://api.openai.com/v1
   AI_MODEL=gpt-4o-mini
   ```

   Legacy names `LLM_API_KEY` / `LLM_MODEL` are still honoured if `AI_*`
   are unset.
3. Restart the backend.
4. Verify: `GET /api/ai/status` shows `llm_configured: true`,
   `engine: "llm"`.

Notes: each question sends the question text plus tool *results* (aggregates
from your data) to the provider — factor that into your privacy policy.
Provider usage is billed to your key. If the provider is unreachable, the
built-in engine answers automatically.
