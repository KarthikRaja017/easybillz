"""AI assistant: query engine coverage, follow-ups, tenancy, roles, LLM tools."""
import json
import uuid
from datetime import date
from types import SimpleNamespace

import pytest

from app.services import ai as ai_svc
from app.services.ai import parse_period


def ask(client, headers, question, **kw):
    r = client.post("/api/ai/chat", headers=headers, json={"question": question, **kw})
    assert r.status_code == 200, r.text
    return r.json()


# ------------------------------------------------------------ date parsing --
def test_parse_period_units():
    today = date(2026, 12, 18)  # Friday
    cases = {
        "revenue today": ("today", date(2026, 12, 18), date(2026, 12, 19)),
        "sales yesterday": ("yesterday", date(2026, 12, 17), date(2026, 12, 18)),
        "this week": ("this week", date(2026, 12, 14), date(2026, 12, 21)),
        "last week": ("last week", date(2026, 12, 7), date(2026, 12, 14)),
        "this month": ("this month", date(2026, 12, 1), date(2027, 1, 1)),
        "last month": ("last month", date(2026, 11, 1), date(2026, 12, 1)),
        "last 7 days": ("last 7 days", date(2026, 12, 12), date(2026, 12, 19)),
        "last thirty days": ("last 30 days", date(2026, 11, 19), date(2026, 12, 19)),
        "between 1 Dec and 10 Dec": ("01 Dec 2026 to 10 Dec 2026",
                                      date(2026, 12, 1), date(2026, 12, 11)),
        "from 2026-12-01 to 2026-12-10": ("01 Dec 2026 to 10 Dec 2026",
                                           date(2026, 12, 1), date(2026, 12, 11)),
        "orders on 5 December": ("05 Dec 2026", date(2026, 12, 5), date(2026, 12, 6)),
        "sales in November": ("November 2026", date(2026, 11, 1), date(2026, 12, 1)),
        "3 days ago": ("15 Dec 2026", date(2026, 12, 15), date(2026, 12, 16)),
    }
    for question, (label, start, end) in cases.items():
        p = parse_period(question, today)
        assert p is not None, question
        assert (p.label, p.start, p.end) == (label, start, end), question
    # previous period of this month is last month
    p = parse_period("this month", today)
    assert (p.prev_start, p.prev_end) == (date(2026, 11, 1), date(2026, 12, 1))
    assert parse_period("top items by profit", today) is None


# ---------------------------------------------------------- intent coverage --
INTENT_QUESTIONS = [
    ("revenue this month", "sales"),
    ("sales yesterday", "sales"),
    ("revenue between 1 Dec and 10 Dec", "sales"),
    ("compare this month vs last month", "sales_compare"),
    ("why is revenue down vs last month?", "why_change"),
    ("top 5 items by profit", "item_performance"),
    ("bottom 3 items by quantity", "item_performance"),
    ("how much butter chicken sold last 30 days", "item_detail"),
    ("category performance", "category_performance"),
    ("profit this month", "profit"),
    ("food cost percent", "food_cost"),
    ("expenses by category this month", "expenses"),
    ("pending expense approvals", "expenses"),
    ("what is low in stock?", "inventory_low"),
    ("stock value", "inventory_value"),
    ("expiring soon", "expiring"),
    ("wastage this month", "wastage"),
    ("purchase spend by supplier", "purchases"),
    ("unpaid supplier invoices", "purchases"),
    ("attendance today", "employees"),
    ("shifts today", "employees"),
    ("salary cost", "employees"),
    ("top customers by spend", "customers"),
    ("loyalty points outstanding", "customers"),
    ("new customers this month", "customers"),
    ("feedback rating", "feedback"),
    ("compare branches", "branch_comparison"),
    ("payments mix this week", "payments"),
    ("refunds this month", "refunds"),
    ("unpaid bills", "dues"),
    ("discounts and coupon usage", "discounts"),
    ("peak hours last 30 days", "peak_hours"),
    ("order type mix", "order_types"),
    ("table occupancy now", "tables"),
    ("kitchen tickets now", "kitchen"),
    ("gst summary this month", "gst"),
    ("price of butter chicken", "menu"),
    ("business overview", "overview"),
]


