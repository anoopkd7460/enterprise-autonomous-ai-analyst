"""Small versioned reference set. Expectations are independent of model replies."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Case:
    key: str
    question: str
    route: str
    facts: tuple[str, ...]
    sql_value: int | None = None
    evidence: str | None = None
    statistic: tuple[str, float] | None = None


DOCUMENTS = {
    "logistics": "The warehouse delay was caused by a forklift shortage.",
    "returns": "The returns policy allows refunds within 21 days.",
    "campaign": "The spring sales decline was caused by a campaign pause.",
    "support": "The support policy promises email replies within 48 hours.",
}

CASES = (
    Case("total", "What is total revenue in the SQL sales table?", "sql",
         ("1349000",), sql_value=1349000),
    Case("north", "How many units were sold in North in the SQL database?", "sql",
         ("465",), sql_value=465),
    Case("refund", "According to the returns policy, how many days for refunds?",
         "document", ("21", "days"), evidence="returns"),
    Case("delay", "What caused the warehouse delay according to the logistics report?",
         "document", ("forklift", "shortage"), evidence="logistics"),
    Case("maximum", "What is the maximum revenue in the uploaded CSV?", "analytics",
         ("200000",), statistic=("max", 200000)),
    Case("median", "What is the median units_sold in the uploaded CSV?", "analytics",
         ("115",), statistic=("median", 115)),
    Case("combined", "What is total revenue in the SQL database and why did spring sales decline according to the report?",
         "both", ("1349000", "campaign", "pause"), sql_value=1349000, evidence="campaign"),
)

# Scripted provider outputs exercise orchestration, not model accuracy.
REPLIES = {
    "total": ["sql", "SELECT SUM(revenue) FROM public.sales", "Revenue is 1,349,000."],
    "north": ["sql", "SELECT SUM(units_sold) FROM public.sales WHERE region = 'North'",
              "North sold 465 units."],
    "refund": ["document", "Refunds are available for 21 days."],
    "delay": ["document", "A forklift shortage delayed the warehouse."],
    "maximum": ["Maximum revenue was 200,000."],
    "median": ["The median was 115 units."],
    "combined": ["SELECT SUM(revenue) FROM public.sales", "Revenue is 1349000.",
                 "A campaign pause caused the decline.",
                 "Revenue is 1349000. A campaign pause caused the spring decline."],
}
