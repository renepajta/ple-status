"""Read-only, public-safe executive summaries of completed Open-21 sweeps."""
from __future__ import annotations

import math
from pathlib import Path
import re
from typing import Any


TAKEAWAY_SCHEMA = "PLE_BENCHMARK_TAKEAWAYS_V2"
TAGS = {"Win", "Root Cause", "Fix Shipped", "Architecture"}
PRIVATE_PATH_RE = re.compile(
    r"/(?:home|mnt|Users|tmp|filesystem|workspace)/(?:[^\s`\"'<>,;|)\]}]+)",
    re.IGNORECASE,
)
POST_GRADE_RE = re.compile(
    r"\b(?:post[-_ ]?grad\w*|(?:final|graded|actual|benchmark)[ _-]?scores?|"
    r"score[_ ]?(?:a|ab)|reward|verdict|brier[_ ]?loss)\b"
    r"|\b(?:score[sd]?|grading result)\s*(?:[:=]|\d)",
    re.IGNORECASE,
)


def sealed_mentioned(text: str, sealed_ids: set[str]) -> bool:
    lowered = text.casefold()
    return any(alias in lowered for task in sealed_ids
               for alias in (task.casefold(), task.replace("-", " ").casefold()))


def concise_text(value: Any, limit: int, *, forbidden: re.Pattern,
                 sealed_ids: set[str], blind: bool = False, sentence: bool = False) -> str:
    if not isinstance(value, str):
        raise ValueError("Public benchmark text must be a string")
    # Validate the entire source before truncation, so unsafe suffixes cannot hide.
    if sealed_mentioned(value, sealed_ids) or (blind and POST_GRADE_RE.search(value)):
        raise ValueError("Public benchmark text contains sealed identity or post-grade information")
    value = PRIVATE_PATH_RE.sub(
        lambda match: "[path omitted]" + match[0][len(match[0].rstrip(".!?")):], value,
    )
    if forbidden.search(value):
        raise ValueError("Public benchmark text contains private information")
    value = re.sub(r"[`*_#]", "", value)
    value = re.sub(r"\s+", " ", value).strip()
    if not value or re.search(r"[|{}]", value):
        raise ValueError("Public benchmark text is empty or contains raw table/dictionary syntax")
    if sentence:
        value = re.split(r"(?<=[.!?])\s+(?=[A-Z])", value, maxsplit=1)[0]
    if len(value) > limit:
        value = value[:limit - 3].rsplit(" ", 1)[0].rstrip(",;:.") + "..."
    return value


def validate_takeaways(items: Any, *, forbidden: re.Pattern, sealed_ids: set[str]) -> list[dict]:
    if not isinstance(items, list) or not 4 <= len(items) <= 5:
        raise ValueError("Executive takeaways require four or five items")
    for item in items:
        if not isinstance(item, dict) or set(item) != {"tag", "title", "summary"} or item["tag"] not in TAGS:
            raise ValueError("Invalid executive takeaway fields")
        for field, limit in (("title", 90), ("summary", 240)):
            text = item[field]
            if not isinstance(text, str) or len(text) > limit:
                raise ValueError("Executive takeaway exceeds text limit")
            if concise_text(text, limit, forbidden=forbidden, sealed_ids=sealed_ids) != text:
                raise ValueError("Executive takeaway is not clean public text")
    return items


