"""EasyBillz AI assistant query engine.

Two engines, honestly labelled:
- Built-in rule/query engine (default): free-form questions are parsed for
  intent, period, branch and named entities, then answered from real tenant
  rows. Every number is computed from the database; nothing is invented.
- Optional LLM engine: when AI_API_KEY (or legacy LLM_API_KEY) is configured,
  an OpenAI-compatible chat model answers using tool/function calls. The
  tools are the same authorized query handlers below — the LLM never touches
  the database directly and must use tool numbers. Any LLM failure falls
  back to the built-in engine and the `engine` field says so.

Tenant isolation: every query is org-filtered. Branch scope is validated
against the org and the user's branch access. Role restrictions are enforced
per intent (see ROLE_INTENTS) before any data is read.
"""
import csv as csv_mod
import difflib
import hashlib
import io
import json
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from ..core.config import get_settings
from ..core.errors import ApiError
from ..models import (
    Attendance, Branch, Category, Coupon, Customer, Employee, Expense, Feedback,
    GRN, Ingredient, KitchenTicket, LoyaltyTransaction, Order, Payment, Product,
    PurchaseInvoice, PurchaseOrder, RestaurantTable, Shift, Stock, StockBatch,
    Supplier, SupplierPayment, User, Wastage,
)
from .analytics import D, aware
from .inventory_svc import low_stock_rows

LABEL = "Rule-based analytics over your live EasyBillz data (not a generative LLM)."
LLM_LABEL = "AI assistant (LLM) answering from your live EasyBillz data via verified queries."

# ---------------------------------------------------------------- roles ----
FULL_ROLES = {"owner", "manager", "super_admin"}
ROLE_INTENTS = {
    "cashier": {"sales", "sales_compare", "why_change", "item_performance", "item_detail",
                "category_performance", "customers", "customer_detail", "payments",
                "refunds", "dues", "discounts", "peak_hours", "order_types", "tables",
                "menu", "overview", "help"},
    "kitchen": {"inventory_low", "inventory_value", "expiring", "wastage", "kitchen",
                "menu", "overview", "help"},
    "waiter": {"sales", "sales_compare", "item_performance", "item_detail",
               "category_performance", "customers", "customer_detail", "feedback",
               "peak_hours", "order_types", "tables", "menu", "overview", "help"},
}
ROLE_TOPICS = {
    "cashier": ["sales & orders", "payments (cash/card/UPI)", "unpaid bills & dues",
                "discounts & coupons", "customers", "menu items", "table occupancy",
                "peak hours"],
    "kitchen": ["low stock & reorder levels", "stock value", "expiring batches",
                "wastage", "kitchen tickets & station load", "menu items"],
    "waiter": ["orders & sales", "table occupancy", "customers", "feedback ratings",
               "menu items", "peak hours", "order types"],
}
PROFIT_GUARDED = {"item_performance", "item_detail", "category_performance"}
# Conversational intents carry no report (report=None) and are allowed for
# every role. "greeting" covers hellos and goodbyes, "thanks" gratitude and
# praise, "smalltalk" how-are-you / who-are-you style chat. "clarify" is the
# assistant asking a quick-reply question back instead of guessing.
CONVERSATIONAL_INTENTS = {"greeting", "thanks", "smalltalk"}
NO_REPORT_INTENTS = CONVERSATIONAL_INTENTS | {"clarify"}

SUGGESTIONS = [
    "What is my revenue this month?",
    "Top 5 items by profit",
    "Why is revenue down vs last month?",
    "Which items are low in stock?",
    "Compare Anna Nagar and Velachery branches",
    "What are my expenses this month?",
    "Who are my top customers?",
    "What is my GST summary this month?",
    "Peak hours last 30 days",
    "How much wastage this month?",
]
ROLE_SUGGESTIONS = {
    "cashier": ["Sales today", "Payments mix this week", "Unpaid bills",
                "Top customers", "Table occupancy now", "Peak hours last 30 days"],
    "kitchen": ["What is low in stock?", "Expiring soon", "Kitchen tickets now",
                "Wastage this month", "Stock value"],
    "waiter": ["Orders today", "Table occupancy now", "Feedback rating",
               "Top selling items", "Peak hours last 30 days"],
}


def suggestions_for(role):
    return ROLE_SUGGESTIONS.get(role, SUGGESTIONS)


def llm_configured(settings=None):
    s = settings or get_settings()
    return bool(getattr(s, "effective_ai_key", "") or getattr(s, "llm_api_key", ""))


def status(role="owner"):
    configured = llm_configured()
    return {"llm_configured": configured,
            "engine": "llm" if configured else "rule-based",
            "label": LLM_LABEL if configured else LABEL,
            "suggestions": suggestions_for(role)}


# --------------------------------------------------------------- periods ----
MONTHS = {m: i + 1 for i, m in enumerate(
    ["january", "february", "march", "april", "may", "june", "july", "august",
     "september", "october", "november", "december"])}
MONTHS.update({m[:3]: i for m, i in list(MONTHS.items())})
MONTHS["sept"] = 9
WORDS = {w: i + 1 for i, w in enumerate(
    ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
     "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
     "eighteen", "nineteen", "twenty"])}
WORDS.update({"thirty": 30, "forty": 40, "forty-five": 45, "sixty": 60, "ninety": 90})
_MON = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
_DATE_PHRASE = (r"(?:\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}(?:/\d{2,4})?"
                r"|\d{1,2}(?:st|nd|rd|th)?\s+" + _MON + r"(?:\s*,?\s*\d{4})?"
                r"|" + _MON + r"\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*\d{4})?)")


@dataclass
class Period:
    label: str
    start: date
    end: date  # exclusive
    prev_start: date = None
    prev_end: date = None

    def __post_init__(self):
        if self.prev_start is None:
            length = self.end - self.start
            self.prev_start, self.prev_end = self.start - length, self.start

    @property
    def start_dt(self):
        return datetime(self.start.year, self.start.month, self.start.day, tzinfo=timezone.utc)

    @property
    def end_dt(self):
        return datetime(self.end.year, self.end.month, self.end.day, tzinfo=timezone.utc)

    @property
    def prev(self):
        return Period("previous period", self.prev_start, self.prev_end)


def _month_bounds(year, month):
    start = date(year, month, 1)
    end = date(year + (month == 12), 1 if month == 12 else month + 1, 1)
    return start, end


def _parse_date_phrase(text, today):
    text = text.strip().lower().replace(",", " ")
    m = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", text)
    if m:
        return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?", text)  # DD/MM/YYYY (India)
    if m:
        year = int(m.group(3)) if m.group(3) else today.year
        if year < 100:
            year += 2000
        return date(year, int(m.group(2)), int(m.group(1)))
    m = re.fullmatch(r"(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:\s+(\d{4}))?", text)
    if m:
        day, mon, year = int(m.group(1)), MONTHS[m.group(2)], m.group(3)
    else:
        m = re.fullmatch(r"([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{4}))?", text)
        if not m:
            return None
        mon, day, year = MONTHS[m.group(1)], int(m.group(2)), m.group(3)
    if year:
        return date(int(year), mon, day)
    candidate = date(today.year, mon, day)
    return candidate if candidate <= today else date(today.year - 1, mon, day)


def _fmt_day(d):
    return d.strftime("%d %b %Y")


def parse_period(question, today=None):
    """Extract a period from free text. Returns Period or None."""
    today = today or datetime.now(timezone.utc).date()
    q = " " + question.lower().replace("_", " ") + " "
    tomorrow = today + timedelta(days=1)

    m = re.search(r"(?:between|from)\s+(" + _DATE_PHRASE + r")\s+(?:and|to|till|until|-)\s+(" + _DATE_PHRASE + r")", q)
    if not m:
        m = re.search(r"\b(\d{4}-\d{2}-\d{2})\s*(?:to|and|-|–)\s*(\d{4}-\d{2}-\d{2})\b", q)
    if m:
        try:
            start = _parse_date_phrase(m.group(1), today)
            end_incl = _parse_date_phrase(m.group(2), today)
        except (ValueError, KeyError):
            start = end_incl = None
        if start and end_incl:
            if end_incl < start:
                start, end_incl = end_incl, start
            return Period(f"{_fmt_day(start)} to {_fmt_day(end_incl)}", start, end_incl + timedelta(days=1))

    m = re.search(r"\b(?:last|past|previous)\s+(\d+|" + "|".join(WORDS) + r")\s+(day|week|month)s?\b", q)
    if m:
        n = int(m.group(1)) if m.group(1).isdigit() else WORDS[m.group(1)]
        unit = m.group(2)
        if unit == "day":
            return Period(f"last {n} days", today - timedelta(days=n - 1), tomorrow)
        if unit == "week":
            return Period(f"last {n} weeks", today - timedelta(days=7 * n - 1), tomorrow)
        return Period(f"last {n} months", today - timedelta(days=30 * n - 1), tomorrow)
    m = re.search(r"\b(\d+)\s*d(?:ays)?\b", q)
    if m and int(m.group(1)) in (7, 14, 30, 60, 90):
        n = int(m.group(1))
        return Period(f"last {n} days", today - timedelta(days=n - 1), tomorrow)
    m = re.search(r"\b(\d+|" + "|".join(WORDS) + r")\s+days?\s+ago\b", q)
    if m:
        n = int(m.group(1)) if m.group(1).isdigit() else WORDS[m.group(1)]
        day = today - timedelta(days=n)
        return Period(_fmt_day(day), day, day + timedelta(days=1))
    if re.search(r"\byesterday\b", q):
        return Period("yesterday", today - timedelta(days=1), today)
    if re.search(r"\btoday\b", q):
        return Period("today", today, tomorrow)
    if re.search(r"\bthis week\b", q):
        monday = today - timedelta(days=today.weekday())
        return Period("this week", monday, monday + timedelta(days=7),
                      monday - timedelta(days=7), monday)
    if re.search(r"\blast week\b", q):
        monday = today - timedelta(days=today.weekday() + 7)
        return Period("last week", monday, monday + timedelta(days=7),
                      monday - timedelta(days=7), monday)
    if re.search(r"\bthis month\b", q):
        start, end = _month_bounds(today.year, today.month)
        ps, pe = _month_bounds(today.year - (today.month == 1), 12 if today.month == 1 else today.month - 1)
        return Period("this month", start, end, ps, pe)
    if re.search(r"\blast month\b", q):
        start, end = _month_bounds(today.year - (today.month == 1), 12 if today.month == 1 else today.month - 1)
        ps, pe = _month_bounds(start.year - (start.month == 1), 12 if start.month == 1 else start.month - 1)
        return Period("last month", start, end, ps, pe)
    if re.search(r"\bthis year\b", q):
        return Period("this year", date(today.year, 1, 1), date(today.year + 1, 1, 1),
                      date(today.year - 1, 1, 1), date(today.year, 1, 1))
    if re.search(r"\blast year\b", q):
        return Period("last year", date(today.year - 1, 1, 1), date(today.year, 1, 1),
                      date(today.year - 2, 1, 1), date(today.year - 1, 1, 1))
    m = re.search(r"\b(?:on\s+)?(" + _DATE_PHRASE + r")\b", q)
    if m:
        try:
            day = _parse_date_phrase(m.group(1), today)
        except (ValueError, KeyError):
            day = None
        if day:
            return Period(_fmt_day(day), day, day + timedelta(days=1))
    m = re.search(r"\b(?:in|during|for)\s+" + _MON + r"(?:\s+(\d{4}))?\b", q) or \
        re.search(r"\b" + _MON + r"\s+(\d{4})\b", q)
    if m:
        mon = MONTHS[re.search(_MON, m.group(0)).group(0)]
        year = int(m.group(1)) if m.group(1) else (today.year if mon <= today.month else today.year - 1)
        start, end = _month_bounds(year, mon)
        ps, pe = _month_bounds(year - (mon == 1), 12 if mon == 1 else mon - 1)
        return Period(start.strftime("%B %Y"), start, end, ps, pe)
    return None


def default_period(today=None):
    today = today or datetime.now(timezone.utc).date()
    return Period("last 30 days", today - timedelta(days=29), today + timedelta(days=1))


# ---------------------------------------------------------------- helpers ---
def money(v):
    return f"₹{float(v):,.2f}"


def num(v):
    v = float(v)
    return f"{v:,.0f}" if v == int(v) else f"{v:,.2f}"


def pct_change(cur, prev):
    if not prev:
        return None
    return round((float(cur) - float(prev)) / abs(float(prev)) * 100, 2)


def kpi(label, value, fmt="inr", delta=None):
    return {"label": label, "value": round(float(value), 2) if fmt != "text" else value,
            "format": fmt, "delta_percent": delta}


def chart(ctype, labels, values, money_flag=True):
    if not labels:
        return None
    return {"type": ctype, "labels": [str(x) for x in labels],
            "values": [round(float(v), 2) for v in values], "money": bool(money_flag)}


def report(title, subtitle, kpis, columns, rows, chart_obj, insights):
    return {"title": title, "subtitle": subtitle, "kpis": kpis,
            "table": {"columns": columns, "rows": rows},
            "chart": chart_obj, "insights": insights}


def has(q, *phrases):
    return any(re.search(r"\b" + re.escape(p) + r"\b", q) for p in phrases)


FOLLOW_UPS = {
    "sales": ["Compare with previous period", "Top 5 items by revenue",
              "Peak hours", "Export this as CSV"],
    "sales_compare": ["Why did revenue change?", "Compare branches",
                      "Top items by profit", "Export this as CSV"],
    "why_change": ["Top items by profit", "Compare branches", "Expenses this month"],
    "item_performance": ["Top 10 instead", "Category performance",
                         "Compare with previous period", "Export this as CSV"],
    "item_detail": ["Top items by quantity", "Category performance", "Export this as CSV"],
    "category_performance": ["Top items by revenue", "Food cost percent", "Export this as CSV"],
    "profit": ["Food cost percent", "Expenses by category", "Top items by profit"],
    "food_cost": ["Profit this month", "Wastage this month", "Top items by profit"],
    "expenses": ["Pending expense approvals", "Profit this month", "Export this as CSV"],
    "inventory_low": ["Stock value", "Expiring soon", "Wastage this month"],
    "inventory_value": ["What is low in stock?", "Expiring soon", "Purchase spend by supplier"],
    "expiring": ["What is low in stock?", "Wastage this month", "Stock value"],
    "wastage": ["What is low in stock?", "Food cost percent", "Export this as CSV"],
    "purchases": ["Unpaid supplier invoices", "Pending purchase orders", "Stock value"],
    "employees": ["Attendance today", "Salary cost", "Sales today"],
    "customers": ["Loyalty points outstanding", "Feedback rating", "New customers this month"],
    "customer_detail": ["Top customers by spend", "Feedback rating"],
    "feedback": ["Top customers", "Sales this month"],
    "branch_comparison": ["Why did revenue change?", "Top items by revenue", "Export this as CSV"],
    "payments": ["Refunds this month", "Unpaid bills", "Sales today"],
    "refunds": ["Payments mix", "Unpaid bills"],
    "dues": ["Payments mix", "Unpaid supplier invoices"],
    "discounts": ["Sales this month", "Top customers"],
    "peak_hours": ["Order type mix", "Sales this week", "Top items by quantity"],
    "order_types": ["Peak hours", "Sales this month"],
    "tables": ["Kitchen tickets now", "Orders today"],
    "kitchen": ["Table occupancy now", "What is low in stock?"],
    "gst": ["Sales this month", "Export this as CSV"],
    "menu": ["Top selling items", "What is low in stock?"],
    "overview": ["Revenue this month", "Top items by profit", "What is low in stock?"],
    "help": ["Revenue this month", "Top items by profit", "What is low in stock?"],
    "unknown": ["Revenue this month", "Top items by profit", "What is low in stock?",
                "Compare branches"],
    "restricted": [],
    # conversational / clarify follow-ups are role suggestions, set by handlers
    "greeting": [], "thanks": [], "smalltalk": [], "clarify": [],
}


# ----------------------------------------------------------- query state ----
@dataclass
class Q:
    db: object
    org_id: str
    role: str = "owner"
    user_branch_ids: list = None
    branch_id: str = None
    branch_name: str = "All branches"
    period: Period = None
    entity: str = None
    entity_id: str = None
    metric: str = None
    top_n: int = 5
    ascending: bool = False
    compare: bool = False
    chart_type: str = None
    question: str = ""
    entity_is_search: bool = False
    clarify_kind: str = None  # report | compare | details | branch
    _cache: dict = field(default_factory=dict, repr=False)

    def __post_init__(self):
        if self.period is None:
            self.period = default_period()

    @property
    def restricted_branches(self):
        if self.role in FULL_ROLES or not self.user_branch_ids:
            return None
        return list(self.user_branch_ids)

    def scoped(self, model, master=False):
        """Org-filtered query, branch-scoped when a branch is chosen or the
        user is restricted to specific branches. master=True keeps org-wide
        rows (branch_id NULL) visible."""
        qry = self.db.query(model).filter(model.org_id == self.org_id)
        if self.branch_id:
            if master:
                qry = qry.filter((model.branch_id == self.branch_id) | (model.branch_id.is_(None)))
            else:
                qry = qry.filter(model.branch_id == self.branch_id)
        elif self.restricted_branches:
            if master:
                qry = qry.filter(model.branch_id.in_(self.restricted_branches) | (model.branch_id.is_(None)))
            else:
                qry = qry.filter(model.branch_id.in_(self.restricted_branches))
        return qry

    def orders(self, period=None, include_cancelled=False):
        period = period or self.period
        qry = self.scoped(Order).filter(Order.created_at >= period.start_dt,
                                        Order.created_at < period.end_dt)
        rows = qry.all()
        if not include_cancelled:
            rows = [o for o in rows if o.status != "cancelled"]
        return rows

    def subtitle(self, period=None):
        p = period or self.period
        return f"{p.label} · {self.branch_name}"

    def catalog(self, model, master=True):
        key = model.__tablename__
        if key not in self._cache:
            self._cache[key] = self.scoped(model, master=master).all() \
                if hasattr(model, "org_id") else self.db.query(model).all()
        return self._cache[key]

    def branches(self):
        if "branches" not in self._cache:
            rows = self.db.query(Branch).filter(Branch.org_id == self.org_id).all()
            if self.restricted_branches:
                rows = [b for b in rows if b.id in self.restricted_branches]
            self._cache["branches"] = rows
        return self._cache["branches"]