@pytest.mark.parametrize("question,intent", INTENT_QUESTIONS)
def test_intent_coverage(client, owner, question, intent):
    body = ask(client, owner, question)
    assert body["intent"] == intent, (question, body["answer"])
    assert body["answer"]
    assert body["engine"] == "rule-based"
    assert body["llm_configured"] is False
    assert "not a generative LLM" in body["label"]
    rep = body["report"]
    assert rep["title"] and rep["kpis"] is not None
    assert "columns" in rep["table"] and "rows" in rep["table"]
    assert 2 <= len(body["follow_ups"]) <= 4
    ctx = body["context"]
    assert ctx["intent"] == intent and ctx["start"] <= ctx["end"]
    assert body["csv"] is None


def test_numbers_are_grounded(client, owner):
    sales = ask(client, owner, "revenue last 30 days")
    assert sales["data"]["revenue"] > 0 and sales["data"]["orders"] > 0
    assert sales["report"]["chart"]["type"] == "line"
    assert sales["chart"]["labels"] == sales["report"]["chart"]["labels"]

    profit = ask(client, owner, "profit this month")
    assert profit["data"]["revenue"] > 0
    assert abs(profit["data"]["net_profit"] - (
        profit["data"]["revenue"] - profit["data"]["food_cost"]
        - profit["data"]["expenses"])) < 0.05

    gst = ask(client, owner, "gst summary this month")
    assert abs(gst["data"]["cgst"] + gst["data"]["sgst"]
               - gst["data"]["total_gst"]) < 0.02

    items = ask(client, owner, "top 5 items by profit")
    assert len(items["data"]["items_by_profit"]) >= 5
    profits = [i["profit"] for i in items["data"]["items_by_profit"]]
    assert profits == sorted(profits, reverse=True)

    low = ask(client, owner, "what is low in stock?")
    assert any(r["name"] == "Milk" for r in low["data"]["low_stock"])

    dues = ask(client, owner, "unpaid bills")
    assert dues["data"]["outstanding"] > 0 and dues["data"]["open_bills"] >= 2

    feedback = ask(client, owner, "feedback rating")
    assert feedback["data"]["reviews"] >= 10
    assert 1 <= feedback["data"]["average_rating"] <= 5

    attendance = ask(client, owner, "attendance today")
    assert attendance["data"]["present"] >= 5

    expiring = ask(client, owner, "expiring soon")
    assert len(expiring["data"]["expiring"]) >= 3

    kitchen = ask(client, owner, "kitchen tickets now")
    assert kitchen["data"]["pending"] + kitchen["data"]["preparing"] >= 1

    unknown = ask(client, owner, "tell me a joke about elephants")
    assert unknown["intent"] == "unknown" and unknown["follow_ups"]


def test_branch_named_in_question(client, owner):
    body = ask(client, owner, "revenue this month for Anna Nagar branch")
    assert "Anna Nagar" in body["context"]["branch_name"]
    assert body["data"]["revenue"] > 0
    all_branches = ask(client, owner, "revenue this month")
    assert body["data"]["revenue"] < all_branches["data"]["revenue"]


# --------------------------------------------------------------- follow-ups --
def test_followup_context(client, owner):
    first = ask(client, owner, "revenue this month")
    assert first["context"]["period_label"] == "this month"

    last = ask(client, owner, "and last month?", context=first["context"])
    assert last["intent"] == "sales"
    assert last["context"]["period_label"] == "last month"
    assert last["data"]["revenue"] != first["data"]["revenue"]

    branch = ask(client, owner, "only for Velachery branch", context=last["context"])
    assert branch["intent"] == "sales"
    assert "Velachery" in branch["context"]["branch_name"]
    assert branch["data"]["revenue"] < last["data"]["revenue"]

    exported = ask(client, owner, "export this", context=branch["context"])
    assert exported["csv"] and exported["csv"]["filename"].endswith(".csv")
    assert exported["csv"]["content"].splitlines()[0] == "Date,Revenue (₹),Orders"

    as_table = ask(client, owner, "show as a table", context=first["context"])
    assert as_table["report"]["chart"] is None
    assert as_table["context"]["chart_type"] == "table"

    as_chart = ask(client, owner, "show as chart", context=as_table["context"])
    assert as_chart["report"]["chart"] is not None

    top5 = ask(client, owner, "top 5 items by quantity")
    top10 = ask(client, owner, "top 10 instead", context=top5["context"])
    assert len(top10["report"]["table"]["rows"]) == 10

    compared = ask(client, owner, "compare with previous", context=top5["context"])
    assert compared["intent"] == "item_performance"
    assert any("previous period" in i for i in compared["report"]["insights"])

    # history-only follow-up (no context passed)
    hist = ask(client, owner, "and last month?",
               history=[{"role": "user", "text": "revenue this month"},
                        {"role": "assistant", "text": first["answer"]}])
    assert hist["intent"] == "sales"
    assert hist["context"]["period_label"] == "last month"

    # a fresh topical question after a report is a new topic, not a modifier
    fresh = ask(client, owner, "Top 5 items by profit", context=first["context"])
    assert fresh["intent"] == "item_performance"


