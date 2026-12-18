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
  database directly and must use the tool numbers. If the LLM call fails,
  the built-in engine answers instead and the `engine` field says so.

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
POST /api/ai/chat    {question, branch_id?, history?: [{role, text}], context?}
POST /api/ai/ask     same (back-compat alias)
POST /api/ai/export  same body -> text/csv attachment (re-runs server-side)
GET  /api/ai/status  {llm_configured, engine, label, suggestions}
```

Response: `{answer, engine, label, llm_configured, intent, follow_ups,
context, report{title, subtitle, kpis, table, chart, insights}, data,
chart, csv}`. See `docs/api.md` for the full shape.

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