def build_takeaways(run_dir: Path, summary: dict, *, forbidden: re.Pattern,
                    sealed_ids: set[str]) -> dict:
    report_path = run_dir / "META_HARNESS_REPORT.md"
    if report_path.is_symlink():
        raise ValueError("Meta-harness report must not be a symbolic link")
    report = report_path.read_text(encoding="utf-8") if report_path.is_file() else ""
    run_id = summary["run_id"]
    items: list[dict] = []

    def card(tag: str, title: str, text: str) -> None:
        items.append({"tag": tag, "title": title, "summary": text})

    if run_id == "open21-f21-bench1" and "stage5_repair_regression_or_no_lift" in report:
        card("Root Cause", "Tool discovery was a recurring harness risk",
             "The offline report flagged discovery or call failures on 19 open tasks. Require capability discovery and persisted write/read-back receipts; these are trace hypotheses, not hidden-criterion diagnoses.")
        card("Root Cause", "Queue starvation needs its own recovery policy",
             "Four tasks showed timeout or queue-starvation signals. Bound queue waits independently of execution and use fair admission with bounded retry.")
        card("Architecture", "Hard constraints need executable evidence",
             "Five tasks showed Stage-4 hard-constraint gaps; one exposed an incomplete mechanical audit. Bind public requirements to nonvacuous checks and source evidence.")
        card("Architecture", "Regression locks must preserve real engineering work",
             "Seventeen tasks showed regression or no-lift signals. Preserve unrelated artifacts and require digest-bound evidence before rollback; a no-op is not a repair gain.")
        card("Architecture", "Keep proposed fixes separate from proven improvements",
             "The report marks promotion gates as pending and leaves unresolved mechanisms explicit. Carry forward only task-agnostic invariants; repeated open-task adaptation is not generalization evidence.")
    elif run_id == "open21-f22-bench2" and all(word in report for word in ("SUMIFS", "424", "408", "160k")):
        card("Win", "Removing Stage-0/4 DSL interference unlocked MCP gains",
             "MCP improved about +5.45 pp over F2.1; solar-witness gained +61.2 pp. Preserve the simpler architecture, while treating this single-sweep comparison as evidence rather than causal proof.")
        card("Fix Shipped", "F2.3 removes meters that prompted premature stops",
             "The visible 160k harness meter induced three premature Stage-1 stops. F2.3 keeps resource management silent so the solver continues engineering instead of volunteering a handoff.")
        card("Fix Shipped", "F2.3 retries transient errors and reports holds honestly",
             "Unretried HTTP 500/408 errors wiped three multi-hour solves. F2.3 adds lossless retries and keeps infrastructure holds unmeasured, rather than disguising them as engineering zeros.")
        card("Fix Shipped", "F2.3 protects valid formulas from false rollback",
             "Uncached SUMIFS formula value tags triggered a false Stage-5 rollback to a placeholder. F2.3 normalizes formula caches and limits rollback to objective corruption.")
        card("Fix Shipped", "F2.3 fixes cache placement behind 424 rate-limit stalls",
             "A 98.1% prompt-cache miss rate amplified 424 pool-level HTTP 429 stalls. F2.3 rolls cache markers across system, tools and recent messages; sweep results must still verify the benefit.")
    else:
        # Only explicit editorial bullets are eligible, never tables, code or task lists.
        in_code = False
        for line in report.splitlines():
            if line.lstrip().startswith("```"):
                in_code = not in_code
            if in_code:
                continue
            match = re.match(r"^\s*[-*]\s+\[(" + "|".join(sorted(TAGS)) + r")\]\s+([^:]+):\s+(.+)$", line)
            if not match:
                continue
            tag, title, text = match.groups()
            items.append({
                "tag": tag,
                "title": concise_text(title, 90, forbidden=forbidden, sealed_ids=sealed_ids),
                "summary": concise_text(text, 240, forbidden=forbidden, sealed_ids=sealed_ids),
            })
            if len(items) == 5:
                break

        tasks = summary.get("tasks", [])
        measured = [row for row in tasks if row.get("ab_measured") and
                    isinstance(row.get("score_ab"), (int, float)) and math.isfinite(row["score_ab"])]
        paired = [row for row in measured if row.get("comparable", True) and
                  isinstance(row.get("score_a"), (int, float)) and math.isfinite(row["score_a"])]
        holds = len(tasks) - len(measured)
        defaults = [
            {"tag": "Win", "title": "Completed sweep coverage",
             "summary": f"{len(measured)} of {len(tasks)} open tasks have measured final results; {holds} remain unmeasured. Keep infrastructure holds separate from measured failures."},
            {"tag": "Architecture", "title": "Paired repair evidence",
             "summary": (f"{len(paired)} tasks have comparable draft and final results. Mean paired lift is "
                         f"{sum(row['score_ab'] - row['score_a'] for row in paired) / len(paired) * 100:+.2f} pp. "
                         "Use paired evidence, not a best-of composite, to judge repair value.") if paired else
                        "No comparable draft/final pairs were recorded. Preserve the final measurements without inventing a repair lift."},
            {"tag": "Architecture", "title": "Rollback and reuse are not fresh repair gains",
             "summary": f"{sum(bool(row.get('reuses_a') or row.get('reused_a')) for row in tasks)} tasks explicitly reused Snapshot A. Audit corruption and source evidence before changing the regression lock."},
            {"tag": "Architecture", "title": "Compaction and generalization guardrails",
             "summary": f"{sum(row.get('compactions', 0) or 0 for row in tasks)} compactions were recorded. Keep the eight holdouts sealed and validate task-agnostic changes on subsequent sweeps."},
        ]
        items.extend(defaults[:max(0, 4 - len(items))])
    validate_takeaways(items, forbidden=forbidden, sealed_ids=sealed_ids)
    return {"run_id": run_id, "recipe": summary["recipe"], "takeaways": items}