def test_export_endpoint_csv(client, owner):
    r = client.post("/api/ai/export", headers=owner,
                    json={"question": "top 5 items by profit"})
    assert r.status_code == 200, r.text
    assert "text/csv" in r.headers["content-type"]
    assert "attachment" in r.headers["content-disposition"]
    assert ".csv" in r.headers["content-disposition"]
    lines = r.text.strip().splitlines()
    assert lines[0].startswith("Item,Category,Qty sold")
    assert len(lines) == 6  # header + 5 items


def test_status_endpoint(client, owner, cashier):
    r = client.get("/api/ai/status", headers=owner)
    assert r.status_code == 200
    body = r.json()
    assert body["llm_configured"] is False
    assert body["engine"] == "rule-based"
    assert "not a generative LLM" in body["label"]
    assert len(body["suggestions"]) >= 5
    cashier_body = client.get("/api/ai/status", headers=cashier).json()
    assert cashier_body["suggestions"] != body["suggestions"]


# ------------------------------------------------------------------- roles --
def test_role_restrictions(client, cashier, kitchen, waiter):
    refused = ask(client, cashier, "what is my profit this month?")
    assert refused["intent"] == "restricted"
    assert "cashier" in refused["answer"]
    assert refused["data"].get("restricted_intent") == "profit"
    assert refused["report"]["table"]["rows"]  # allowed topics listed

    assert ask(client, cashier, "expenses this month")["intent"] == "restricted"
    assert ask(client, cashier, "top items by profit")["intent"] == "restricted"
    assert ask(client, cashier, "sales today")["intent"] == "sales"
    assert ask(client, cashier, "payments mix")["intent"] == "payments"
    assert ask(client, cashier, "unpaid bills")["intent"] == "dues"

    assert ask(client, kitchen, "what is low in stock?")["intent"] == "inventory_low"
    assert ask(client, kitchen, "kitchen tickets")["intent"] == "kitchen"
    assert ask(client, kitchen, "revenue this month")["intent"] == "restricted"
    assert ask(client, kitchen, "top customers")["intent"] == "restricted"

    assert ask(client, waiter, "table occupancy now")["intent"] == "tables"
    assert ask(client, waiter, "feedback rating")["intent"] == "feedback"
    assert ask(client, waiter, "supplier dues")["intent"] == "restricted"
    assert ask(client, waiter, "salary cost")["intent"] == "restricted"


# --------------------------------------------------------- tenant isolation --
def test_tenant_isolation(client, owner):
    suffix = uuid.uuid4().hex[:8]
    r = client.post("/api/auth/register", json={
        "organization": {"name": f"Isolated Cafe {suffix}", "city": "Chennai"},
        "owner": {"name": "Iso Owner", "email": f"iso-{suffix}@example.in",
                  "password": "Password@123"},
        "branch": {"name": "Iso Main", "code": f"iso-{suffix}", "city": "Chennai"}})
    assert r.status_code == 201, r.text
    iso = {"Authorization": f"Bearer {r.json()['access_token']}"}
    iso_branch = r.json()["branch"]["id"]

    body = ask(client, iso, "revenue last 30 days")
    assert body["data"]["revenue"] == 0 and body["data"]["orders"] == 0
    assert "Spice Route" not in json.dumps(body)
    items = ask(client, iso, "top items by profit")
    assert "Butter Chicken" not in json.dumps(items)
    branches = ask(client, iso, "compare branches")
    assert "Anna Nagar" not in json.dumps(branches)

    # cross-org branch_id rejected both ways
    demo_branch = client.get("/api/branches", headers=owner).json()["items"][0]["id"]
    r = client.post("/api/ai/chat", headers=iso,
                    json={"question": "revenue", "branch_id": demo_branch})
    assert r.status_code == 404
    r = client.post("/api/ai/chat", headers=owner,
                    json={"question": "revenue", "branch_id": iso_branch})
    assert r.status_code == 404
    # cross-org branch smuggled via context is also rejected
    ctx = dict(body["context"], branch_id=demo_branch)
    r = client.post("/api/ai/chat", headers=iso,
                    json={"question": "and last month?", "context": ctx})
    assert r.status_code == 404