def result(q, intent, answer, rep, data=None, follow_ups=None):
    if rep is None:
        # conversational / clarify answers: text only, no report card
        return {"intent": intent, "answer": answer, "report": None,
                "data": data or {},
                "follow_ups": follow_ups if follow_ups is not None
                else [f for f in FOLLOW_UPS.get(intent, [])][:4]}
    if q.chart_type == "table":
        rep = {**rep, "chart": None}
    elif q.chart_type in ("bar", "line", "donut") and rep.get("chart"):
        rep = {**rep, "chart": {**rep["chart"], "type": q.chart_type}}
    elif q.chart_type in ("bar", "line", "donut", "chart") and not rep.get("chart"):
        # build a chart from the first numeric table column
        rows, cols = rep["table"]["rows"], rep["table"]["columns"]
        for idx in range(1, len(cols)):
            vals = [r[idx] for r in rows if isinstance(r[idx], (int, float))]
            if len(vals) == len(rows) and rows:
                rep = {**rep, "chart": chart("bar" if q.chart_type == "chart" else q.chart_type, [r[0] for r in rows], vals)}
                break
    return {"intent": intent, "answer": answer, "report": rep, "data": data or {},
            "follow_ups": follow_ups if follow_ups is not None
            else [f for f in FOLLOW_UPS.get(intent, [])][:4]}


# -------------------------------------------------------- entity matching ---
_STOP = {"the", "and", "co", "company", "india", "restaurant", "restaurants", "route"}


def _tokens(name):
    return [t for t in re.split(r"[^a-z0-9]+", (name or "").lower()) if t and t not in _STOP]


def match_named(question, items, name_of=lambda x: x.name):
    """Longest-name substring match, then distinctive-token, then fuzzy."""
    q = question.lower()
    best, best_len = None, 0
    for item in items:
        name = (name_of(item) or "").lower()
        variants = {name}
        if "—" in name:
            variants.add(name.split("—")[-1].strip())
        if "-" in name:
            variants.add(name.split("-")[-1].strip())
        for v in variants:
            if len(v) >= 3 and v in q and len(v) > best_len:
                best, best_len = item, len(v)
    if best:
        return best
    q_words = set(re.split(r"[^a-z0-9]+", q))
    candidates = []
    for item in items:
        toks = [t for t in _tokens(name_of(item)) if len(t) >= 3]
        if toks and all(t in q_words for t in toks):
            candidates.append(item)
    if len(candidates) == 1:
        return candidates[0]
    # fuzzy single distinctive token (e.g. misspelt branch / item)
    scored = []
    for item in items:
        for tok in _tokens(name_of(item)):
            if len(tok) < 5:
                continue
            for word in q_words:
                if len(word) >= 5 and difflib.SequenceMatcher(None, tok, word).ratio() >= 0.86:
                    scored.append(item)
    uniq = {id(x): x for x in scored}
    return list(uniq.values())[0] if len(uniq) == 1 else None


def match_first_name(question, items):
    q_words = set(re.split(r"[^a-z0-9]+", question.lower()))
    hits = [i for i in items if _tokens(i.name) and _tokens(i.name)[0] in q_words
            and len(_tokens(i.name)[0]) >= 4]
    return hits[0] if len(hits) == 1 else None


def extract_top_n(q, default=5):
    m = re.search(r"\b(?:top|bottom|first|worst|best)\s+(\d+|" + "|".join(WORDS) + r")\b", q)
    if not m:
        m = re.search(r"\b(\d+)\s+(?:items|dishes|products|customers|employees)\b", q)
    if m:
        n = int(m.group(1)) if m.group(1).isdigit() else WORDS[m.group(1)]
        return max(1, min(50, n))
    return default


def extract_metric(q, default=None):
    if has(q, "profit", "profitable", "margin", "earnings per"):
        return "profit"
    if has(q, "quantity", "units", "qty", "sold", "selling", "sellers", "popular", "ordered"):
        return "quantity"
    if has(q, "revenue", "sales value", "value"):
        return "revenue"
    return default


# ------------------------------------------- conversation / clarification ---
def _norm(q):
    return re.sub(r"^[\s!.?,]+|[\s!.?,]+$", "", (q or "").strip().lower())


_THANKS_RE = re.compile(
    r"^(ok(ay)? |great |awesome |perfect |nice |cool |wow |alright )?"
    r"(thank(s| you)( so much| a lot| very much| again)?|thx|ty)"
    r"( for (that|this|your help|the help|helping( me)?|everything))?$")
_PRAISE_RE = re.compile(
    r"^(great|awesome|perfect|nice|cool|excellent|amazing|wonderful|superb|"
    r"fantastic|good job|great job|well done|nice work|love it)$")
_GREETING_RE = re.compile(
    r"^(hi|hello|hey|hiya|namaste|vanakkam|good (morning|afternoon|evening|day))"
    r"( there| team| everyone| all| easybillz| assistant| muse)?$|"
    r"^(nice|pleased|glad) to meet you$")
_BYE_RE = re.compile(
    r"^(bye|goodbye|good bye|see you( later| soon)?|see ya|good night|gtg|"
    r"got to go|that'?s all( for now)?|talk (to you )?later)$")
_SMALLTALK_RES = [re.compile(p) for p in (
    r"\bhow are you\b", r"\bhow'?s it going\b", r"\bhow is it going\b",
    r"\bhow do you feel\b", r"\bare you (ok|okay|alright|fine)\b",
    r"\bwhat'?s up\b", r"^sup$", r"\bhow was your day\b",
    r"\bwho are you\b", r"\bwhat('?s| is) your name\b",
    r"\bare you (a )?(robot|human|ai|bot|real)\b", r"\bwhat are you\b",
    r"\bhow old are you\b", r"\bwhere are you from\b",
    r"\btell me about yourself\b", r"\bwhat'?s the weather\b",
    r"\bweather (today|like|outside)\b",
    r"\bi('?m| am) (bored|tired|happy|sad|hungry)\b",
    r"\bdo you (like|love|eat|sleep)\b",
)]


def detect_conversation(q, detected=None):
    """Greeting/thanks/smalltalk intent, or None.

    Anchored patterns only fire when the greeting/thanks/bye is essentially
    the whole message, and looser small-talk phrases only when no data
    intent was detected — so "hi, what is revenue this month" and
    "thanks, show top items" still go to the data handlers.
    """
    norm = _norm(q)
    if not norm:
        return None
    if _THANKS_RE.match(norm) or _PRAISE_RE.match(norm):
        return "thanks"
    if _GREETING_RE.match(norm) or _BYE_RE.match(norm):
        return "greeting"
    if detected in (None, "unknown", "overview") and \
            any(r.search(norm) for r in _SMALLTALK_RES):
        return "smalltalk"
    return None


_METRIC_WORDS = ("revenue", "sales", "profit", "expense", "expenses", "stock",
                 "customer", "customers", "payment", "payments", "gst", "tax",
                 "item", "items", "menu", "attendance", "wastage", "purchase",
                 "purchases", "discount", "discounts", "refund", "refunds",
                 "dues", "loyalty", "feedback", "rating", "peak", "table",
                 "tables", "kitchen", "order", "orders", "supplier",
                 "suppliers", "employee", "employees", "salary", "inventory",
                 "food cost", "margin", "aov", "coupon", "coupons")
_PERIOD_TAIL = (r"( (for|in) )?(this month|last month|today|yesterday|this week|"
                r"last week|last \d+ days|this year|last year)?")
_CLARIFY_RES = [
    ("branch", re.compile(
        r"^(show me |give me |get me )?(a |the )?(branch|branches)"
        r"( report| details| summary| data)?" + _PERIOD_TAIL + r"$|"
        r"^(report|details|summary) for (the )?branch" + _PERIOD_TAIL + r"$")),
    ("compare", re.compile(
        r"^(compare|comparison|compare them|compare it|compare these|"
        r"compare those|do a comparison|show( me)?( a)? comparison)$")),
    ("details", re.compile(
        r"^(show me |give me |get me |i want |i need |please )?"
        r"(a |the |some |more |full )?(details|detailed report)"
        + _PERIOD_TAIL + r"( please)?$")),
    ("report", re.compile(
        r"^(show me |give me |get me |i want |i need |please )?"
        r"(a |the |some )?(report|data|analytics|insights|numbers)"
        + _PERIOD_TAIL + r"( please)?$")),
]


def detect_clarify(q, detected=None):
    """Clarify kind for genuinely ambiguous asks, or None.

    Only fires when no metric/topic is named, so "sales report",
    "compare branches" and "compare this month vs last month" keep their
    existing intents.
    """
    norm = _norm(q)
    if not norm or has(norm, "export", "download", "csv", "chart", "graph",
                       "as a table"):
        return None
    for kind, pattern in _CLARIFY_RES:
        if pattern.match(norm):
            return kind
    # e.g. "monthly report", "report for Anna Nagar branch": a report/details
    # ask with no metric and no other detected topic.
    if detected in ("unknown", "overview") and len(norm.split()) <= 8 and \
            has(norm, "report", "details") and not has(norm, *_METRIC_WORDS):
        return "details" if has(norm, "details") else "report"
    return None


# --------------------------------------------------------- intent routing ---
def detect_intent(q, ents):
    """q = lowercase question, ents = dict of matched entities (may be None)."""
    item, category = ents.get("item"), ents.get("category")
    if has(q, "why") and has(q, "down", "up", "drop", "dropped", "increase", "increased",
                              "decrease", "decreased", "fall", "fell", "rise", "rose",
                              "change", "changed", "revenue", "sales", "profit", "low", "high"):
        return "why_change"
    if has(q, "gst", "cgst", "sgst", "tax summary", "tax collected"):
        return "gst"
    if has(q, "kitchen", "kot", "ticket", "tickets", "preparing", "station", "delayed orders"):
        return "kitchen"
    if has(q, "table occupancy", "tables occupied", "occupied tables", "free tables",
           "tables free", "how many tables"):
        return "tables"
    if has(q, "peak hour", "peak hours", "busiest", "busy hours", "rush hour"):
        return "peak_hours"
    if has(q, "order type", "dine-in vs", "dine in vs", "takeaway vs", "delivery vs",
           "channel mix", "order mix"):
        return "order_types"
    if has(q, "refund", "refunds", "refunded"):
        return "refunds"
    if has(q, "supplier", "suppliers", "purchase", "purchases", "grn", "grns",
           "purchase order", "purchase orders", "po ", "pending pos") or ents.get("supplier"):
        if not has(q, "customer"):
            return "purchases"
    if has(q, "unpaid", "dues", "outstanding bills", "pending bills", "balance due",
           "yet to pay", "not paid"):
        return "dues"
    if has(q, "payment mix", "payments mix", "payment methods", "how did customers pay",
           "cash vs", "upi vs", "card vs", "cash card upi", "payment breakup",
           "payments", "payment") and not has(q, "salary", "supplier"):
        return "payments"
    if has(q, "discount", "discounts", "coupon", "coupons", "offer usage"):
        return "discounts"
    if has(q, "expiring", "expiry", "expire", "expires", "near expiry"):
        return "expiring"
    if has(q, "wastage", "waste", "wasted", "spoiled", "spoilage"):
        return "wastage"
    if has(q, "stock value", "inventory value", "value of stock", "worth of inventory"):
        return "inventory_value"
    if has(q, "low stock", "low in stock", "reorder", "running low", "out of stock",
           "inventory", "stock levels", "stock") :
        return "inventory_low"
    if has(q, "expense", "expenses", "pending approval", "pending approvals", "spending"):
        return "expenses"
    if has(q, "attendance", "present today", "absent", "who is present", "shifts",
           "shift today", "headcount", "how many employees", "how many staff",
           "salary cost", "salaries", "payroll", "employees", "staff") or ents.get("employee"):
        return "employees"
    if has(q, "feedback", "rating", "ratings", "reviews", "review"):
        return "feedback"
    if has(q, "loyalty", "points outstanding") or \
            (has(q, "customer", "customers") and not item):
        return "customer_detail" if ents.get("customer") else "customers"
    if ents.get("customer") and has(q, "spent", "spend", "visits", "points", "orders"):
        return "customer_detail"
    if has(q, "compare branches", "branch comparison", "which branch", "branch performance",
           "branches compared", "branch wise", "branch-wise") or \
            (has(q, "compare", "comparison", "vs", "versus") and has(q, "branch", "branches")):
        return "branch_comparison"
    if has(q, "food cost"):
        return "food_cost"
    item_words = has(q, "item", "items", "dish", "dishes", "product", "products", "menu item")
    if has(q, "profit", "profitable", "margin", "p&l", "pnl", "net profit", "gross profit") \
            and not item_words and not item:
        return "profit"
    if category and (has(q, "category", "categories") or has(q, "sales", "revenue", "sold", "performance")):
        return "category_performance"
    if has(q, "category", "categories"):
        return "category_performance"
    if item and has(q, "price", "cost of", "how much is", "rate", "available", "availability"):
        return "menu"
    if item or ents.get("item_search"):
        if has(q, "sold", "sales", "revenue", "how much", "how many", "performance", "profit") \
                or not has(q, "top", "best", "worst", "bottom"):
            return "item_detail"
    if has(q, "menu") and not has(q, "top", "best", "worst", "bottom", "selling", "profitable"):
        return "menu"
    if item_words or has(q, "best seller", "best sellers", "best selling", "top selling",
                         "worst selling", "slow moving", "fast moving") or \
            (has(q, "top", "bottom", "worst", "best") and has(q, "selling", "sold", "profitable")):
        return "item_performance"
    if has(q, "menu", "veg", "non-veg", "non veg", "available items", "price list"):
        return "menu"
    if has(q, "compare", "comparison", "vs", "versus", "growth", "change", "trend",
           "previous period", "last month vs", "this month vs"):
        return "sales_compare"
    if has(q, "revenue", "sales", "earn", "earned", "income", "orders", "order count",
           "aov", "average order", "how much did we", "how is business", "business doing",
           "turnover", "collection", "collections"):
        return "sales"
    if has(q, "help", "what can you do", "what can i ask", "options"):
        return "help"
    if has(q, "summary", "overview", "overall"):
        return "overview"
    return "unknown"


# ------------------------------------------------------------ aggregates ----
def order_totals(orders):
    revenue = sum(D(o.total) for o in orders)
    food_cost = sum(D(l.get("cost_price", 0)) * D(l.get("quantity", 1))
                    for o in orders for l in (o.items or []))
    return {"revenue": float(revenue), "orders": len(orders),
            "aov": float(revenue / len(orders)) if orders else 0.0,
            "food_cost": float(food_cost),
            "discount": float(sum(D(o.discount_amount) for o in orders)),
            "gst": float(sum(D(o.gst_amount) for o in orders)),
            "cgst": float(sum(D(o.cgst_amount) for o in orders)),
            "sgst": float(sum(D(o.sgst_amount) for o in orders)),
            "taxable": float(sum(D(o.taxable_amount) for o in orders))}


def item_aggregates(orders, category_names=None):
    agg = {}
    for o in orders:
        for l in o.items or []:
            name = l.get("name") or "Unknown"
            row = agg.setdefault(name, {"name": name, "quantity": 0.0, "revenue": 0.0,
                                        "cost": 0.0, "category_id": l.get("category_id")})
            qty = float(D(l.get("quantity", 1)))
            row["quantity"] += qty
            row["revenue"] += float(D(l.get("line_total", 0)))
            row["cost"] += float(D(l.get("cost_price", 0)) * D(l.get("quantity", 1)))
    for row in agg.values():
        row["profit"] = round(row["revenue"] - row["cost"], 2)
        row["revenue"] = round(row["revenue"], 2)
        row["quantity"] = int(row["quantity"]) if row["quantity"] == int(row["quantity"]) else row["quantity"]
        if category_names:
            row["category"] = category_names.get(row["category_id"], "Uncategorised")
    return agg


def expenses_total(q, period=None, status="approved"):
    period = period or q.period
    rows = q.scoped(Expense).filter(Expense.status == status,
                                    Expense.created_at >= period.start_dt,
                                    Expense.created_at < period.end_dt).all()
    return rows, float(sum(D(e.amount) for e in rows))


def daily_series(orders):
    series = defaultdict(float)
    counts = Counter()
    for o in orders:
        key = aware(o.created_at).date().isoformat()
        series[key] += float(D(o.total))
        counts[key] += 1
    return [(k, round(series[k], 2), counts[k]) for k in sorted(series)]


# ------------------------------------------------------- natural phrasing ---
_OPENERS = ["Here's what I found — ", "Sure — ", "Got it. ",
            "Happy to help with that. ", "Here's the picture: ",
            "Let me pull that up for you. ", "Of course — ",
            "Here's how it looks: "]
_CLOSERS = ["\n\nWant me to dig deeper into any part of this?",
            "\n\nAsk me for a different period or branch if that helps.",
            "\n\nAnything else you'd like to check?",
            "\n\nI can also break this down further — just ask.",
            "\n\nLet me know if you'd like this as a chart, table or CSV."]
# intents whose answers are already conversational / self-contained
_NO_DECORATE = NO_REPORT_INTENTS | {"help", "unknown", "restricted", "overview"}


def _pick(options, seed):
    digest = int(hashlib.sha256(seed.encode()).hexdigest(), 16)
    return options[digest % len(options)], digest