def test_audit_log_created(client, owner):
    ask(client, owner, "revenue today")
    logs = client.get("/api/audit-logs?page_size=200", headers=owner).json()["items"]
    ai_logs = [l for l in logs if l["action"] == "ai.query"]
    assert ai_logs
    assert ai_logs[0]["details"]["question"]
    assert ai_logs[0]["details"]["intent"]
    assert ai_logs[0]["details"]["engine"] == "rule-based"


# --------------------------------------------------------------------- LLM --
def _fake_settings():
    return SimpleNamespace(effective_ai_key="test-key",
                           effective_ai_base_url="https://example.invalid/v1",
                           effective_ai_model="test-model",
                           llm_api_key="", llm_model="")


def test_llm_tool_calling_mocked(client, owner, monkeypatch):
    calls = []

    def fake_transport(messages, tools, settings):
        calls.append((messages, tools))
        if len(calls) == 1:
            assert any(t["function"]["name"] == "sales_summary" for t in tools)
            return {"choices": [{"message": {
                "role": "assistant", "content": None,
                "tool_calls": [{"id": "call-1", "type": "function",
                                "function": {"name": "sales_summary",
                                             "arguments": json.dumps(
                                                 {"period": "last 30 days"})}}]}}]}
        # second call: tool result must carry the real numbers
        tool_msg = next(m for m in messages if m["role"] == "tool")
        payload = json.loads(tool_msg["content"])
        revenue = payload["data"]["revenue"]
        assert revenue > 0
        return {"choices": [{"message": {
            "role": "assistant",
            "content": f"Your revenue for the last 30 days is ₹{revenue:,.2f}."}}]}

    monkeypatch.setattr(ai_svc, "get_settings", _fake_settings)
    monkeypatch.setattr(ai_svc, "LLM_TRANSPORT", fake_transport)
    body = ask(client, owner, "how much revenue did we make?")
    assert body["engine"] == "llm"
    assert body["llm_configured"] is True
    assert body["intent"] == "sales"
    assert f"₹{body['data']['revenue']:,.2f}" in body["answer"]
    assert body["report"]["kpis"]
    assert len(calls) == 2


def test_llm_fallback_on_failure(client, owner, monkeypatch):
    def broken_transport(messages, tools, settings):
        raise RuntimeError("provider down")

    monkeypatch.setattr(ai_svc, "get_settings", _fake_settings)
    monkeypatch.setattr(ai_svc, "LLM_TRANSPORT", broken_transport)
    body = ask(client, owner, "revenue last 30 days")
    assert body["engine"] == "rule-based"  # honest fallback
    assert body["llm_configured"] is True
    assert body["data"]["revenue"] > 0
    status = client.get("/api/ai/status", headers=owner).json()
    assert status["engine"] == "llm" and status["llm_configured"] is True


def test_llm_tools_respect_roles(client, cashier, monkeypatch):
    tools = ai_svc.tool_definitions("cashier")
    names = {t["function"]["name"] for t in tools}
    assert "profit_summary" not in names
    assert "expenses" not in names
    assert "sales_summary" in names
    kitchen_names = {t["function"]["name"] for t in ai_svc.tool_definitions("kitchen")}
    assert "inventory_status" in kitchen_names
    assert "sales_summary" not in kitchen_names