def decorate_answer(out, question):
    """Wrap a report answer in varied, natural phrasing.

    Deterministic per (question, intent) so the same ask reads the same way
    on retry, while different asks don't all sound identical. The handler's
    own sentence — every number in it — is preserved verbatim; the headline
    ₹ figure is bolded in place (the figure itself is unchanged).
    """
    if out["intent"] in _NO_DECORATE or not out.get("report"):
        return out
    answer = out["answer"]
    seed = f"{(question or '').strip().lower()}|{out['intent']}"
    opener, digest = _pick(_OPENERS, seed)
    closer = _CLOSERS[(digest // len(_OPENERS)) % len(_CLOSERS)]
    # bold the first ₹ figure (headline number) where present
    answer = re.sub(r"(₹[\d,]+(?:\.\d+)?)", r"**\1**", answer, count=1)
    parts = [opener + answer]
    insights = (out["report"] or {}).get("insights") or []
    for insight in insights:
        if insight and insight not in out["answer"]:
            parts.append(f"\n\n**In short:** {insight}")
            break
    parts.append(closer)
    out = dict(out)
    out["answer"] = "".join(parts)
    return out


# -------------------------------------------------------------- handlers ----
def h_sales(q):
    orders = q.orders()
    t = order_totals(orders)
    prev_t = order_totals(q.orders(q.period.prev))
    delta = pct_change(t["revenue"], prev_t["revenue"])
    series = daily_series(orders)
    today = Period("today", datetime.now(timezone.utc).date(),
                   datetime.now(timezone.utc).date() + timedelta(days=1))
    today_t = order_totals(q.orders(today))
    last30_t = order_totals(q.orders(default_period()))
    best_day = max(series, key=lambda r: r[1]) if series else None
    insights = []
    if delta is not None:
        insights.append(f"Revenue is {abs(delta):.1f}% {'up' if delta >= 0 else 'down'} "
                        f"vs the previous period ({money(prev_t['revenue'])}).")
    if best_day:
        insights.append(f"Best day: {best_day[0]} with {money(best_day[1])} from {best_day[2]} orders.")
    if not orders:
        insights.append("No orders recorded in this period — try a wider range, e.g. 'last 30 days'.")
    answer = (f"Revenue for {q.period.label} ({q.branch_name}): {money(t['revenue'])} "
              f"from {t['orders']} orders, average order value {money(t['aov'])}."
              + (f" That is {delta:+.1f}% vs the previous period ({money(prev_t['revenue'])})."
                 if delta is not None else ""))
    rep = report("Sales summary", q.subtitle(),
                 [kpi("Revenue", t["revenue"], "inr", delta),
                  kpi("Orders", t["orders"], "number",
                      pct_change(t["orders"], prev_t["orders"])),
                  kpi("Avg order value", t["aov"], "inr",
                      pct_change(t["aov"], prev_t["aov"])),
                  kpi("Today's revenue", today_t["revenue"])],
                 ["Date", "Revenue (₹)", "Orders"],
                 [[d, rev, c] for d, rev, c in series],
                 chart("line", [d for d, _, _ in series], [r for _, r, _ in series]),
                 insights)
    data = {"revenue": t["revenue"], "orders": t["orders"], "aov": round(t["aov"], 2),
            "previous_revenue": prev_t["revenue"], "change_percent": delta,
            "today_revenue": today_t["revenue"], "today_orders": today_t["orders"],
            "revenue_30d": last30_t["revenue"], "orders_30d": last30_t["orders"],
            "aov_30d": round(last30_t["aov"], 2)}
    return result(q, "sales", answer, rep, data)


def h_sales_compare(q):
    cur_orders, prev_orders = q.orders(), q.orders(q.period.prev)
    cur, prev = order_totals(cur_orders), order_totals(prev_orders)
    delta = pct_change(cur["revenue"], prev["revenue"]) or 0.0
    label_cur = q.period.label
    label_prev = "previous period"
    if q.period.label == "this month":
        label_prev = "last month"
    elif q.period.label == "last month":
        label_prev = "month before last"
    elif q.period.label == "this week":
        label_prev = "last week"
    answer = (f"{label_cur.capitalize()}: {money(cur['revenue'])} from {cur['orders']} orders. "
              f"{label_prev.capitalize()}: {money(prev['revenue'])} from {prev['orders']} orders "
              f"({delta:+.1f}%). Average order value {money(cur['aov'])} vs {money(prev['aov'])}.")
    rows = [[label_cur.capitalize(), cur["revenue"], cur["orders"], round(cur["aov"], 2)],
            [label_prev.capitalize(), prev["revenue"], prev["orders"], round(prev["aov"], 2)]]
    rep = report("Period comparison", q.subtitle(),
                 [kpi("Revenue", cur["revenue"], "inr", delta),
                  kpi("Previous revenue", prev["revenue"]),
                  kpi("Orders", cur["orders"], "number", pct_change(cur["orders"], prev["orders"])),
                  kpi("Avg order value", cur["aov"], "inr", pct_change(cur["aov"], prev["aov"]))],
                 ["Period", "Revenue (₹)", "Orders", "AOV (₹)"], rows,
                 chart("bar", [r[0] for r in rows], [r[1] for r in rows]),
                 [f"Revenue changed by {money(cur['revenue'] - prev['revenue'])} "
                  f"({delta:+.1f}%) vs {label_prev}.",
                  "Ask 'why did revenue change?' for a breakdown of the drivers."])
    data = {"revenue": cur["revenue"], "orders": cur["orders"],
            "previous_revenue": prev["revenue"], "previous_orders": prev["orders"],
            "change_percent": round(delta, 2)}
    if q.period.label in ("this month", "last 30 days"):
        # legacy keys for "compare this month vs last month"
        this_m = parse_period("this month")
        cur_m = order_totals(q.orders(this_m))
        prev_m = order_totals(q.orders(this_m.prev))
        data.update({"this_month_revenue": cur_m["revenue"], "this_month_orders": cur_m["orders"],
                     "last_month_revenue": prev_m["revenue"], "last_month_orders": prev_m["orders"],
                     "change_percent": round(pct_change(cur_m["revenue"], prev_m["revenue"]) or 0.0, 2)})
    return result(q, "sales_compare", answer, rep, data)


def h_why_change(q):
    cur_orders, prev_orders = q.orders(), q.orders(q.period.prev)
    cur, prev = order_totals(cur_orders), order_totals(prev_orders)
    delta = pct_change(cur["revenue"], prev["revenue"])
    cur_items, prev_items = item_aggregates(cur_orders), item_aggregates(prev_orders)
    item_changes = []
    for name in set(cur_items) | set(prev_items):
        c = cur_items.get(name, {"revenue": 0, "quantity": 0})
        p = prev_items.get(name, {"revenue": 0, "quantity": 0})
        item_changes.append((name, round(c["revenue"] - p["revenue"], 2),
                             c["quantity"], p["quantity"]))
    item_changes.sort(key=lambda x: x[1])
    branch_rows = []
    for b in q.branches():
        c = sum(float(D(o.total)) for o in cur_orders if o.branch_id == b.id)
        p = sum(float(D(o.total)) for o in prev_orders if o.branch_id == b.id)
        branch_rows.append((b.name, round(c, 2), round(p, 2), round(c - p, 2)))
    direction = "up" if (delta or 0) >= 0 else "down"
    if delta is None:
        answer = (f"Revenue for {q.period.label}: {money(cur['revenue'])} from "
                  f"{cur['orders']} orders. There is no data in the previous period "
                  f"to compare against, so I can't explain a change yet.")
        rep = report("Why revenue changed", q.subtitle(),
                     [kpi("Revenue", cur["revenue"]), kpi("Orders", cur["orders"], "number")],
                     ["Item", "Revenue change (₹)", "Qty now", "Qty before"], [], None,
                     ["Ask again once there is a previous period of data."])
        return result(q, "why_change", answer, rep,
                      {"revenue": cur["revenue"], "previous_revenue": prev["revenue"],
                       "change_percent": None})
    drivers = []
    order_delta = pct_change(cur["orders"], prev["orders"])
    aov_delta = pct_change(cur["aov"], prev["aov"])
    if order_delta is not None:
        drivers.append(f"order count {cur['orders']} vs {prev['orders']} ({order_delta:+.1f}%)")
    if aov_delta is not None:
        drivers.append(f"average order value {money(cur['aov'])} vs {money(prev['aov'])} ({aov_delta:+.1f}%)")
    worst = [x for x in item_changes if x[1] < 0][:3]
    best = [x for x in reversed(item_changes) if x[1] > 0][:3]
    answer = (f"Revenue is {direction} {abs(delta or 0):.1f}% for {q.period.label}: "
              f"{money(cur['revenue'])} vs {money(prev['revenue'])} in the previous period. "
              f"Main drivers: {'; '.join(drivers) if drivers else 'not enough data'}."
              + (f" Biggest item drops: " + ", ".join(f"{n} ({money(d)})" for n, d, _, _ in worst) + "."
                 if worst else "")
              + (f" Biggest item gains: " + ", ".join(f"{n} (+{money(d)})" for n, d, _, _ in best) + "."
                 if best else ""))
    rows = [[n, d, cq, pq] for n, d, cq, pq in
            sorted(item_changes, key=lambda x: -abs(x[1]))[:10]]
    insights = [f"{name}: {money(c)} vs {money(p)} ({money(d) if d >= 0 else '-' + money(-d)})"
                for name, c, p, d in branch_rows]
    rep = report("Why revenue changed", q.subtitle(),
                 [kpi("Revenue", cur["revenue"], "inr", delta),
                  kpi("Previous revenue", prev["revenue"]),
                  kpi("Orders", cur["orders"], "number", order_delta),
                  kpi("Avg order value", cur["aov"], "inr", aov_delta)],
                 ["Item", "Revenue change (₹)", "Qty now", "Qty before"], rows,
                 chart("bar", [r[0] for r in rows], [r[1] for r in rows]),
                 insights or ["Only one branch in scope."])
    data = {"revenue": cur["revenue"], "previous_revenue": prev["revenue"],
            "change_percent": delta, "orders": cur["orders"],
            "previous_orders": prev["orders"], "aov": round(cur["aov"], 2),
            "previous_aov": round(prev["aov"], 2),
            "item_changes": [{"name": n, "revenue_change": d} for n, d, _, _ in rows],
            "branch_changes": [{"branch": n, "revenue": c, "previous_revenue": p, "change": d}
                               for n, c, p, d in branch_rows]}
    return result(q, "why_change", answer, rep, data)


def _item_rows(q, orders):
    cat_names = {c.id: c.name for c in q.catalog(Category)}
    agg = item_aggregates(orders, cat_names)
    if q.entity and q.entity_is_search:
        agg = {k: v for k, v in agg.items() if q.entity.lower() in k.lower()}
    return agg


def h_item_performance(q):
    metric = q.metric if q.metric in ("quantity", "revenue", "profit") else "quantity"
    agg = _item_rows(q, q.orders())
    items = sorted(agg.values(), key=lambda x: x[metric], reverse=not q.ascending)
    top = items[:q.top_n]
    prev_agg = _item_rows(q, q.orders(q.period.prev)) if q.compare else {}
    word = {"quantity": "quantity sold", "revenue": "revenue", "profit": "gross profit"}[metric]
    if top:
        lead = top[0]
        answer = (f"{'Bottom' if q.ascending else 'Top'} {len(top)} items by {word} "
                  f"({q.period.label}, {q.branch_name}). "
                  f"{'Lowest' if q.ascending else 'Leading'}: {lead['name']} — "
                  f"{num(lead['quantity'])} sold, {money(lead['revenue'])} revenue"
                  + (f", {money(lead['profit'])} gross profit." if q.role in FULL_ROLES else "."))
    else:
        answer = f"No item sales recorded for {q.period.label} ({q.branch_name})."
    cols = ["Item", "Category", "Qty sold", "Revenue (₹)"] + \
           (["Gross profit (₹)"] if q.role in FULL_ROLES else [])
    rows = [[i["name"], i.get("category", ""), i["quantity"], i["revenue"]] +
            ([i["profit"]] if q.role in FULL_ROLES else []) for i in top]
    total_rev = sum(i["revenue"] for i in items)
    insights = []
    if top and total_rev:
        insights.append(f"{top[0]['name']} contributes "
                        f"{top[0]['revenue'] / total_rev * 100:.1f}% of item revenue.")
    if q.compare and top:
        for i in top[:3]:
            p = prev_agg.get(i["name"], {}).get(metric, 0)
            d = pct_change(i[metric], p)
            if d is not None:
                insights.append(f"{i['name']}: {word} {d:+.1f}% vs previous period.")
    rep = report(f"Item performance by {word}", q.subtitle(),
                 [kpi("Items sold (units)", sum(i["quantity"] for i in items), "number"),
                  kpi("Item revenue", total_rev)] +
                 ([kpi("Gross profit", sum(i["profit"] for i in items))]
                  if q.role in FULL_ROLES else []),
                 cols, rows,
                 chart("bar", [i["name"] for i in top], [i[metric] for i in top],
                       money_flag=metric != "quantity"),
                 insights)
    by_profit = sorted(items, key=lambda x: -x["profit"])[:10]
    data = {"items": [{"name": i["name"], "quantity": i["quantity"],
                       "revenue": i["revenue"], "profit": i["profit"]} for i in top],
            "metric": metric}
    if q.role in FULL_ROLES:
        data["items_by_profit"] = [{"name": i["name"], "quantity": i["quantity"],
                                    "revenue": i["revenue"], "profit": i["profit"]}
                                   for i in by_profit]
        last30 = order_totals(q.orders(default_period()))
        _, exp30 = expenses_total(q, default_period())
        data["net_profit_30d"] = round(last30["revenue"] - last30["food_cost"] - exp30, 2)
    q.metric = metric
    return result(q, "item_performance", answer, rep, data)


def h_item_detail(q):
    agg = _item_rows(q, q.orders())
    if q.entity_is_search and q.entity:
        matched = list(agg.values())
        qty = sum(i["quantity"] for i in matched)
        rev = sum(i["revenue"] for i in matched)
        profit = sum(i["profit"] for i in matched)
        answer = (f"Items matching '{q.entity}' sold {num(qty)} units for {money(rev)} "
                  f"in {q.period.label} ({q.branch_name})"
                  + (f", gross profit {money(profit)}." if q.role in FULL_ROLES else ".")
                  + (" Breakdown: " + ", ".join(f"{i['name']} {num(i['quantity'])}"
                                                for i in matched) + "." if matched else
                     " No sales found in this period."))
        rows = [[i["name"], i["quantity"], i["revenue"]] +
                ([i["profit"]] if q.role in FULL_ROLES else []) for i in matched]
        rep = report(f"'{q.entity}' items", q.subtitle(),
                     [kpi("Qty sold", qty, "number"), kpi("Revenue", rev)],
                     ["Item", "Qty sold", "Revenue (₹)"] +
                     (["Gross profit (₹)"] if q.role in FULL_ROLES else []), rows,
                     chart("bar", [i["name"] for i in matched], [i["quantity"] for i in matched], False),
                     [])
        return result(q, "item_detail", answer, rep,
                      {"entity": q.entity, "quantity": qty, "revenue": round(rev, 2)})
    row = agg.get(q.entity)
    product = next((p for p in q.catalog(Product) if p.name == q.entity), None)
    prev = _item_rows(q, q.orders(q.period.prev)).get(q.entity, {})
    if not row:
        answer = (f"No sales of {q.entity} recorded in {q.period.label} ({q.branch_name})."
                  + (f" Menu price is {money(product.price)}." if product else ""))
        rep = report(q.entity or "Item", q.subtitle(),
                     [kpi("Qty sold", 0, "number"), kpi("Revenue", 0)],
                     ["Metric", "Value"], [["Qty sold", 0], ["Revenue (₹)", 0]], None,
                     ["Try a wider period, e.g. 'last 30 days'."])
        return result(q, "item_detail", answer, rep,
                      {"entity": q.entity, "quantity": 0, "revenue": 0})
    delta = pct_change(row["quantity"], prev.get("quantity", 0))
    answer = (f"{q.entity}: {num(row['quantity'])} sold in {q.period.label} ({q.branch_name}), "
              f"{money(row['revenue'])} revenue"
              + (f", {money(row['profit'])} gross profit" if q.role in FULL_ROLES else "")
              + (f". Quantity is {delta:+.1f}% vs the previous period." if delta is not None else "."))
    rows = [["Qty sold", row["quantity"]], ["Revenue (₹)", row["revenue"]]] + \
           ([["Gross profit (₹)", row["profit"]]] if q.role in FULL_ROLES else []) + \
           ([["Menu price (₹)", float(D(product.price))]] if product else [])
    rep = report(q.entity, q.subtitle(),
                 [kpi("Qty sold", row["quantity"], "number", delta),
                  kpi("Revenue", row["revenue"], "inr",
                      pct_change(row["revenue"], prev.get("revenue", 0)))],
                 ["Metric", "Value"], rows,
                 chart("bar", ["Qty sold", "Revenue (₹)"], [row["quantity"], row["revenue"]]),
                 [f"Category: {row.get('category', 'Uncategorised')}"] if row.get("category") else [])
    return result(q, "item_detail", answer, rep,
                  {"entity": q.entity, "quantity": row["quantity"],
                   "revenue": row["revenue"], "profit": row["profit"]})


def h_category_performance(q):
    cat_names = {c.id: c.name for c in q.catalog(Category)}
    agg = item_aggregates(q.orders(), cat_names)
    cats = {}
    for row in agg.values():
        c = cats.setdefault(row.get("category", "Uncategorised"),
                            {"name": row.get("category", "Uncategorised"),
                             "quantity": 0, "revenue": 0.0, "profit": 0.0})
        c["quantity"] += row["quantity"]; c["revenue"] += row["revenue"]; c["profit"] += row["profit"]
    metric = q.metric if q.metric in ("quantity", "revenue", "profit") else "revenue"
    rows_all = sorted(cats.values(), key=lambda x: -x[metric])
    if q.entity:
        rows_all = [r for r in rows_all if r["name"].lower() == q.entity.lower()] or rows_all
    total = sum(r["revenue"] for r in cats.values())
    if rows_all:
        lead = rows_all[0]
        share = lead["revenue"] / total * 100 if total else 0
        answer = (f"Category performance ({q.period.label}, {q.branch_name}): "
                  f"{lead['name']} leads with {money(lead['revenue'])} "
                  f"({share:.1f}% of item revenue, {num(lead['quantity'])} units).")
        if q.entity and len(rows_all) == 1:
            answer = (f"{lead['name']} category: {money(lead['revenue'])} revenue, "
                      f"{num(lead['quantity'])} units in {q.period.label} ({q.branch_name})"
                      + (f", gross profit {money(lead['profit'])}." if q.role in FULL_ROLES else "."))
    else:
        answer = f"No category sales recorded for {q.period.label} ({q.branch_name})."
    cols = ["Category", "Qty sold", "Revenue (₹)", "Share %"] + \
           (["Gross profit (₹)"] if q.role in FULL_ROLES else [])
    rows = [[r["name"], r["quantity"], round(r["revenue"], 2),
             round(r["revenue"] / total * 100, 1) if total else 0] +
            ([round(r["profit"], 2)] if q.role in FULL_ROLES else []) for r in rows_all]
    rep = report("Category performance", q.subtitle(),
                 [kpi("Item revenue", total), kpi("Categories", len(cats), "number")],
                 cols, rows,
                 chart("donut", [r["name"] for r in rows_all],
                       [round(r["revenue"], 2) for r in rows_all]),
                 [f"{r['name']}: {r['revenue'] / total * 100:.1f}% of revenue"
                  for r in rows_all[:3]] if total else [])
    q.metric = metric
    return result(q, "category_performance", answer, rep,
                  {"categories": [{"name": r["name"], "quantity": r["quantity"],
                                    "revenue": round(r["revenue"], 2),
                                    "profit": round(r["profit"], 2)} for r in rows_all]})


def h_profit(q):
    t = order_totals(q.orders())
    _, exp = expenses_total(q)
    gross = t["revenue"] - t["food_cost"]
    net = gross - exp
    margin = net / t["revenue"] * 100 if t["revenue"] else 0
    food_pct = t["food_cost"] / t["revenue"] * 100 if t["revenue"] else 0
    prev_t = order_totals(q.orders(q.period.prev))
    _, prev_exp = expenses_total(q, q.period.prev)
    prev_net = prev_t["revenue"] - prev_t["food_cost"] - prev_exp
    answer = (f"P&L for {q.period.label} ({q.branch_name}): revenue {money(t['revenue'])}, "
              f"food cost {money(t['food_cost'])} ({food_pct:.1f}%), approved expenses "
              f"{money(exp)}, net profit {money(net)} ({margin:.1f}% margin).")
    rows = [["Revenue", t["revenue"]], ["Food cost", -round(t["food_cost"], 2)],
            ["Gross profit", round(gross, 2)], ["Approved expenses", -round(exp, 2)],
            ["Net profit", round(net, 2)]]
    rep = report("Profit & loss summary", q.subtitle(),
                 [kpi("Revenue", t["revenue"], "inr", pct_change(t["revenue"], prev_t["revenue"])),
                  kpi("Food cost", t["food_cost"]),
                  kpi("Approved expenses", exp),
                  kpi("Net profit", net, "inr", pct_change(net, prev_net)),
                  kpi("Net margin", margin, "percent")],
                 ["Line", "Amount (₹)"], rows,
                 chart("bar", [r[0] for r in rows], [r[1] for r in rows]),
                 [f"Food cost is {food_pct:.1f}% of revenue.",
                  f"Previous period net profit: {money(prev_net)}."])
    last30 = order_totals(q.orders(default_period()))
    _, exp30 = expenses_total(q, default_period())
    data = {"revenue": t["revenue"], "food_cost": round(t["food_cost"], 2),
            "expenses": round(exp, 2), "gross_profit": round(gross, 2),
            "net_profit": round(net, 2), "margin_percent": round(margin, 2),
            "food_cost_percent": round(food_pct, 2),
            "net_profit_30d": round(last30["revenue"] - last30["food_cost"] - exp30, 2)}
    return result(q, "profit", answer, rep, data)


def h_food_cost(q):
    t = order_totals(q.orders())
    pct = t["food_cost"] / t["revenue"] * 100 if t["revenue"] else 0
    last30 = order_totals(q.orders(default_period()))
    pct30 = last30["food_cost"] / last30["revenue"] * 100 if last30["revenue"] else 0
    answer = (f"Food cost is {pct:.1f}% of revenue for {q.period.label} ({q.branch_name}): "
              f"{money(t['food_cost'])} of {money(t['revenue'])}.")
    rep = report("Food cost", q.subtitle(),
                 [kpi("Food cost %", pct, "percent"), kpi("Food cost", t["food_cost"]),
                  kpi("Revenue", t["revenue"])],
                 ["Metric", "Value"],
                 [["Food cost (₹)", round(t["food_cost"], 2)],
                  ["Revenue (₹)", t["revenue"]], ["Food cost %", round(pct, 2)]],
                 chart("donut", ["Food cost", "Gross margin"],
                       [round(t["food_cost"], 2), round(t["revenue"] - t["food_cost"], 2)]),
                 ["Healthy food cost for most restaurants is roughly 28–35% of revenue."
                  if pct else "No sales in this period to compute food cost %."])
    data = {"revenue_30d": last30["revenue"], "food_cost_30d": round(last30["food_cost"], 2),
            "food_cost_percent": round(pct30, 2), "revenue": t["revenue"],
            "food_cost": round(t["food_cost"], 2), "period_food_cost_percent": round(pct, 2)}
    return result(q, "food_cost", answer, rep, data)


def h_expenses(q):
    rows, total = expenses_total(q)
    pending = q.scoped(Expense).filter(Expense.status == "pending").all()
    by_cat = Counter()
    for e in rows:
        by_cat[e.category_name or "Uncategorised"] += float(D(e.amount))
    cat_rows = sorted(by_cat.items(), key=lambda x: -x[1])
    prev_rows, prev_total = expenses_total(q, q.period.prev)
    answer = (f"Approved expenses for {q.period.label} ({q.branch_name}): {money(total)} "
              f"across {len(rows)} entries"
              + (f". Largest category: {cat_rows[0][0]} ({money(cat_rows[0][1])})." if cat_rows else ".")
              + (f" {len(pending)} expense(s) totalling "
                 f"{money(sum(float(D(e.amount)) for e in pending))} are pending approval."
                 if pending else " No expenses are pending approval."))
    table_rows = [[c, round(v, 2)] for c, v in cat_rows] + \
                 [[f"Pending: {e.title}", float(D(e.amount))] for e in pending[:10]]
    rep = report("Expenses by category", q.subtitle(),
                 [kpi("Approved expenses", total, "inr", pct_change(total, prev_total)),
                  kpi("Entries", len(rows), "number"),
                  kpi("Pending approval", sum(float(D(e.amount)) for e in pending))],
                 ["Category / pending item", "Amount (₹)"], table_rows,
                 chart("bar", [c for c, _ in cat_rows], [round(v, 2) for _, v in cat_rows]),
                 [f"Previous period approved expenses: {money(prev_total)}."])
    data = {"expenses": round(total, 2), "expenses_30d": round(expenses_total(q, default_period())[1], 2),
            "by_category": [{"category": c, "amount": round(v, 2)} for c, v in cat_rows],
            "pending_count": len(pending),
            "pending_amount": round(sum(float(D(e.amount)) for e in pending), 2)}
    return result(q, "expenses", answer, rep, data)


def h_inventory_low(q):
    rows = low_stock_rows(q.db, q.org_id, q.branch_id)
    if not q.branch_id and q.restricted_branches:
        rows = [r for r in rows if r["branch_id"] in q.restricted_branches]
    branch_names = {b.id: b.name for b in q.branches()}
    answer = (f"{len(rows)} ingredient(s) are at or below reorder level"
              f"{' at ' + q.branch_name if q.branch_id else ''}: " +
              (", ".join(f"{r['name']} ({num(r['quantity'])} {r['unit']}, reorder "
                         f"{num(r['reorder_level'])})" for r in rows[:8]) or "none") + ".")
    table = [[r["name"], r["quantity"], r["unit"], r["reorder_level"],
              branch_names.get(r["branch_id"], "")] for r in rows]
    rep = report("Low stock", q.branch_name,
                 [kpi("Low-stock ingredients", len(rows), "number")],
                 ["Ingredient", "Qty", "Unit", "Reorder level", "Branch"], table,
                 chart("bar", [r["name"] for r in rows[:10]],
                       [r["quantity"] for r in rows[:10]], False),
                 ["Reorder soon to avoid running out during service."] if rows
                 else ["All ingredients are above reorder level."])
    return result(q, "inventory_low", answer, rep, {"low_stock": rows})


def _stock_rows(q):
    stocks = q.scoped(Stock).all()
    ingredients = {i.id: i for i in q.catalog(Ingredient)}
    rows = []
    for s in stocks:
        ing = ingredients.get(s.ingredient_id)
        if not ing:
            continue
        qty = float(D(s.quantity))
        rows.append({"name": ing.name, "unit": ing.unit, "quantity": qty,
                     "cost_per_unit": float(D(ing.cost_per_unit)),
                     "value": round(qty * float(D(ing.cost_per_unit)), 2),
                     "reorder_level": float(D(ing.reorder_level)),
                     "branch_id": s.branch_id})
    return rows


def h_inventory_value(q):
    rows = _stock_rows(q)
    total = sum(r["value"] for r in rows)
    by_name = {}
    for r in rows:
        agg = by_name.setdefault(r["name"], {"name": r["name"], "quantity": 0,
                                             "unit": r["unit"], "value": 0.0})
        agg["quantity"] += r["quantity"]; agg["value"] += r["value"]
    top = sorted(by_name.values(), key=lambda x: -x["value"])[:q.top_n if q.top_n > 5 else 10]
    answer = (f"Stock value ({q.branch_name}): {money(total)} across "
              f"{len(by_name)} ingredients"
              + (f". Highest value: {top[0]['name']} ({money(top[0]['value'])})." if top else "."))
    rep = report("Stock value", q.branch_name,
                 [kpi("Stock value", total), kpi("Ingredients", len(by_name), "number")],
                 ["Ingredient", "Qty", "Unit", "Value (₹)"],
                 [[r["name"], round(r["quantity"], 3), r["unit"], round(r["value"], 2)] for r in top],
                 chart("bar", [r["name"] for r in top], [round(r["value"], 2) for r in top]),
                 [])
    return result(q, "inventory_value", answer, rep,
                  {"stock_value": round(total, 2), "ingredients": len(by_name)})


def h_expiring(q):
    today = datetime.now(timezone.utc).date()
    horizon = today + timedelta(days=7)
    batches = q.scoped(StockBatch).all()
    ingredients = {i.id: i for i in q.catalog(Ingredient)}
    rows = []
    for b in batches:
        if not b.expiry_date:
            continue
        try:
            expiry = date.fromisoformat(str(b.expiry_date)[:10])
        except ValueError:
            continue
        if expiry <= horizon:
            ing = ingredients.get(b.ingredient_id)
            rows.append({"ingredient": ing.name if ing else "Unknown",
                         "batch": b.batch_code, "quantity": float(D(b.quantity)),
                         "unit": ing.unit if ing else "",
                         "expiry_date": expiry.isoformat(),
                         "days_left": (expiry - today).days,
                         "value": round(float(D(b.quantity)) * float(D(b.cost_per_unit)), 2)})
    rows.sort(key=lambda r: r["days_left"])
    expired = [r for r in rows if r["days_left"] < 0]
    if rows:
        answer = (f"{len(rows)} batch(es) expire within 7 days"
                  + (f", {len(expired)} already expired" if expired else "") + ": " +
                  ", ".join(f"{r['ingredient']} batch {r['batch']} "
                            f"({'expired ' + str(-r['days_left']) + 'd ago' if r['days_left'] < 0 else 'in ' + str(r['days_left']) + 'd'})"
                            for r in rows[:6]) + ".")
    else:
        answer = ("No stock batches expire within the next 7 days"
                  + ("." if batches else " (no batches with expiry dates are recorded yet)."))
    rep = report("Expiring soon (7 days)", q.branch_name,
                 [kpi("Batches expiring", len(rows), "number"),
                  kpi("Already expired", len(expired), "number"),
                  kpi("Value at risk", sum(r["value"] for r in rows))],
                 ["Ingredient", "Batch", "Qty", "Unit", "Expiry", "Days left"],
                 [[r["ingredient"], r["batch"], r["quantity"], r["unit"],
                   r["expiry_date"], r["days_left"]] for r in rows],
                 chart("bar", [r["ingredient"] for r in rows[:10]],
                       [r["value"] for r in rows[:10]]),
                 ["Use earliest-expiry batches first (FEFO)."] if rows else [])
    return result(q, "expiring", answer, rep, {"expiring": rows})


def h_wastage(q):
    rows = q.scoped(Wastage).filter(Wastage.created_at >= q.period.start_dt,
                                    Wastage.created_at < q.period.end_dt).all()
    ingredients = {i.id: i for i in q.catalog(Ingredient)}
    total = sum(float(D(r.cost)) for r in rows)
    by_ing, by_reason = Counter(), Counter()
    for r in rows:
        name = ingredients[r.ingredient_id].name if r.ingredient_id in ingredients else "Unknown"
        by_ing[name] += float(D(r.cost))
        by_reason[r.reason or "Unspecified"] += float(D(r.cost))
    last30 = q.scoped(Wastage).filter(
        Wastage.created_at >= default_period().start_dt).all()
    answer = (f"Wastage for {q.period.label} ({q.branch_name}): {len(rows)} entries "
              f"costing {money(total)}"
              + (f". Biggest: {by_ing.most_common(1)[0][0]} "
                 f"({money(by_ing.most_common(1)[0][1])}); main reason: "
                 f"{by_reason.most_common(1)[0][0]}." if rows else "."))
    rep = report("Wastage", q.subtitle(),
                 [kpi("Wastage cost", total), kpi("Entries", len(rows), "number")],
                 ["Ingredient", "Cost (₹)"],
                 [[n, round(v, 2)] for n, v in by_ing.most_common()],
                 chart("bar", [n for n, _ in by_ing.most_common(8)],
                       [round(v, 2) for _, v in by_ing.most_common(8)]),
                 [f"By reason: " + ", ".join(f"{r} {money(v)}"
                                             for r, v in by_reason.most_common())] if rows else [])
    data = {"wastage_entries": len(rows), "wastage_cost": round(total, 2),
            "wastage_cost_30d": round(sum(float(D(r.cost)) for r in last30), 2),
            "by_ingredient": [{"name": n, "cost": round(v, 2)} for n, v in by_ing.most_common()],
            "by_reason": [{"reason": r, "cost": round(v, 2)} for r, v in by_reason.most_common()]}
    return result(q, "wastage", answer, rep, data)


def h_purchases(q):
    suppliers = {s.id: s.name for s in q.catalog(Supplier)}
    invoices = q.scoped(PurchaseInvoice).all()
    period_invoices = [i for i in invoices
                       if q.period.start_dt <= aware(i.created_at) < q.period.end_dt]
    pos = q.scoped(PurchaseOrder).all()
    pending_pos = [p for p in pos if p.status in ("draft", "sent", "partially_received")]
    grns = [g for g in q.scoped(GRN).all()
            if q.period.start_dt <= aware(g.created_at) < q.period.end_dt]
    unpaid = [i for i in invoices if float(D(i.total)) > float(D(i.paid_amount))]
    dues = sum(float(D(i.total)) - float(D(i.paid_amount)) for i in unpaid)
    spend_by_supplier = Counter()
    for i in period_invoices:
        spend_by_supplier[suppliers.get(i.supplier_id, "Unknown")] += float(D(i.total))
    if q.entity:  # specific supplier
        spend = spend_by_supplier.get(q.entity, 0.0)
        sup_unpaid = [i for i in unpaid if suppliers.get(i.supplier_id) == q.entity]
        sup_due = sum(float(D(i.total)) - float(D(i.paid_amount)) for i in sup_unpaid)
        answer = (f"{q.entity}: purchase invoices of {money(spend)} in {q.period.label}, "
                  f"{len(sup_unpaid)} unpaid invoice(s) with {money(sup_due)} due.")
        rows = [[i.invoice_number, float(D(i.total)), float(D(i.paid_amount)),
                 round(float(D(i.total)) - float(D(i.paid_amount)), 2), i.status]
                for i in invoices if suppliers.get(i.supplier_id) == q.entity]
        rep = report(f"Supplier — {q.entity}", q.subtitle(),
                     [kpi("Invoiced (period)", spend), kpi("Due", sup_due)],
                     ["Invoice", "Total (₹)", "Paid (₹)", "Due (₹)", "Status"], rows,
                     chart("bar", [r[0] for r in rows], [r[1] for r in rows]), [])
        return result(q, "purchases", answer, rep,
                      {"supplier": q.entity, "spend": round(spend, 2), "due": round(sup_due, 2)})
    answer = (f"Purchases ({q.period.label}, {q.branch_name}): "
              f"{money(sum(spend_by_supplier.values()))} invoiced across "
              f"{len(period_invoices)} invoice(s), {len(grns)} GRN(s) received. "
              f"{len(pending_pos)} purchase order(s) pending, and {money(dues)} is due "
              f"to suppliers across {len(unpaid)} unpaid invoice(s).")
    rows = [[name, round(v, 2)] for name, v in spend_by_supplier.most_common()]
    insights = [f"Pending PO {p.po_number} ({suppliers.get(p.supplier_id, '')}, "
                f"{money(p.total)}, {p.status})" for p in pending_pos[:5]]
    insights += [f"Unpaid {i.invoice_number} ({suppliers.get(i.supplier_id, '')}): "
                 f"{money(float(D(i.total)) - float(D(i.paid_amount)))} due"
                 + (f" by {i.due_date}" if i.due_date else "") for i in unpaid[:5]]
    rep = report("Purchases & suppliers", q.subtitle(),
                 [kpi("Invoiced (period)", sum(spend_by_supplier.values())),
                  kpi("Supplier dues", dues),
                  kpi("Pending POs", len(pending_pos), "number"),
                  kpi("GRNs (period)", len(grns), "number")],
                 ["Supplier", "Invoiced (₹)"], rows,
                 chart("bar", [r[0] for r in rows], [r[1] for r in rows]), insights)
    data = {"spend_by_supplier": [{"supplier": n, "amount": round(v, 2)}
                                  for n, v in spend_by_supplier.most_common()],
            "supplier_dues": round(dues, 2), "unpaid_invoices": len(unpaid),
            "pending_pos": len(pending_pos), "grns": len(grns)}
    return result(q, "purchases", answer, rep, data)


def h_employees(q):
    employees = [e for e in q.catalog(Employee) if e.is_active]
    today = datetime.now(timezone.utc).date()
    question = q.question.lower()
    if has(question, "attendance", "present", "absent", "who is in"):
        start = q.period.start if q.period.label != "last 30 days" else today
        end = q.period.end if q.period.label != "last 30 days" else today + timedelta(days=1)
        rows = q.scoped(Attendance).filter(
            Attendance.date >= start.isoformat(),
            Attendance.date < end.isoformat()).all()
        emp_names = {e.id: e.name for e in employees}
        by_status = Counter(r.status for r in rows)
        present = by_status.get("present", 0) + by_status.get("late", 0)
        label = "today" if start == today else f"{start.isoformat()} to {(end - timedelta(days=1)).isoformat()}"
        if rows:
            answer = (f"Attendance ({label}, {q.branch_name}): {present} present, "
                      f"{by_status.get('absent', 0)} absent, {by_status.get('leave', 0)} on leave "
                      f"out of {len(rows)} records / {len(employees)} active employees.")
        else:
            answer = (f"No attendance records found for {label} ({q.branch_name}). "
                      f"There are {len(employees)} active employees on the roster.")
        table = [[emp_names.get(r.employee_id, "Unknown"), r.date, r.status,
                  r.check_in or "", r.check_out or ""] for r in
                 sorted(rows, key=lambda r: (r.date, emp_names.get(r.employee_id, "")))[:50]]
        rep = report("Attendance", f"{label} · {q.branch_name}",
                     [kpi("Present", present, "number"),
                      kpi("Absent", by_status.get("absent", 0), "number"),
                      kpi("Active employees", len(employees), "number")],
                     ["Employee", "Date", "Status", "Check-in", "Check-out"], table,
                     chart("donut", list(by_status.keys()), list(by_status.values()), False), [])
        return result(q, "employees", answer, rep,
                      {"present": present, "absent": by_status.get("absent", 0),
                       "records": len(rows), "headcount": len(employees)})
    if has(question, "shift", "shifts", "roster"):
        shifts = q.scoped(Shift).filter(Shift.date == today.isoformat()).all()
        emp_names = {e.id: e.name for e in employees}
        answer = (f"{len(shifts)} shift(s) scheduled today ({q.branch_name})"
                  + (": " + ", ".join(f"{emp_names.get(s.employee_id, '?')} "
                                      f"{s.start_time}–{s.end_time}" for s in shifts[:8])
                     if shifts else ". No shifts are rostered for today yet."))
        rep = report("Shifts today", q.branch_name,
                     [kpi("Shifts today", len(shifts), "number")],
                     ["Employee", "Start", "End", "Role"],
                     [[emp_names.get(s.employee_id, ""), s.start_time, s.end_time, s.role or ""]
                      for s in shifts], None, [])
        return result(q, "employees", answer, rep, {"shifts_today": len(shifts)})
    # headcount / salary / performance
    by_role = Counter(e.role for e in employees)
    salary = sum(float(D(e.salary)) for e in employees)
    orders = q.orders()
    users = {u.id: u.name for u in q.db.query(User).filter(User.org_id == q.org_id).all()}
    perf = Counter()
    perf_rev = Counter()
    for o in orders:
        if o.created_by and o.created_by in users:
            perf[users[o.created_by]] += 1
            perf_rev[users[o.created_by]] += float(D(o.total))
    answer = (f"{len(employees)} active employees ({q.branch_name}): " +
              ", ".join(f"{r} {c}" for r, c in by_role.most_common()) +
              f". Monthly salary cost: {money(salary)}.")
    if q.entity:
        emp = next((e for e in employees if e.name == q.entity), None)
        if emp:
            answer = (f"{emp.name} ({emp.role}): monthly salary {money(emp.salary)}"
                      + (f", joined {emp.joining_date}" if emp.joining_date else "")
                      + (f". Created {perf[emp.name]} orders worth {money(perf_rev[emp.name])} "
                         f"in {q.period.label}." if perf.get(emp.name) else
                         f". No orders recorded under their name in {q.period.label}."))
    elif perf:
        top_name, top_count = perf.most_common(1)[0]
        answer += (f" Most orders created in {q.period.label}: {top_name} "
                   f"({top_count} orders, {money(perf_rev[top_name])}).")
    rows = [[e.name, e.role, float(D(e.salary)), perf.get(e.name, 0)] for e in
            sorted(employees, key=lambda e: -float(D(e.salary)))]
    rep = report("Employees", q.subtitle(),
                 [kpi("Headcount", len(employees), "number"),
                  kpi("Monthly salary cost", salary)],
                 ["Employee", "Role", "Salary (₹/month)", "Orders (period)"], rows,
                 chart("bar", list(by_role.keys()), list(by_role.values()), False),
                 [f"{r}: {c}" for r, c in by_role.most_common()])
    data = {"headcount": len(employees), "by_role": dict(by_role),
            "salary_cost": round(salary, 2),
            "performance": [{"name": n, "orders": c, "revenue": round(perf_rev[n], 2)}
                            for n, c in perf.most_common()]}
    return result(q, "employees", answer, rep, data)


def h_customers(q):
    customers = q.catalog(Customer)
    question = q.question.lower()
    orders = q.orders()
    spend_period = Counter()
    visits_period = Counter()
    for o in orders:
        key = o.customer_id or (o.customer_name or "Walk-in")
        spend_period[key] += float(D(o.total))
        visits_period[key] += 1
    loyalty = sum(c.loyalty_points or 0 for c in customers)
    new_customers = [c for c in customers
                     if q.period.start_dt <= aware(c.created_at) < q.period.end_dt]
    if has(question, "loyalty", "points"):
        top = sorted(customers, key=lambda c: -(c.loyalty_points or 0))[:q.top_n]
        answer = (f"Loyalty points outstanding: {loyalty} points across "
                  f"{len([c for c in customers if c.loyalty_points])} customers"
                  + (f". Highest balance: {top[0].name} ({top[0].loyalty_points} points)."
                     if top and top[0].loyalty_points else "."))
        rep = report("Loyalty points", q.branch_name,
                     [kpi("Points outstanding", loyalty, "number"),
                      kpi("Customers", len(customers), "number")],
                     ["Customer", "Points", "Total spent (₹)", "Visits"],
                     [[c.name, c.loyalty_points or 0, float(D(c.total_spent)), c.visit_count or 0]
                      for c in top],
                     chart("bar", [c.name for c in top],
                           [c.loyalty_points or 0 for c in top], False), [])
        return result(q, "customers", answer, rep,
                      {"loyalty_points_outstanding": loyalty})
    if has(question, "new customer", "new customers"):
        answer = (f"{len(new_customers)} new customer(s) added in {q.period.label}"
                  + (": " + ", ".join(c.name for c in new_customers[:8]) if new_customers else ".")
                  + f" Total customers on record: {len(customers)}.")
        rep = report("New customers", q.subtitle(),
                     [kpi("New customers", len(new_customers), "number"),
                      kpi("Total customers", len(customers), "number")],
                     ["Customer", "Phone", "Joined"],
                     [[c.name, c.phone or "", aware(c.created_at).date().isoformat()]
                      for c in new_customers], None, [])
        return result(q, "customers", answer, rep,
                      {"new_customers": len(new_customers), "total_customers": len(customers)})
    by_visits = has(question, "visits", "frequent", "often")
    ranked = sorted(customers,
                    key=lambda c: (c.visit_count or 0) if by_visits else float(D(c.total_spent)),
                    reverse=True)[:q.top_n]
    answer = (f"Top customers by {'visits' if by_visits else 'total spend'} "
              f"({q.branch_name}): " +
              (", ".join(f"{c.name} ({money(c.total_spent)}, {c.visit_count or 0} visits)"
                         for c in ranked[:5]) or "no customers on record yet") +
              f". Loyalty points outstanding: {loyalty}.")
    rep = report("Top customers", q.branch_name,
                 [kpi("Customers", len(customers), "number"),
                  kpi("Loyalty points outstanding", loyalty, "number"),
                  kpi("New in period", len(new_customers), "number")],
                 ["Customer", "Total spent (₹)", "Visits", "Points"],
                 [[c.name, float(D(c.total_spent)), c.visit_count or 0, c.loyalty_points or 0]
                  for c in ranked],
                 chart("bar", [c.name for c in ranked],
                       [float(D(c.total_spent)) for c in ranked]),
                 [f"{len(new_customers)} new customer(s) in {q.period.label}."])
    data = {"top_customers": [{"name": c.name, "total_spent": float(D(c.total_spent)),
                               "visits": c.visit_count or 0, "points": c.loyalty_points or 0}
                              for c in ranked],
            "loyalty_points_outstanding": loyalty,
            "new_customers": len(new_customers), "total_customers": len(customers)}
    return result(q, "customers", answer, rep, data)


def h_customer_detail(q):
    customer = next((c for c in q.catalog(Customer) if c.name == q.entity), None)
    if not customer:
        return h_customers(q)
    orders = [o for o in q.orders() if o.customer_id == customer.id]
    spent = sum(float(D(o.total)) for o in orders)
    feedback = q.scoped(Feedback).filter(Feedback.customer_id == customer.id).all()
    answer = (f"{customer.name}: {money(customer.total_spent)} lifetime spend across "
              f"{customer.visit_count or 0} visits, {customer.loyalty_points or 0} loyalty "
              f"points. In {q.period.label}: {len(orders)} orders worth {money(spent)}.")
    rep = report(customer.name, q.subtitle(),
                 [kpi("Lifetime spend", float(D(customer.total_spent))),
                  kpi("Visits", customer.visit_count or 0, "number"),
                  kpi("Loyalty points", customer.loyalty_points or 0, "number"),
                  kpi("Spend (period)", spent)],
                 ["Metric", "Value"],
                 [["Phone", customer.phone or ""], ["Orders (period)", len(orders)],
                  ["Feedback entries", len(feedback)]],
                 None, [])
    return result(q, "customer_detail", answer, rep,
                  {"customer": customer.name, "total_spent": float(D(customer.total_spent)),
                   "visits": customer.visit_count or 0,
                   "points": customer.loyalty_points or 0})


def h_feedback(q):
    rows = q.scoped(Feedback).filter(Feedback.created_at >= q.period.start_dt,
                                     Feedback.created_at < q.period.end_dt).all()
    if not rows:  # fall back to all-time so the answer is still useful + honest
        all_rows = q.scoped(Feedback).all()
        if all_rows:
            rows, note = all_rows, f" (none in {q.period.label}; showing all-time)"
        else:
            note = ""
    else:
        note = ""
    avg = sum(r.rating for r in rows) / len(rows) if rows else 0
    dist = Counter(r.rating for r in rows)
    answer = (f"Feedback{note}: average rating {avg:.1f}/5 from {len(rows)} review(s)"
              + (f". Latest: \"{rows[-1].comment}\" ({rows[-1].rating}/5"
                 f"{', ' + rows[-1].customer_name if rows[-1].customer_name else ''})."
                 if rows and rows[-1].comment else ".")
              if rows else "No feedback recorded yet — ratings will appear here once "
                           "customers leave reviews.")
    rep = report("Customer feedback", q.subtitle(),
                 [kpi("Average rating", round(avg, 2), "number"),
                  kpi("Reviews", len(rows), "number")],
                 ["Rating", "Count"],
                 [[f"{s} star", dist.get(s, 0)] for s in (5, 4, 3, 2, 1)],
                 chart("bar", [f"{s}★" for s in (5, 4, 3, 2, 1)],
                       [dist.get(s, 0) for s in (5, 4, 3, 2, 1)], False),
                 [f"{r.customer_name or 'Guest'}: {r.rating}/5 — {r.comment}"
                  for r in rows[-3:] if r.comment])
    return result(q, "feedback", answer, rep,
                  {"average_rating": round(avg, 2), "reviews": len(rows)})


def h_branch_comparison(q):
    orders = q.orders()
    prev_orders = q.orders(q.period.prev)
    rows = []
    for b in q.branches():
        cur = [o for o in orders if o.branch_id == b.id]
        prev = [o for o in prev_orders if o.branch_id == b.id]
        t, p = order_totals(cur), order_totals(prev)
        rows.append({"branch": b.name, "revenue": t["revenue"], "orders": t["orders"],
                     "aov": round(t["aov"], 2), "change": pct_change(t["revenue"], p["revenue"])})
    rows.sort(key=lambda r: -r["revenue"])
    total = sum(r["revenue"] for r in rows)
    if len(rows) >= 2:
        answer = (f"Branch comparison ({q.period.label}): " +
                  "; ".join(f"{r['branch']} {money(r['revenue'])} from {r['orders']} orders "
                            f"(AOV {money(r['aov'])})" for r in rows) +
                  f". {rows[0]['branch']} leads with "
                  f"{rows[0]['revenue'] / total * 100:.1f}% of revenue." if total else
                  f"No branch revenue recorded in {q.period.label}.")
    elif rows:
        answer = (f"Only one branch is in scope: {rows[0]['branch']} with "
                  f"{money(rows[0]['revenue'])} from {rows[0]['orders']} orders "
                  f"in {q.period.label}.")
    else:
        answer = "No branches found for your organization."
    rep = report("Branch comparison", q.period.label,
                 [kpi("Total revenue", total), kpi("Branches", len(rows), "number")],
                 ["Branch", "Revenue (₹)", "Orders", "AOV (₹)", "Share %"],
                 [[r["branch"], r["revenue"], r["orders"], r["aov"],
                   round(r["revenue"] / total * 100, 1) if total else 0] for r in rows],
                 chart("bar", [r["branch"] for r in rows], [r["revenue"] for r in rows]),
                 [f"{r['branch']}: {r['change']:+.1f}% vs previous period"
                  for r in rows if r["change"] is not None])
    return result(q, "branch_comparison", answer, rep, {"branches": rows})


def _payments(q, period=None):
    period = period or q.period
    return q.scoped(Payment).filter(Payment.created_at >= period.start_dt,
                                    Payment.created_at < period.end_dt).all()


def h_payments(q):
    rows = [p for p in _payments(q) if p.kind != "refund"]
    by_method = Counter()
    counts = Counter()
    for p in rows:
        by_method[p.method or "cash"] += float(D(p.amount))
        counts[p.method or "cash"] += 1
    total = sum(by_method.values())
    mix = sorted(by_method.items(), key=lambda x: -x[1])
    answer = (f"Payments mix ({q.period.label}, {q.branch_name}): {money(total)} collected — " +
              (", ".join(f"{m.upper()} {money(v)} ({v / total * 100:.1f}%, {counts[m]} payments)"
                         for m, v in mix) if total else "no payments recorded") + ".")
    rep = report("Payments mix", q.subtitle(),
                 [kpi("Collected", total), kpi("Payments", len(rows), "number")],
                 ["Method", "Amount (₹)", "Share %", "Count"],
                 [[m.upper(), round(v, 2), round(v / total * 100, 1) if total else 0, counts[m]]
                  for m, v in mix],
                 chart("donut", [m.upper() for m, _ in mix], [round(v, 2) for _, v in mix]),
                 [f"{mix[0][0].upper()} is the most used payment method."] if mix else [])
    return result(q, "payments", answer, rep,
                  {"by_method": [{"method": m, "amount": round(v, 2), "count": counts[m]}
                                 for m, v in mix], "total": round(total, 2)})


def h_refunds(q):
    rows = [p for p in _payments(q) if p.kind == "refund" or float(D(p.amount)) < 0]
    total = sum(abs(float(D(p.amount))) for p in rows)
    orders = q.orders()
    refunded_orders = [o for o in orders if float(D(o.refunded_amount)) > 0]
    answer = (f"Refunds ({q.period.label}, {q.branch_name}): {money(total)} across "
              f"{len(rows)} refund payment(s)"
              + (f"; {len(refunded_orders)} order(s) show refunded amounts totalling "
                 f"{money(sum(float(D(o.refunded_amount)) for o in refunded_orders))}."
                 if refunded_orders else "."))
    rep = report("Refunds", q.subtitle(),
                 [kpi("Refunded", total), kpi("Refund payments", len(rows), "number")],
                 ["Method", "Amount (₹)", "Reference"],
                 [[(p.method or "").upper(), abs(float(D(p.amount))), p.reference or ""]
                  for p in rows[:20]],
                 chart("bar", [(p.method or "").upper() for p in rows[:10]],
                       [abs(float(D(p.amount))) for p in rows[:10]]), [])
    return result(q, "refunds", answer, rep,
                  {"refunded": round(total, 2), "refund_count": len(rows)})


def h_dues(q):
    orders = [o for o in q.scoped(Order).all()
              if o.status != "cancelled" and o.payment_status in ("unpaid", "partial")]
    rows = []
    for o in orders:
        balance = float(D(o.total)) - float(D(o.paid_amount))
        if balance > 0:
            rows.append({"order_number": o.order_number,
                         "customer": o.customer_name or "Walk-in",
                         "total": float(D(o.total)), "paid": float(D(o.paid_amount)),
                         "balance": round(balance, 2), "status": o.payment_status,
                         "date": aware(o.created_at).date().isoformat()})
    rows.sort(key=lambda r: -r["balance"])
    total = sum(r["balance"] for r in rows)
    answer = (f"Unpaid / partially paid bills ({q.branch_name}): {len(rows)} order(s) "
              f"with {money(total)} outstanding"
              + (f". Largest: {rows[0]['order_number']} ({rows[0]['customer']}) "
                 f"{money(rows[0]['balance'])}." if rows else ". All bills are settled."))
    rep = report("Unpaid bills & dues", q.branch_name,
                 [kpi("Outstanding", total), kpi("Open bills", len(rows), "number")],
                 ["Order", "Customer", "Total (₹)", "Paid (₹)", "Balance (₹)", "Date"],
                 [[r["order_number"], r["customer"], r["total"], r["paid"],
                   r["balance"], r["date"]] for r in rows[:20]],
                 chart("bar", [r["order_number"] for r in rows[:10]],
                       [r["balance"] for r in rows[:10]]), [])
    return result(q, "dues", answer, rep,
                  {"outstanding": round(total, 2), "open_bills": len(rows), "dues": rows[:20]})


def h_discounts(q):
    orders = q.orders()
    discounted = [o for o in orders if float(D(o.discount_amount)) > 0 or o.coupon_code]
    total_discount = sum(float(D(o.discount_amount)) for o in orders)
    coupons = q.catalog(Coupon)
    by_coupon = Counter(o.coupon_code for o in orders if o.coupon_code)
    answer = (f"Discounts ({q.period.label}, {q.branch_name}): {money(total_discount)} given "
              f"across {len(discounted)} of {len(orders)} orders"
              + (f". Coupon usage: " + ", ".join(f"{c} ×{n}" for c, n in by_coupon.most_common())
                 if by_coupon else ". No coupon codes were used in this period.")
              + (f" Active coupons: " + ", ".join(
                  f"{c.code} ({'used ' + str(c.used_count or 0) + ' times'})"
                  for c in coupons if c.is_active) + "." if coupons else ""))
    rep = report("Discounts & coupons", q.subtitle(),
                 [kpi("Discount given", total_discount),
                  kpi("Discounted orders", len(discounted), "number"),
                  kpi("Active coupons", len([c for c in coupons if c.is_active]), "number")],
                 ["Coupon", "Type", "Value", "Used (all time)", "Used (period)"],
                 [[c.code, c.discount_type, float(D(c.discount_value)),
                   c.used_count or 0, by_coupon.get(c.code, 0)] for c in coupons],
                 chart("bar", list(by_coupon.keys()), list(by_coupon.values()), False), [])
    return result(q, "discounts", answer, rep,
                  {"discount_given": round(total_discount, 2),
                   "discounted_orders": len(discounted),
                   "coupon_usage": dict(by_coupon)})


def h_peak_hours(q):
    orders = q.orders()
    by_hour = Counter()
    rev_hour = Counter()
    for o in orders:
        hour = aware(o.created_at).hour
        by_hour[hour] += 1
        rev_hour[hour] += float(D(o.total))
    if not orders:
        answer = f"No orders in {q.period.label} to compute peak hours."
        rep = report("Peak hours", q.subtitle(), [kpi("Orders", 0, "number")],
                     ["Hour", "Orders", "Revenue (₹)"], [], None, [])
        return result(q, "peak_hours", answer, rep, {"peak_hour": None})
    peak = by_hour.most_common(1)[0][0]
    top3 = by_hour.most_common(3)
    answer = (f"Peak hour ({q.period.label}, {q.branch_name}): {peak:02d}:00–{peak + 1:02d}:00 "
              f"with {by_hour[peak]} orders ({money(rev_hour[peak])}). "
              f"Busiest hours: " + ", ".join(f"{h:02d}:00 ({c})" for h, c in top3) + ".")
    hours = sorted(by_hour)
    rep = report("Peak hours", q.subtitle(),
                 [kpi("Peak hour", f"{peak:02d}:00", "text"),
                  kpi("Orders at peak", by_hour[peak], "number"),
                  kpi("Total orders", len(orders), "number")],
                 ["Hour", "Orders", "Revenue (₹)"],
                 [[f"{h:02d}:00", by_hour[h], round(rev_hour[h], 2)] for h in hours],
                 chart("bar", [f"{h:02d}:00" for h in hours],
                       [by_hour[h] for h in hours], False),
                 ["Staff the kitchen and counter heaviest around the peak hour."])
    return result(q, "peak_hours", answer, rep,
                  {"peak_hour": peak, "by_hour": {str(h): by_hour[h] for h in hours}})


def h_order_types(q):
    orders = q.orders()
    by_type = Counter(o.order_type or "dine_in" for o in orders)
    rev_type = Counter()
    for o in orders:
        rev_type[o.order_type or "dine_in"] += float(D(o.total))
    total = len(orders)
    labels = {"dine_in": "Dine-in", "takeaway": "Takeaway", "delivery": "Delivery", "qr": "QR"}
    mix = by_type.most_common()
    answer = (f"Order type mix ({q.period.label}, {q.branch_name}): " +
              (", ".join(f"{labels.get(t, t)} {c} orders ({c / total * 100:.1f}%, "
                         f"{money(rev_type[t])})" for t, c in mix)
               if total else "no orders recorded") + ".")
    rep = report("Order type mix", q.subtitle(),
                 [kpi("Orders", total, "number")],
                 ["Order type", "Orders", "Share %", "Revenue (₹)"],
                 [[labels.get(t, t), c, round(c / total * 100, 1) if total else 0,
                   round(rev_type[t], 2)] for t, c in mix],
                 chart("donut", [labels.get(t, t) for t, _ in mix],
                       [c for _, c in mix], False), [])
    return result(q, "order_types", answer, rep,
                  {"by_type": {t: c for t, c in mix}})


def h_tables(q):
    tables = q.scoped(RestaurantTable).all()
    by_status = Counter(t.status or "available" for t in tables)
    occupied = [t for t in tables if t.status == "occupied"]
    answer = (f"Table occupancy now ({q.branch_name}): {by_status.get('occupied', 0)} occupied, "
              f"{by_status.get('available', 0)} available, {by_status.get('reserved', 0)} reserved, "
              f"{by_status.get('cleaning', 0)} cleaning — out of {len(tables)} tables"
              + (f" ({by_status.get('occupied', 0) / len(tables) * 100:.0f}% occupied)."
                 if tables else "."))
    rep = report("Table occupancy", q.branch_name,
                 [kpi("Occupied", by_status.get("occupied", 0), "number"),
                  kpi("Available", by_status.get("available", 0), "number"),
                  kpi("Total tables", len(tables), "number")],
                 ["Table", "Zone", "Capacity", "Status"],
                 [[t.name, t.zone or "", t.capacity, t.status] for t in tables],
                 chart("donut", list(by_status.keys()), list(by_status.values()), False),
                 [f"Occupied: {', '.join(t.name for t in occupied)}"] if occupied else [])
    return result(q, "tables", answer, rep,
                  {"occupied": by_status.get("occupied", 0),
                   "available": by_status.get("available", 0), "total": len(tables)})


def h_kitchen(q):
    tickets = q.scoped(KitchenTicket).all()
    active = [t for t in tickets if t.status in ("pending", "preparing", "ready")]
    now = datetime.now(timezone.utc)
    delayed = [t for t in active if t.status == "pending"
               and (now - aware(t.created_at)) > timedelta(minutes=20)]
    by_status = Counter(t.status for t in active)
    by_station = Counter(t.station_name or "Main Kitchen" for t in active)
    if active:
        answer = (f"Kitchen now ({q.branch_name}): {by_status.get('pending', 0)} pending, "
                  f"{by_status.get('preparing', 0)} preparing, {by_status.get('ready', 0)} ready. "
                  f"Station load: " + ", ".join(f"{s} {c}" for s, c in by_station.most_common()) +
                  f". {len(delayed)} ticket(s) delayed over 20 minutes.")
    else:
        answer = (f"No active kitchen tickets right now ({q.branch_name}) — "
                  f"{len(tickets)} ticket(s) on record, all completed or cancelled.")
    rep = report("Kitchen status", q.branch_name,
                 [kpi("Pending", by_status.get("pending", 0), "number"),
                  kpi("Preparing", by_status.get("preparing", 0), "number"),
                  kpi("Ready", by_status.get("ready", 0), "number"),
                  kpi("Delayed >20 min", len(delayed), "number")],
                 ["Order", "Station", "Status", "Priority", "Age (min)"],
                 [[t.order_number, t.station_name, t.status, t.priority,
                   int((now - aware(t.created_at)).total_seconds() // 60)]
                  for t in sorted(active, key=lambda x: aware(x.created_at))[:20]],
                 chart("bar", list(by_station.keys()), list(by_station.values()), False),
                 [f"Delayed: {', '.join(t.order_number for t in delayed)}"] if delayed else [])
    return result(q, "kitchen", answer, rep,
                  {"pending": by_status.get("pending", 0),
                   "preparing": by_status.get("preparing", 0),
                   "ready": by_status.get("ready", 0), "delayed": len(delayed),
                   "by_station": dict(by_station)})


def h_gst(q):
    t = order_totals(q.orders())
    answer = (f"GST summary ({q.period.label}, {q.branch_name}): taxable value "
              f"{money(t['taxable'])}, CGST {money(t['cgst'])}, SGST {money(t['sgst'])}, "
              f"total GST {money(t['gst'])} on revenue of {money(t['revenue'])} "
              f"({t['orders']} orders).")
    rep = report("GST summary", q.subtitle(),
                 [kpi("Taxable value", t["taxable"]), kpi("CGST", t["cgst"]),
                  kpi("SGST", t["sgst"]), kpi("Total GST", t["gst"])],
                 ["Component", "Amount (₹)"],
                 [["Taxable value", t["taxable"]], ["CGST", t["cgst"]],
                  ["SGST", t["sgst"]], ["Total GST", t["gst"]],
                  ["Revenue (incl. GST)", t["revenue"]]],
                 chart("bar", ["CGST", "SGST"], [t["cgst"], t["sgst"]]),
                 ["Verify with your accountant before filing GSTR returns."])
    return result(q, "gst", answer, rep,
                  {"taxable": t["taxable"], "cgst": t["cgst"], "sgst": t["sgst"],
                   "total_gst": t["gst"], "revenue": t["revenue"]})


def h_menu(q):
    products = q.catalog(Product)
    categories = {c.id: c.name for c in q.catalog(Category)}
    question = q.question.lower()
    if q.entity:
        p = next((x for x in products if x.name == q.entity), None)
        if p:
            answer = (f"{p.name} ({categories.get(p.category_id, 'Uncategorised')}): "
                      f"{money(p.price)}, {'veg' if p.is_veg else 'non-veg'}, "
                      f"{'available' if p.is_available else 'currently unavailable'}, "
                      f"GST {float(D(p.gst_rate)):.0f}%.")
            rep = report(p.name, q.branch_name,
                         [kpi("Price", float(D(p.price))),
                          kpi("Available", "Yes" if p.is_available else "No", "text")],
                         ["Field", "Value"],
                         [["Category", categories.get(p.category_id, "")],
                          ["Price (₹)", float(D(p.price))],
                          ["Veg", "Yes" if p.is_veg else "No"],
                          ["GST %", float(D(p.gst_rate))]], None, [])
            return result(q, "menu", answer, rep,
                          {"item": p.name, "price": float(D(p.price)),
                           "is_available": bool(p.is_available)})
    veg_only = has(question, "veg") and not has(question, "non-veg", "non veg")
    listed = [p for p in products if p.is_available and (p.is_veg or not veg_only)]
    by_cat = Counter(categories.get(p.category_id, "Uncategorised") for p in listed)
    answer = (f"Menu ({q.branch_name}): {len(listed)} available "
              f"{'veg ' if veg_only else ''}items across {len(by_cat)} categories — " +
              ", ".join(f"{c} {n}" for c, n in by_cat.most_common()) + ".")
    rep = report("Menu", q.branch_name,
                 [kpi("Available items", len(listed), "number"),
                  kpi("Categories", len(by_cat), "number")],
                 ["Item", "Category", "Price (₹)", "Veg"],
                 [[p.name, categories.get(p.category_id, ""), float(D(p.price)),
                   "Veg" if p.is_veg else "Non-veg"]
                  for p in sorted(listed, key=lambda x: x.name)[:30]],
                 chart("bar", list(by_cat.keys()), list(by_cat.values()), False), [])
    return result(q, "menu", answer, rep, {"available_items": len(listed)})


def h_overview(q):
    t = order_totals(q.orders())
    kpis = [kpi("Revenue", t["revenue"]), kpi("Orders", t["orders"], "number"),
            kpi("Avg order value", t["aov"])]
    data = {"revenue_30d": t["revenue"], "orders_30d": t["orders"],
            "aov_30d": round(t["aov"], 2)}
    parts = [f"{money(t['revenue'])} revenue", f"{t['orders']} orders"]
    if q.role in FULL_ROLES:
        _, exp = expenses_total(q)
        profit = t["revenue"] - t["food_cost"] - exp
        low = low_stock_rows(q.db, q.org_id, q.branch_id)
        kpis += [kpi("Net profit", profit), kpi("Low-stock items", len(low), "number")]
        data.update({"profit_30d": round(profit, 2), "low_stock_count": len(low)})
        parts += [f"{money(profit)} net profit", f"{len(low)} low-stock item(s)"]
    agg = item_aggregates(q.orders())
    best = sorted(agg.values(), key=lambda x: -x["quantity"])[:5]
    data["best_sellers"] = [{"name": i["name"], "quantity": i["quantity"],
                             "revenue": i["revenue"]} for i in best]
    answer = (f"{q.period.label.capitalize()} ({q.branch_name}): " + ", ".join(parts) + ". "
              f"Ask me about revenue, top items, low stock, expenses, customers, "
              f"payments, GST, or branch comparison.")
    rep = report("Business overview", q.subtitle(), kpis,
                 ["Best seller", "Qty sold", "Revenue (₹)"],
                 [[i["name"], i["quantity"], i["revenue"]] for i in best],
                 chart("bar", [i["name"] for i in best], [i["quantity"] for i in best], False),
                 [])
    return result(q, "overview", answer, rep, data)


def h_help(q):
    topics = ROLE_TOPICS.get(q.role) or [
        "sales, revenue & AOV (any period)", "top/bottom items & categories",
        "profit, food cost % & P&L", "expenses & pending approvals",
        "low stock, stock value, expiry & wastage", "purchases, suppliers & dues",
        "employees, attendance & shifts", "customers, loyalty & feedback",
        "branch comparison", "payments mix, refunds & unpaid bills",
        "peak hours, order types, tables & kitchen", "GST summary",
        "'why' explanations vs previous period"]
    answer = ("Happy to help! I answer questions from your live EasyBillz data — "
              "just ask in plain words. You can ask about: " +
              "; ".join(topics) + ".\n\nFor example, try: **\"" +
              suggestions_for(q.role)[0] + "\"**")
    rep = report("What you can ask", q.branch_name, [],
                 ["Topic"], [[t] for t in topics], None, [])
    return result(q, "help", answer, rep, {"topics": topics},
                  follow_ups=suggestions_for(q.role)[:4])


def h_unknown(q):
    topics = ROLE_TOPICS.get(q.role) or ["revenue", "top items", "profit", "low stock",
                                         "expenses", "customers", "payments", "GST"]
    answer = ("Hmm, I couldn't quite match that to your EasyBillz data yet — "
              "but I'm good with questions about " + ", ".join(topics) +
              ".\n\nFor example, try: **\"" + suggestions_for(q.role)[0] +
              "\"** — or add a period like \"this month\" or a branch name "
              "and I'll take it from there.")
    rep = report("Try asking about", q.branch_name, [],
                 ["Topic"], [[t] for t in topics], None,
                 ["Tip: include a period like 'this month' or 'last 7 days', "
                  "or a branch name."])
    return result(q, "unknown", answer, rep, {},
                  follow_ups=suggestions_for(q.role)[:4])


def h_restricted(q, intent):
    topics = ROLE_TOPICS.get(q.role, [])
    answer = (f"Sorry — that information isn't available for your role "
              f"({q.role}), so I can't pull it up for you. "
              f"But there's plenty I can help with: {', '.join(topics)}. "
              f"Try one of the suggestions below.")
    rep = report("Not available for your role", q.branch_name, [],
                 ["You can ask about"], [[t] for t in topics], None, [])
    return result(q, "restricted", answer, rep, {"restricted_intent": intent},
                  follow_ups=suggestions_for(q.role)[:4])


def _suggestion_list(role, limit=3):
    return "\n".join(f"- \"{s}\"" for s in suggestions_for(role)[:limit])


def h_greeting(q):
    norm = _norm(q.question)
    follow_ups = suggestions_for(q.role)[:4]
    if _BYE_RE.match(norm):
        answer = ("Goodbye for now! I'll be right here whenever you need a "
                  "quick look at your numbers — revenue, stock, customers, "
                  "you name it. Have a great day!")
        return result(q, "greeting", answer, None, {}, follow_ups=follow_ups)
    salutation = "Hello"
    for phrase in ("good morning", "good afternoon", "good evening"):
        if norm.startswith(phrase):
            salutation = phrase.capitalize()
            break
    else:
        if norm.startswith(("hi", "hey", "hiya")):
            salutation = "Hi there"
    answer = (f"{salutation}! Great to see you. I'm your **EasyBillz "
              f"assistant** — I answer questions from your live restaurant "
              f"data, in plain words. For example:\n\n"
              f"{_suggestion_list(q.role)}\n\n"
              f"What would you like to check first?")
    return result(q, "greeting", answer, None, {}, follow_ups=follow_ups)


def h_thanks(q):
    answer = ("You're very welcome — glad that helped! Anything else you'd "
              "like to check? Here are a few ideas:\n\n"
              f"{_suggestion_list(q.role)}")
    return result(q, "thanks", answer, None, {},
                  follow_ups=suggestions_for(q.role)[:4])


def h_smalltalk(q):
    norm = _norm(q.question)
    if re.search(r"\b(who are you|what('?s| is) your name|what are you|"
                 r"tell me about yourself|are you (a )?(robot|human|ai|bot|real))\b",
                 norm):
        lead = ("I'm the **EasyBillz AI assistant** — your in-house helper "
                "for restaurant numbers. I answer questions using your live "
                "EasyBillz data (sales, items, stock, customers, payments "
                "and more), and every figure I quote comes straight from "
                "your own records.")
    elif "weather" in norm:
        lead = ("I don't have live weather, I'm afraid — but I can tell you "
                "exactly how business is looking today, which is arguably "
                "more useful!")
    elif re.search(r"\bi('?m| am) (bored|tired|hungry)\b", norm):
        lead = ("Sorry to hear that — hope the day picks up! A quick look at "
                "today's numbers might help, or at least distract you for a "
                "minute.")
    else:  # how are you / what's up / how was your day …
        lead = ("I'm doing well, thanks for asking! Ready to dig into your "
                "restaurant numbers whenever you are.")
    answer = (f"{lead}\n\nWant to start with one of these?\n\n"
              f"{_suggestion_list(q.role)}")
    return result(q, "smalltalk", answer, None, {},
                  follow_ups=suggestions_for(q.role)[:4])


def _short_branch_name(name):
    return (name or "").split("—")[-1].strip() or name


def h_clarify(q):
    """Ask a quick-reply question instead of guessing at an ambiguous ask."""
    kind = q.clarify_kind or "report"
    period_label = q.period.label
    if period_label in ("last 30 days",):
        period_label = "this month"
    branch_short = _short_branch_name(q.branch_name) \
        if q.branch_id else None
    if kind == "branch":
        branches = q.branches()
        if intent_allowed(q.role, "sales"):
            follow_ups = [f"Revenue for {_short_branch_name(b.name)} branch "
                          f"{period_label}" for b in branches[:3]]
            options = [f"**Revenue** for {_short_branch_name(b.name)}"
                       for b in branches[:3]]
            if intent_allowed(q.role, "branch_comparison"):
                follow_ups.append("Compare branches")
                options.append("**Compare all branches**")
        elif intent_allowed(q.role, "inventory_low"):
            follow_ups = [f"What is low in stock at "
                          f"{_short_branch_name(b.name)} branch?"
                          for b in branches[:3]]
            options = [f"**Low stock** at {_short_branch_name(b.name)}"
                       for b in branches[:3]]
        else:
            follow_ups = suggestions_for(q.role)[:4]
            options = follow_ups
        for suggestion in suggestions_for(q.role):
            if len(follow_ups) >= 3:
                break
            if suggestion not in follow_ups:
                follow_ups.append(suggestion)
        answer = ("Sure — which branch would you like to look at, and what "
                  "should I pull up?\n\n" +
                  "\n".join(f"- {o}" for o in options) +
                  "\n\nTap a suggestion below, or just tell me in your own words.")
        return result(q, "clarify", answer, None, {"clarify_kind": kind},
                      follow_ups=follow_ups[:4])
    if kind == "compare":
        if q.role in FULL_ROLES:
            follow_ups = ["Compare this month vs last month",
                          "Compare branches", "Revenue this month",
                          "Top 5 items by profit"]
        elif intent_allowed(q.role, "sales"):
            follow_ups = ["Compare this month vs last month",
                          "Sales today", "Payments mix this week",
                          "Top customers"]
        else:
            follow_ups = suggestions_for(q.role)[:4]
        answer = ("Happy to compare — what would you like me to put side by "
                  "side?\n\n"
                  "- **This month vs last month** (revenue, orders, AOV)\n"
                  "- **Branches** against each other\n"
                  "- Or name any two periods, e.g. \"compare last week vs "
                  "this week\"\n\n"
                  "Tap a suggestion below, or tell me in your own words.")
        return result(q, "clarify", answer, None, {"clarify_kind": kind},
                      follow_ups=follow_ups[:4])
    # report / details: metric not named
    if q.role in FULL_ROLES:
        scope = f" for {branch_short} branch" if branch_short else ""
        follow_ups = [f"Revenue{scope} {period_label}",
                      f"Top 5 items by profit{scope}",
                      f"Expenses{scope} {period_label}",
                      "Compare branches"]
        options = [f"**Revenue**{scope} {period_label}",
                   f"**Top items** by profit{scope}",
                   f"**Expenses**{scope} {period_label}",
                   "**Branch comparison**"]
    else:
        follow_ups = suggestions_for(q.role)[:4]
        options = [f"\"{s}\"" for s in follow_ups[:3]]
    lead = ("Of course — which report would you like?" if kind == "report"
            else "Sure — details on what, exactly?")
    answer = (f"{lead} I can pull up:\n\n" +
              "\n".join(f"- {o}" for o in options) +
              "\n\nTap a suggestion below, or just tell me in your own words "
              "(a period like \"this month\" or a branch name helps too).")
    return result(q, "clarify", answer, None, {"clarify_kind": kind},
                  follow_ups=follow_ups[:4])


HANDLERS = {
    "sales": h_sales, "sales_compare": h_sales_compare, "why_change": h_why_change,
    "item_performance": h_item_performance, "item_detail": h_item_detail,
    "category_performance": h_category_performance, "profit": h_profit,
    "food_cost": h_food_cost, "expenses": h_expenses,
    "inventory_low": h_inventory_low, "inventory_value": h_inventory_value,
    "expiring": h_expiring, "wastage": h_wastage, "purchases": h_purchases,
    "employees": h_employees, "customers": h_customers,
    "customer_detail": h_customer_detail, "feedback": h_feedback,
    "branch_comparison": h_branch_comparison, "payments": h_payments,
    "refunds": h_refunds, "dues": h_dues, "discounts": h_discounts,
    "peak_hours": h_peak_hours, "order_types": h_order_types, "tables": h_tables,
    "kitchen": h_kitchen, "gst": h_gst, "menu": h_menu,
    "overview": h_overview, "help": h_help, "unknown": h_unknown,
    "greeting": h_greeting, "thanks": h_thanks, "smalltalk": h_smalltalk,
    "clarify": h_clarify,
}
ALL_INTENTS = set(HANDLERS)
# Follow-up modifiers ("and last month?") only reuse a previous data/report
# intent — never a greeting/thanks/small-talk/clarify turn.
MODIFIER_INTENTS = ALL_INTENTS - NO_REPORT_INTENTS


def intent_allowed(role, intent, metric=None):
    if intent in NO_REPORT_INTENTS:
        return True  # conversation + clarifying questions: every role
    if role in FULL_ROLES:
        return True
    if intent not in ROLE_INTENTS.get(role, set()):
        return False
    if intent in PROFIT_GUARDED and metric == "profit":
        return False
    return True


# --------------------------------------------------------- orchestration ----
def _resolve_branch(db, org_id, branch_id, role, user_branch_ids):
    branch = db.query(Branch).filter_by(id=branch_id, org_id=org_id).first()
    if not branch:
        raise ApiError(404, "Branch not found in your organization")
    if user_branch_ids and branch_id not in user_branch_ids and role not in FULL_ROLES:
        raise ApiError(403, "No access to this branch")
    return branch


def _extract_entities(db, org_id, question):
    q = question.lower()
    branches = db.query(Branch).filter(Branch.org_id == org_id).all()
    products = db.query(Product).filter(Product.org_id == org_id).all()
    categories = db.query(Category).filter(Category.org_id == org_id).all()
    employees = db.query(Employee).filter(Employee.org_id == org_id).all()
    customers = db.query(Customer).filter(Customer.org_id == org_id).all()
    suppliers = db.query(Supplier).filter(Supplier.org_id == org_id).all()
    ents = {
        "branch": match_named(question, branches),
        "item": match_named(question, products),
        "category": match_named(question, categories),
        "employee": match_named(question, employees) or match_first_name(question, employees),
        "customer": match_named(question, customers) or match_first_name(question, customers),
        "supplier": match_named(question, suppliers),
        "item_search": None,
    }
    if not ents["item"]:
        q_words = [w for w in re.split(r"[^a-z0-9]+", q) if len(w) >= 4]
        for word in q_words:
            if any(word in _tokens(p.name) for p in products) and \
                    has(q, "sold", "how much", "how many", "top", "best", "sales", "revenue"):
                ents["item_search"] = word
                break
    return ents


_MODIFIER_RE = re.compile(
    r"^\s*(and|what about|how about|only|just|show|export|download|as a|in a|"
    r"top\s+\d+|compare with|same for|now for)\b")


def _is_modifier(question, detected, period, ents):
    q = question.lower().strip()
    if detect_conversation(q, detected) or detect_clarify(q, detected):
        return False  # greetings / ambiguous asks are their own turn
    if has(q, "export", "download", "csv", "excel", "spreadsheet") and \
            detected in ("unknown", "overview"):
        return True
    # A fresh topical question ("Top 5 items by profit", "show expenses")
    # starts a new topic even after a previous report — only explicit
    # follow-up phrasing ("and…", "only for…", "compare with…", "…instead")
    # modifies the previous turn.
    if detected not in ("unknown", "overview") and "instead" not in q and \
            not re.match(r"^\s*(and|what about|how about|only|just|same for|"
                         r"now for|compare with)\b", q):
        return False
    if _MODIFIER_RE.match(q):
        return True
    words = q.split()
    if len(words) <= 7 and detected in ("unknown", "overview") and \
            (period or ents.get("branch") or has(q, "chart", "graph", "table", "instead")):
        return True
    if has(q, "instead") and len(words) <= 8:
        return True
    return False


def _context_period(context):
    if not context:
        return None
    try:
        start = date.fromisoformat(str(context["start"])[:10])
        end_incl = date.fromisoformat(str(context["end"])[:10])
        if end_incl >= start:
            return Period(context.get("period_label") or f"{_fmt_day(start)} to {_fmt_day(end_incl)}",
                          start, end_incl + timedelta(days=1))
    except (KeyError, ValueError, TypeError):
        pass
    if context.get("period_label"):
        return parse_period(str(context["period_label"]))
    return None


def prepare(db, org_id, question, branch_id=None, context=None,
            role="owner", user_branch_ids=None):
    """Parse a question (+ conversation context) into (Q, intent, export)."""
    qtext = (question or "").strip()
    q = qtext.lower()
    context = context or {}
    ents = _extract_entities(db, org_id, qtext)
    period = parse_period(qtext)
    detected = detect_intent(q, ents)
    export = has(q, "export", "download", "csv", "excel", "spreadsheet")
    modifier = bool(context.get("intent") in MODIFIER_INTENTS) and \
        _is_modifier(qtext, detected, period, ents)

    state = Q(db=db, org_id=org_id, role=role, user_branch_ids=user_branch_ids,
              question=qtext)
    # branch: named in question > explicit id > inherited context > all
    chosen_branch = None
    if has(q, "all branches", "both branches", "every branch"):
        chosen_branch = None
    elif ents["branch"]:
        chosen_branch = _resolve_branch(db, org_id, ents["branch"].id, role, user_branch_ids)
    elif branch_id:
        chosen_branch = _resolve_branch(db, org_id, branch_id, role, user_branch_ids)
    elif context.get("branch_id"):
        chosen_branch = _resolve_branch(db, org_id, context["branch_id"], role, user_branch_ids)
    if chosen_branch:
        state.branch_id, state.branch_name = chosen_branch.id, chosen_branch.name
    elif state.restricted_branches:
        names = [b.name for b in state.branches()]
        state.branch_name = names[0] if len(names) == 1 else "Your branches"

    # Conversation and genuinely ambiguous asks are answered as themselves,
    # never as a modifier of the previous report.
    conv = detect_conversation(q, detected)
    clarify_kind = None if conv else detect_clarify(q, detected)
    if conv or clarify_kind:
        if clarify_kind == "branch" and chosen_branch:
            clarify_kind = "report"  # branch already chosen: ask the metric
        if clarify_kind == "branch":
            branches = state.branches()
            if len(branches) <= 1 and intent_allowed(role, "sales"):
                # only one branch to report on: show its overview instead
                if branches:
                    state.branch_id = branches[0].id
                    state.branch_name = branches[0].name
                state.period = period or default_period()
                return state, "overview", export
        state.period = period or default_period()
        state.clarify_kind = clarify_kind
        return state, conv or "clarify", export

    if modifier:
        intent = context["intent"]
        state.period = period or _context_period(context) or default_period()
        state.entity = context.get("entity")
        state.metric = context.get("metric")
        state.top_n = extract_top_n(q, context.get("top_n") or 5)
        state.compare = bool(context.get("compare")) or has(q, "compare", "previous", "vs")
        if has(q, "chart", "graph"):
            state.chart_type = "chart"
        elif has(q, "table"):
            state.chart_type = "table"
        else:
            state.chart_type = context.get("chart_type")
        metric = extract_metric(q)
        if metric and has(q, "instead", "by"):
            state.metric = metric
        if ents["item"]:
            state.entity = ents["item"].name
        return state, intent, export

    intent = detected
    state.period = period or default_period()
    if intent in ("why_change", "sales_compare") and period:
        if period.label == "last month" and has(q, "vs last month", "versus last month",
                                                "compared to last month", "than last month"):
            state.period = parse_period("this month")
        elif period.label == "last week" and has(q, "vs last week", "versus last week",
                                                  "compared to last week", "than last week"):
            state.period = parse_period("this week")
    state.top_n = extract_top_n(q)
    state.ascending = has(q, "bottom", "worst", "least", "lowest", "slow moving", "slowest")
    state.compare = has(q, "compare", "previous", "vs", "versus", "growth")
    if has(q, "as a chart", "as chart", "in a chart", "graph"):
        state.chart_type = "chart"
    elif has(q, "as a table", "as table", "in a table"):
        state.chart_type = "table"
    metric = extract_metric(q)
    if intent == "item_performance":
        state.metric = metric or "quantity"
    elif intent == "category_performance":
        state.metric = metric or "revenue"
    else:
        state.metric = metric
    if intent in ("item_detail", "menu") and ents["item"]:
        state.entity = ents["item"].name
    elif intent == "item_detail" and ents["item_search"]:
        state.entity, state.entity_is_search = ents["item_search"], True
    elif intent == "item_performance" and ents["item_search"]:
        state.entity, state.entity_is_search = ents["item_search"], True
    elif intent == "category_performance" and ents["category"]:
        state.entity = ents["category"].name
    elif intent == "employees" and ents["employee"]:
        state.entity = ents["employee"].name
    elif intent == "customer_detail" and ents["customer"]:
        state.entity = ents["customer"].name
    elif intent == "purchases" and ents["supplier"]:
        state.entity = ents["supplier"].name
    return state, intent, export


def context_out(state, intent, rep):
    rep = rep or {}
    chart_type = state.chart_type
    if chart_type == "chart":
        chart_type = (rep.get("chart") or {}).get("type", "bar")
    elif not chart_type:
        chart_type = (rep.get("chart") or {}).get("type")
    return {"intent": intent, "period_label": state.period.label,
            "start": state.period.start.isoformat(),
            "end": (state.period.end - timedelta(days=1)).isoformat(),
            "branch_id": state.branch_id, "branch_name": state.branch_name,
            "entity": state.entity, "metric": state.metric,
            "chart_type": chart_type, "top_n": state.top_n,
            "compare": state.compare}


def run_query(state, intent):
    if not intent_allowed(state.role, intent, state.metric):
        out = h_restricted(state, intent)
        out["context"] = context_out(state, "restricted", out["report"])
        return out
    out = decorate_answer(HANDLERS[intent](state), state.question)
    out["context"] = context_out(state, intent, out["report"])
    return out


def make_csv(intent, rep, period_label=""):
    buf = io.StringIO()
    writer = csv_mod.writer(buf)
    writer.writerow(rep["table"]["columns"])
    for row in rep["table"]["rows"]:
        writer.writerow(row)
    slug = re.sub(r"[^a-z0-9]+", "-", f"{intent}-{period_label}".lower()).strip("-")
    return {"filename": f"easybillz-{slug}.csv", "content": buf.getvalue()}


def _finalize(out, engine, label, configured, export=False):
    rep = out.get("report")
    has_table = bool(rep and (rep.get("table") or {}).get("columns"))
    return {"answer": out["answer"], "engine": engine, "label": label,
            "llm_configured": configured, "intent": out["intent"],
            "follow_ups": out["follow_ups"], "context": out["context"],
            "report": rep, "data": out["data"],
            "chart": ({"type": rep["chart"]["type"], "labels": rep["chart"]["labels"],
                       "values": rep["chart"]["values"]}
                      if rep and rep.get("chart") else None),
            "csv": make_csv(out["intent"], rep, out["context"].get("period_label", ""))
                   if export and has_table else None}


# ------------------------------------------------------------ LLM tools -----
# Each tool maps to authorized handler(s). The LLM only ever sees tool
# results; it has no database access.
_TOOL_SPECS = [
    ("sales_summary", "sales", "Revenue, order count and average order value for a period, with daily trend."),
    ("sales_comparison", "sales_compare", "Compare revenue/orders/AOV vs the previous period."),
    ("why_revenue_changed", "why_change", "Explain revenue change vs previous period: orders, AOV, item and branch drivers."),
    ("item_performance", "item_performance", "Top/bottom menu items by quantity, revenue or profit; or one named item (entity) in detail."),
    ("category_performance", "category_performance", "Menu category performance by quantity, revenue or profit."),
    ("profit_summary", "profit", "P&L summary (revenue - food cost - approved expenses), margin and food cost %."),
    ("expenses", "expenses", "Approved expenses by category and pending expense approvals."),
    ("inventory_status", "inventory_low", "Inventory: kind=low_stock|stock_value|expiring|wastage."),
    ("purchases_suppliers", "purchases", "Purchase spend by supplier, pending POs, GRNs, unpaid supplier invoices/dues."),
    ("employees_attendance", "employees", "Employees: kind=headcount|attendance|shifts; headcount by role, salary cost, performance."),
    ("customers_feedback", "customers", "Customers: kind=top|loyalty|new|feedback; top customers, loyalty points, new customers, feedback rating."),
    ("branch_comparison", "branch_comparison", "Compare branches by revenue, orders and AOV."),
    ("payments_mix", "payments", "Payments: kind=mix|refunds|dues|discounts; cash/card/UPI mix, refunds, unpaid bills, discounts/coupons."),
    ("gst_summary", "gst", "GST summary: taxable value, CGST, SGST, total GST for a period."),
    ("operations_status", "kitchen", "Operations: kind=kitchen|tables|peak_hours|order_types|menu."),
]
TOOL_INTENTS = {name: intent for name, intent, _ in _TOOL_SPECS}
_KIND_INTENTS = {
    "inventory_status": {"low_stock": "inventory_low", "stock_value": "inventory_value",
                         "expiring": "expiring", "wastage": "wastage"},
    "customers_feedback": {"top": "customers", "loyalty": "customers", "new": "customers",
                           "feedback": "feedback"},
    "payments_mix": {"mix": "payments", "refunds": "refunds", "dues": "dues",
                     "discounts": "discounts"},
    "operations_status": {"kitchen": "kitchen", "tables": "tables",
                          "peak_hours": "peak_hours", "order_types": "order_types",
                          "menu": "menu"},
    "profit_summary": {"pnl": "profit", "food_cost": "food_cost"},
}
_KIND_QUESTIONS = {"attendance": "attendance", "shifts": "shifts today",
                   "headcount": "employees headcount", "loyalty": "loyalty points",
                   "new": "new customers", "top": "top customers"}


def tool_definitions(role="owner"):
    tools = []
    for name, intent, desc in _TOOL_SPECS:
        kind_intents = _KIND_INTENTS.get(name, {})
        allowed = intent_allowed(role, intent) or \
            any(intent_allowed(role, i) for i in kind_intents.values())
        if not allowed:
            continue
        props = {
            "period": {"type": "string",
                       "description": "e.g. today, yesterday, this week, last month, "
                                      "last 30 days, 2026-12-01 to 2026-12-10"},
            "branch_name": {"type": "string", "description": "Branch name if the user named one"},
            "entity": {"type": "string",
                       "description": "Named item/category/employee/customer/supplier"},
            "metric": {"type": "string", "enum": ["quantity", "revenue", "profit"]},
            "top_n": {"type": "integer"},
            "compare": {"type": "boolean"},
        }
        if kind_intents or name == "employees_attendance":
            kinds = list(kind_intents) or ["headcount", "attendance", "shifts"]
            props["kind"] = {"type": "string", "enum": kinds}
        tools.append({"type": "function",
                      "function": {"name": name, "description": desc,
                                   "parameters": {"type": "object", "properties": props}}})
    return tools


def run_tool(db, org_id, name, args=None, role="owner", user_branch_ids=None,
             branch_id=None):
    """Execute one LLM tool through the authorized handlers."""
    args = args or {}
    if name not in TOOL_INTENTS:
        raise ApiError(400, f"Unknown AI tool: {name}")
    kind = args.get("kind")
    intent = _KIND_INTENTS.get(name, {}).get(kind, TOOL_INTENTS[name])
    if name == "item_performance" and args.get("entity"):
        intent = "item_detail"
    if name == "customers_feedback" and args.get("entity"):
        intent = "customer_detail"
    state = Q(db=db, org_id=org_id, role=role, user_branch_ids=user_branch_ids,
              question=_KIND_QUESTIONS.get(kind, name.replace("_", " ")))
    if args.get("period"):
        state.period = parse_period(str(args["period"])) or default_period()
    if args.get("branch_name"):
        branch = match_named(str(args["branch_name"]), state.branches() or
                             db.query(Branch).filter(Branch.org_id == org_id).all())
        if branch:
            branch = _resolve_branch(db, org_id, branch.id, role, user_branch_ids)
            state.branch_id, state.branch_name = branch.id, branch.name
    elif branch_id:
        branch = _resolve_branch(db, org_id, branch_id, role, user_branch_ids)
        state.branch_id, state.branch_name = branch.id, branch.name
    elif state.restricted_branches:
        names = [b.name for b in state.branches()]
        state.branch_name = names[0] if len(names) == 1 else "Your branches"
    state.entity = args.get("entity")
    state.metric = args.get("metric")
    if intent == "item_performance" and not state.metric:
        state.metric = "quantity"
    if intent == "category_performance" and not state.metric:
        state.metric = "revenue"
    try:
        state.top_n = max(1, min(50, int(args.get("top_n") or 5)))
    except (TypeError, ValueError):
        state.top_n = 5
    state.compare = bool(args.get("compare"))
    return run_query(state, intent)


# Injectable transports for tests (None = real httpx calls):
#   LLM_TRANSPORT(messages, tools, settings) -> dict
#       parsed OpenAI-compatible chat-completions response (tool rounds)
#   LLM_STREAM_TRANSPORT(messages, settings) -> iterable[str]
#       text deltas of the final streamed answer
LLM_TRANSPORT = None
LLM_STREAM_TRANSPORT = None


def _ai_base_url(settings):
    return (getattr(settings, "effective_ai_base_url", "") or
            "https://api.openai.com/v1").rstrip("/")


def _httpx_transport(messages, tools, settings):
    import httpx
    resp = httpx.post(
        f"{_ai_base_url(settings)}/chat/completions",
        headers={"Authorization": f"Bearer {settings.effective_ai_key}",
                 "Content-Type": "application/json"},
        json={"model": settings.effective_ai_model, "messages": messages,
              "tools": tools, "tool_choice": "auto", "temperature": 0.2},
        timeout=30.0)
    resp.raise_for_status()
    return resp.json()


def _httpx_stream_transport(messages, settings):
    """Yield answer text deltas from an OpenAI-compatible SSE stream."""
    import httpx
    with httpx.stream(
            "POST", f"{_ai_base_url(settings)}/chat/completions",
            headers={"Authorization": f"Bearer {settings.effective_ai_key}",
                     "Content-Type": "application/json"},
            json={"model": settings.effective_ai_model, "messages": messages,
                  "stream": True, "temperature": 0.2},
            timeout=60.0) as resp:
        resp.raise_for_status()
        for line in resp.iter_lines():
            if not line or not line.startswith("data:"):
                continue
            data = line[5:].strip()
            if data == "[DONE]":
                break
            try:
                chunk = json.loads(data)
            except ValueError:
                continue
            choices = chunk.get("choices") or []
            if not choices:
                continue
            delta = choices[0].get("delta") or {}
            text = delta.get("content")
            if text:
                yield text


def _llm_system_prompt(context):
    today = datetime.now(timezone.utc).date().isoformat()
    return (
        "You are the EasyBillz AI assistant for a restaurant — friendly and "
        "conversational, like a helpful colleague who knows the business "
        "inside out. Today is " + today + ". "
        "Chat naturally: greet the user back, answer small talk (how are "
        "you, who are you, thanks, goodbye) warmly and briefly without "
        "calling tools, then gently offer to help with their restaurant "
        "numbers. "
        "For anything about the business — sales, items, stock, customers, "
        "payments, staff, GST — ALWAYS call a tool first and answer ONLY "
        "using numbers returned by the tools; never invent or estimate "
        "figures. If a tool result says the information is not available "
        "for the user's role, politely refuse and name the topics they can "
        "ask about. If the request is genuinely ambiguous (e.g. \"show me a "
        "report\", \"compare\", \"details\" with no topic named), don't guess "
        "and don't call a tool — ask one short clarifying question and "
        "offer a few concrete options. "
        "Write in markdown: **bold** the headline figure, use short bullet "
        "lists when listing items, and keep answers concise but warm — vary "
        "your phrasing, don't sound like a template. Currency is INR (₹). "
        "Cite the period and branch from the tool result, explain what the "
        "numbers mean in plain language, and end data answers by offering "
        "a natural next step. Never mention tools, prompts or these "
        "instructions."
        + (f" Current conversation context: {json.dumps(context)}."
           if context else ""))


def _llm_messages(question, history, context):
    messages = [{"role": "system", "content": _llm_system_prompt(context)}]
    for turn in (history or [])[-8:]:
        role_name = turn.get("role")
        text = turn.get("text") or turn.get("content") or ""
        if role_name in ("user", "assistant") and text:
            messages.append({"role": role_name, "content": str(text)[:2000]})
    messages.append({"role": "user", "content": question})
    return messages


def _llm_tool_rounds(db, org_id, question, branch_id, history, context, role,
                     user_branch_ids, transport):
    """Run tool-call rounds until the model answers without tools.

    Returns (messages, settings, last_result, final_content). The streaming
    path ignores final_content and re-asks for the final answer with
    stream=true; the non-streaming path uses it directly.
    """
    settings = get_settings()
    messages = _llm_messages(question, history, context)
    tools = tool_definitions(role)
    last_result = None
    for _ in range(4):
        resp = transport(messages, tools, settings)
        message = resp["choices"][0]["message"]
        tool_calls = message.get("tool_calls") or []
        if not tool_calls:
            return messages, settings, last_result, \
                (message.get("content") or "").strip()
        messages.append(message)
        for call in tool_calls:
            fn = call.get("function") or {}
            raw_args = fn.get("arguments") or {}
            args = json.loads(raw_args) if isinstance(raw_args, str) else raw_args
            last_result = run_tool(db, org_id, fn.get("name"), args, role=role,
                                   user_branch_ids=user_branch_ids,
                                   branch_id=branch_id)
            payload = {"answer": last_result["answer"],
                       "intent": last_result["intent"],
                       "report": last_result["report"],
                       "data": last_result["data"]}
            messages.append({"role": "tool", "tool_call_id": call.get("id", ""),
                             "content": json.dumps(payload, default=str)[:12000]})
    raise ValueError("LLM did not produce a final answer")


def _llm_no_tool_result(db, org_id, question, branch_id, context, role,
                        user_branch_ids):
    """Report/follow-ups shell for an LLM answer that used no tool.

    Greetings, thanks, small talk and clarifying questions get their
    conversational intent with report=None; anything else keeps the
    historical help report.
    """
    state, intent, _ = prepare(db, org_id, question, branch_id=branch_id,
                               context=context, role=role,
                               user_branch_ids=user_branch_ids)
    if intent not in NO_REPORT_INTENTS and intent != "help":
        intent = "help"
    return run_query(state, intent)


def _llm_answer(db, org_id, question, branch_id, history, context, role,
                user_branch_ids, transport):
    _, _, last_result, content = _llm_tool_rounds(
        db, org_id, question, branch_id, history, context, role,
        user_branch_ids, transport)
    if not content:
        raise ValueError("LLM returned an empty answer")
    if last_result is None:
        last_result = _llm_no_tool_result(db, org_id, question, branch_id,
                                          context, role, user_branch_ids)
    out = dict(last_result)
    out["answer"] = content
    return out


# ------------------------------------------------------------------ chat ----
def prepare_chat(db, org_id, question, branch_id=None, history=None,
                 context=None, role="owner", user_branch_ids=None,
                 force_export=False):
    """Shared pre-flight for chat() and chat_stream().

    Resolves history-only follow-ups, parses the question and validates the
    branch scope (raising ApiError for cross-org / no-access branches), so
    the streaming endpoint can surface those as HTTP errors before the
    first SSE event is sent.
    """
    configured = llm_configured()
    # follow-up modifiers ("and last month?", "export this") are resolved
    # deterministically against the previous turn, whichever engine is on.
    if not context and history:
        ents = _extract_entities(db, org_id, question or "")
        if _is_modifier(question or "",
                        detect_intent((question or "").lower(), ents),
                        parse_period(question or ""), ents):
            prev = next((t.get("text") or t.get("content")
                         for t in reversed(history)
                         if t.get("role") == "user"
                         and (t.get("text") or t.get("content"))), None)
            if prev:
                base_state, base_intent, _ = prepare(
                    db, org_id, prev, branch_id=branch_id, role=role,
                    user_branch_ids=user_branch_ids)
                context = context_out(base_state, base_intent, {"chart": None})
    state, intent, export = prepare(db, org_id, question, branch_id=branch_id,
                                    context=context, role=role,
                                    user_branch_ids=user_branch_ids)
    is_modifier = bool(context and context.get("intent") in MODIFIER_INTENTS) \
        and _is_modifier(question or "",
                         detect_intent((question or "").lower(),
                                       _extract_entities(db, org_id,
                                                         question or "")),
                         parse_period(question or ""), {})
    return {"state": state, "intent": intent,
            "export": export or force_export, "context": context,
            "is_modifier": is_modifier, "configured": configured}


def chat(db, org_id, question, branch_id=None, history=None, context=None,
         role="owner", user_branch_ids=None, transport=None, force_export=False):
    prep = prepare_chat(db, org_id, question, branch_id=branch_id,
                        history=history, context=context, role=role,
                        user_branch_ids=user_branch_ids,
                        force_export=force_export)
    state, intent = prep["state"], prep["intent"]
    if prep["configured"] and not prep["is_modifier"]:
        try:
            out = _llm_answer(db, org_id, question, branch_id, history,
                              prep["context"], role, user_branch_ids,
                              transport or LLM_TRANSPORT or _httpx_transport)
            return _finalize(out, "llm", LLM_LABEL, True, prep["export"])
        except Exception:
            out = run_query(state, intent)
            return _finalize(out, "rule-based",
                             LABEL + " (LLM unavailable; built-in engine answered.)",
                             True, prep["export"])
    out = run_query(state, intent)
    return _finalize(out, "rule-based", LABEL, prep["configured"],
                     prep["export"])


def ask(db, org_id, question, branch_id=None, **kwargs):
    """Back-compat entry point (POST /api/ai/ask)."""
    return chat(db, org_id, question, branch_id=branch_id, **kwargs)


# -------------------------------------------------------------- streaming ---
def chunk_answer(text, words_per_chunk=4):
    """Split an answer into word-group chunks that reassemble exactly."""
    words = re.findall(r"\S+\s*", text or "")
    return ["".join(words[i:i + words_per_chunk])
            for i in range(0, len(words), words_per_chunk)] or [""]


def _stream_events(result, engine, label, configured, export):
    """meta -> token* -> report -> done for a completed result dict."""
    yield "meta", {"engine": engine, "label": label,
                   "llm_configured": configured}
    for chunk in chunk_answer(result["answer"]):
        yield "token", {"text": chunk}
    yield "report", _report_event(result, export)
    yield "done", {}


def _report_event(final, export):
    return {"report": final["report"], "follow_ups": final["follow_ups"],
            "context": final["context"], "intent": final["intent"],
            "csv": final["csv"], "answer": final["answer"],
            "data": final["data"], "chart": final["chart"]}


def chat_stream(db, org_id, question, branch_id=None, history=None,
                context=None, role="owner", user_branch_ids=None,
                transport=None, stream_transport=None, force_export=False,
                prepared=None):
    """Yield (event, data) SSE tuples: meta, token*, report, done | error.

    Built-in engine: the computed answer is chunked into word groups.
    LLM engine: tool-call rounds run first, then the final completion is
    streamed token-by-token. If the LLM fails before any token is sent,
    the built-in engine answers instead (meta says so honestly); if it
    fails mid-stream after tokens were sent, an error event follows the
    partial answer, then the report (from the tool result when available)
    and done.
    """
    prep = prepared or prepare_chat(
        db, org_id, question, branch_id=branch_id, history=history,
        context=context, role=role, user_branch_ids=user_branch_ids,
        force_export=force_export)
    state, intent, export = prep["state"], prep["intent"], prep["export"]
    try:
        if prep["configured"] and not prep["is_modifier"]:
            yield from _llm_stream(db, org_id, question, branch_id, history,
                                   prep, role, user_branch_ids, transport,
                                   stream_transport)
            return
        result = _finalize(run_query(state, intent), "rule-based", LABEL,
                           prep["configured"], export)
        yield from _stream_events(result, "rule-based", LABEL,
                                  prep["configured"], export)
    except Exception:
        yield "error", {"message": "Sorry — something went wrong while "
                                   "answering that. Please try again."}
        yield "done", {}


def _llm_stream(db, org_id, question, branch_id, history, prep, role,
                user_branch_ids, transport, stream_transport):
    state, intent, export = prep["state"], prep["intent"], prep["export"]
    fallback_label = LABEL + " (LLM unavailable; built-in engine answered.)"
    try:
        messages, settings, last_result, _ = _llm_tool_rounds(
            db, org_id, question, branch_id, history, prep["context"], role,
            user_branch_ids, transport or LLM_TRANSPORT or _httpx_transport)
        stream = (stream_transport or LLM_STREAM_TRANSPORT
                  or _httpx_stream_transport)(messages, settings)
        iterator = iter(stream)
        first = next(iterator, None)
        if first is None or first == "":
            # pull until a non-empty delta; empty stream = failure
            first = next((t for t in iterator if t), None)
        if not first:
            raise ValueError("LLM returned an empty streamed answer")
    except Exception:
        # Nothing sent yet: built-in engine answers, meta says so.
        result = _finalize(run_query(state, intent), "rule-based",
                           fallback_label, True, export)
        yield from _stream_events(result, "rule-based", fallback_label,
                                  True, export)
        return
    yield "meta", {"engine": "llm", "label": LLM_LABEL, "llm_configured": True}
    parts = [first]
    yield "token", {"text": first}
    stream_error = False
    try:
        for text in iterator:
            if text:
                parts.append(text)
                yield "token", {"text": text}
    except Exception:
        stream_error = True
    if last_result is None:
        last_result = _llm_no_tool_result(db, org_id, question, branch_id,
                                          prep["context"], role,
                                          user_branch_ids)
    out = dict(last_result)
    out["answer"] = "".join(parts)
    result = _finalize(out, "llm", LLM_LABEL, True, export)
    if stream_error:
        yield "error", {"message": "The answer was cut short — the AI "
                                   "provider connection dropped mid-reply."}
    yield "report", _report_event(result, export)
    yield "done", {}