# ------------------------------------------------------- conversation layer --
@pytest.mark.parametrize("question,intent", [
    ("hi", "greeting"), ("hello", "greeting"), ("hey there", "greeting"),
    ("good morning", "greeting"), ("good evening!", "greeting"),
    ("bye", "greeting"), ("goodbye", "greeting"), ("good night", "greeting"),
    ("thanks", "thanks"), ("thank you so much", "thanks"),
    ("great", "thanks"), ("well done", "thanks"),
    ("how are you", "smalltalk"), ("who are you", "smalltalk"),
    ("what is your name?", "smalltalk"), ("what's up", "smalltalk"),
    ("hi, how are you?", "smalltalk"),
])
def test_conversational_intents(client, owner, question, intent):
    body = ask(client, owner, question)
    assert body["intent"] == intent, (question, body["answer"])
    assert body["report"] is None and body["chart"] is None
    assert body["csv"] is None
    assert body["answer"]
    assert 2 <= len(body["follow_ups"]) <= 4
    assert body["context"]["intent"] == intent


def test_greeting_answers_are_natural(client, owner, cashier, kitchen, waiter):
    body = ask(client, owner, "good morning")
    assert body["answer"].startswith("Good morning!")
    assert "EasyBillz assistant" in body["answer"]
    assert "- \"" in body["answer"]  # markdown suggestion list
    assert "welcome" in ask(client, owner, "thanks")["answer"].lower()
    assert "EasyBillz AI assistant" in ask(client, owner, "who are you")["answer"]
    # conversation is allowed for every role, with role suggestions
    for headers in (cashier, kitchen, waiter):
        body = ask(client, headers, "hi")
        assert body["intent"] == "greeting" and body["report"] is None
        assert body["follow_ups"]


def test_greeting_does_not_hijack_data_questions(client, owner):
    assert ask(client, owner, "hi, what is revenue this month?")["intent"] == "sales"
    assert ask(client, owner,
               "hello, show top items by profit")["intent"] == "item_performance"
    assert ask(client, owner, "thanks, now show sales today")["intent"] == "sales"
    assert ask(client, owner, "good morning, what is low in stock?")["intent"] \
        == "inventory_low"
    # summary/overview mapping is unchanged
    assert ask(client, owner, "business overview")["intent"] == "overview"
    assert ask(client, owner, "summary")["intent"] == "overview"


@pytest.mark.parametrize("question", [
    "show me a report", "compare", "details", "more details",
    "branch report", "monthly report", "show me a report for last month",
])
def test_clarifying_questions(client, owner, question):
    body = ask(client, owner, question)
    assert body["intent"] == "clarify", (question, body["answer"])
    assert body["report"] is None and body["csv"] is None
    assert "?" in body["answer"]
    assert 2 <= len(body["follow_ups"]) <= 4


def test_clarify_follow_ups_are_actionable(client, owner, kitchen):
    branch = ask(client, owner, "branch report")
    joined = " | ".join(branch["follow_ups"])
    assert "Anna Nagar" in joined and "Velachery" in joined
    # a quick-reply follow-up runs as a real question
    picked = next(f for f in branch["follow_ups"] if "Anna Nagar" in f)
    assert ask(client, owner, picked)["intent"] == "sales"

    compare = ask(client, owner, "compare")
    assert "Compare this month vs last month" in compare["follow_ups"]
    assert ask(client, owner, compare["follow_ups"][0])["intent"] \
        == "sales_compare"

    report = ask(client, owner, "show me a report for last month")
    assert any("last month" in f for f in report["follow_ups"])

    # role-safe: kitchen clarifying options never offer revenue/profit
    kitchen_branch = ask(client, kitchen, "branch report")
    assert kitchen_branch["intent"] == "clarify"
    assert all("Revenue" not in f for f in kitchen_branch["follow_ups"])

    # unambiguous neighbours keep their existing intents
    assert ask(client, owner, "compare branches")["intent"] \
        == "branch_comparison"
    assert ask(client, owner, "sales report this month")["intent"] == "sales"
    assert ask(client, owner, "compare this month vs last month")["intent"] \
        == "sales_compare"


def test_varied_natural_phrasing(client, owner):
    first = ask(client, owner, "revenue this month")
    second = ask(client, owner, "sales yesterday")
    # deterministic per question, but different asks open differently
    assert first["answer"].split("—")[0] != second["answer"].split(".")[0]
    assert ask(client, owner, "revenue this month")["answer"] == first["answer"]
    # headline figure bolded, number itself preserved verbatim
    assert f"**₹{first['data']['revenue']:,.2f}**" in first["answer"]
    assert "Revenue for this month" in first["answer"]
    # plain-language explanation from report insights + a friendly closer
    assert "**In short:**" in first["answer"]
    assert first["answer"].rstrip().endswith(("?", "."))  # friendly closer
    # unknown / restricted answers are friendlier but keep their content
    unknown = ask(client, owner, "tell me a joke about elephants")
    assert unknown["intent"] == "unknown"
    assert "couldn't quite match" in unknown["answer"]


def test_export_of_conversation_is_rejected(client, owner):
    r = client.post("/api/ai/export", headers=owner, json={"question": "hi"})
    assert r.status_code == 400
    assert "no table to export" in r.json()["detail"]


# ---------------------------------------------------------------- streaming --
def parse_sse(text):
    events = []
    for block in text.strip().split("\n\n"):
        lines = block.splitlines()
        name = next(l[7:] for l in lines if l.startswith("event: "))
        data = json.loads(next(l[6:] for l in lines if l.startswith("data: ")))
        events.append((name, data))
    return events


def stream(client, headers, question, **kw):
    r = client.post("/api/ai/chat/stream", headers=headers,
                    json={"question": question, **kw})
    assert r.status_code == 200, r.text
    assert "text/event-stream" in r.headers["content-type"]
    return parse_sse(r.text)


def test_stream_builtin_events(client, owner):
    before = [l for l in client.get("/api/audit-logs?page_size=200",
                                     headers=owner).json()["items"]
              if l["action"] == "ai.query"]
    events = stream(client, owner, "revenue this month")
    names = [name for name, _ in events]
    assert names[0] == "meta" and names[-2:] == ["report", "done"]
    assert names.count("token") >= 3 and "error" not in names

    meta = events[0][1]
    assert meta["engine"] == "rule-based" and meta["llm_configured"] is False
    assert "not a generative LLM" in meta["label"]

    tokens = "".join(d["text"] for n, d in events if n == "token")
    report_event = next(d for n, d in events if n == "report")
    assert tokens == report_event["answer"]
    assert report_event["intent"] == "sales"
    assert report_event["report"]["title"] == "Sales summary"
    assert report_event["follow_ups"] and report_event["context"]["intent"] \
        == "sales"
    assert report_event["csv"] is None
    assert f"**₹{report_event['data']['revenue']:,.2f}**" in tokens

    after = [l for l in client.get("/api/audit-logs?page_size=200",
                                    headers=owner).json()["items"]
             if l["action"] == "ai.query"]
    assert len(after) == len(before) + 1  # audited exactly once
    assert after[0]["details"]["intent"] == "sales"
    assert after[0]["details"]["engine"] == "rule-based"
    assert after[0]["details"]["question"] == "revenue this month"


def test_stream_greeting_and_validation(client, owner, cashier):
    events = stream(client, owner, "hi")
    report_event = next(d for n, d in events if n == "report")
    assert report_event["intent"] == "greeting"
    assert report_event["report"] is None and report_event["csv"] is None
    assert "".join(d["text"] for n, d in events if n == "token") \
        == report_event["answer"]

    # role restrictions stream as a restricted report, like /ai/chat
    events = stream(client, cashier, "what is my profit this month?")
    assert next(d for n, d in events if n == "report")["intent"] == "restricted"

    # branch validation fails as an HTTP error before streaming starts
    r = client.post("/api/ai/chat/stream", headers=owner,
                    json={"question": "revenue", "branch_id": str(uuid.uuid4())})
    assert r.status_code == 404


def _tool_call_transport(calls):
    def transport(messages, tools, settings):
        calls.append(messages)
        if len(calls) == 1:
            return {"choices": [{"message": {
                "role": "assistant", "content": None,
                "tool_calls": [{"id": "call-1", "type": "function",
                                "function": {"name": "sales_summary",
                                             "arguments": json.dumps(
                                                 {"period": "last 30 days"})}}]}}]}
        return {"choices": [{"message": {"role": "assistant",
                                         "content": "non-streamed draft"}}]}
    return transport


def _revenue_from_tool_messages(messages):
    tool_msg = next(m for m in messages if m["role"] == "tool")
    return json.loads(tool_msg["content"])["data"]["revenue"]


def test_stream_llm_true_streaming(client, owner, monkeypatch):
    calls = []

    def fake_stream(messages, settings):
        revenue = _revenue_from_tool_messages(messages)
        yield "Your revenue "
        yield f"is **₹{revenue:,.2f}**"
        yield " for the last 30 days."

    monkeypatch.setattr(ai_svc, "get_settings", _fake_settings)
    monkeypatch.setattr(ai_svc, "LLM_TRANSPORT", _tool_call_transport(calls))
    monkeypatch.setattr(ai_svc, "LLM_STREAM_TRANSPORT", fake_stream)
    events = stream(client, owner, "how much revenue did we make?")
    names = [n for n, _ in events]
    assert names == ["meta", "token", "token", "token", "report", "done"]
    assert events[0][1]["engine"] == "llm"
    assert events[0][1]["llm_configured"] is True
    tokens = "".join(d["text"] for n, d in events if n == "token")
    report_event = next(d for n, d in events if n == "report")
    assert tokens == report_event["answer"]
    assert f"₹{report_event['data']['revenue']:,.2f}" in tokens
    assert report_event["intent"] == "sales"
    assert report_event["report"]["kpis"]


def test_stream_llm_greeting_no_tool(client, owner, monkeypatch):
    def transport(messages, tools, settings):
        # conversational prompt: greetings/small talk need no tool
        assert "small talk" in messages[0]["content"]
        assert "clarifying question" in messages[0]["content"]
        return {"choices": [{"message": {"role": "assistant",
                                         "content": "Hello!"}}]}

    monkeypatch.setattr(ai_svc, "get_settings", _fake_settings)
    monkeypatch.setattr(ai_svc, "LLM_TRANSPORT", transport)
    monkeypatch.setattr(ai_svc, "LLM_STREAM_TRANSPORT",
                        lambda messages, settings: iter(
                            ["Hello! ", "How can I help today?"]))
    events = stream(client, owner, "hi")
    report_event = next(d for n, d in events if n == "report")
    assert report_event["intent"] == "greeting"
    assert report_event["report"] is None
    assert "".join(d["text"] for n, d in events if n == "token") \
        == "Hello! How can I help today?"


def test_stream_llm_failure_before_tokens_falls_back(client, owner, monkeypatch):
    def broken_stream(messages, settings):
        raise RuntimeError("provider down")
        yield  # pragma: no cover - makes this a generator

    monkeypatch.setattr(ai_svc, "get_settings", _fake_settings)
    monkeypatch.setattr(ai_svc, "LLM_TRANSPORT", _tool_call_transport([]))
    monkeypatch.setattr(ai_svc, "LLM_STREAM_TRANSPORT", broken_stream)
    events = stream(client, owner, "revenue last 30 days")
    names = [n for n, _ in events]
    assert "error" not in names and names[-1] == "done"
    # nothing was sent, so the built-in engine answers and meta says so
    assert events[0][1]["engine"] == "rule-based"
    assert events[0][1]["llm_configured"] is True
    report_event = next(d for n, d in events if n == "report")
    assert report_event["intent"] == "sales"
    assert report_event["data"]["revenue"] > 0
    assert "".join(d["text"] for n, d in events if n == "token") \
        == report_event["answer"]


def test_stream_llm_failure_mid_stream(client, owner, monkeypatch):
    def flaky_stream(messages, settings):
        yield "Your revenue is "
        raise RuntimeError("connection dropped")

    monkeypatch.setattr(ai_svc, "get_settings", _fake_settings)
    monkeypatch.setattr(ai_svc, "LLM_TRANSPORT", _tool_call_transport([]))
    monkeypatch.setattr(ai_svc, "LLM_STREAM_TRANSPORT", flaky_stream)
    events = stream(client, owner, "how much revenue did we make?")
    names = [n for n, _ in events]
    assert names[0] == "meta" and events[0][1]["engine"] == "llm"
    assert names == ["meta", "token", "error", "report", "done"]
    assert next(d for n, d in events if n == "token")["text"] \
        == "Your revenue is "
    assert next(d for n, d in events if n == "error")["message"]
    report_event = next(d for n, d in events if n == "report")
    assert report_event["intent"] == "sales" and report_event["report"]["kpis"]
