#!/usr/bin/env python3
"""Deterministic single-command sync of cleared benchmark summaries into the Fieldbook.

Reads completed Open-21 summaries, optional editorial meta-harness reports,
and per-task score-blind bundle receipts (falling back to worker results).
Legacy V1 observations and single-run V2 takeaway artifacts remain importable.

Validates fail-closed against `site/rings.json` (blocking sealed holdout tasks,
private filesystem paths, IPv4 literals, credentials, post-score interview keys,
and raw evaluator files), then atomically writes:
  - `site/benchmark_observations.json` (V2 takeaways keyed by run ID)
  - `site/activity.json` (paired results plus concise, score-blind task interviews)
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sys
from typing import Any

from benchmark_takeaways import (
    POST_GRADE_RE, TAKEAWAY_SCHEMA, build_takeaways, concise_text, sealed_mentioned,
    validate_takeaways,
)

SCHEMA_ID = "PLE_BENCHMARK_OBSERVATIONS_V1"
ISO_UTC_RE = re.compile(r"^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\dZ$")
SHA256_RE = re.compile(r"^(?:sha256:)?[0-9a-f]{12,64}$", re.IGNORECASE)

FORBIDDEN_TEXT_RE = re.compile(
    r"(?:[a-z]:[\\/](?:Users|Windows)[\\/]|/(?:home|mnt|Users|tmp|filesystem|workspace)/)[^\"' \n]+"
    r"|\b(?:\d{1,3}\.){3}\d{1,3}\b"
    r"|-----BEGIN [A-Z ]*PRIVATE KEY-----"
    r"|\b(?:gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{20,}|xox[baprs]-[a-z0-9-]{20,})"
    r"|(?:test-stdout|reward)[.]txt"
    r"|stage_b_sealed_holdout"
    r"|\b(?:password|passwd|secret|token|api[_-]?key|authorization)\s*[:=]"
    r"|\bBearer\s+\S+",
    re.IGNORECASE,
)

POST_SCORE_INTERVIEW_KEYS = frozenset(
    {
        "score",
        "scores",
        "score_a",
        "score_ab",
        "final_score",
        "verdict",
        "verdicts",
        "brier_loss",
        "outcome",
        "reward",
    }
)

HARNESS_STAGE_SPECS: tuple[tuple[int, str], ...] = (
    (0, "Compile"),
    (1, "Solve (Snapshot A)"),
    (2, "Mechanical Check"),
    (3, "Surgical Repair"),
    (4, "Source-Arbitrated Review"),
    (5, "Regression Lock (Final A+B)"),
)


class BenchmarkSyncError(ValueError):
    """Raised when an input artifact fails schema, cohort, or public-safety validation."""


def _reject_symlink(path: Path, label: str) -> None:
    if path.is_symlink():
        raise BenchmarkSyncError(f"{label} must not be a symbolic link: {path.name}")


def _read_json(path: Path, label: str) -> Any:
    _reject_symlink(path, label)
    if not path.is_file():
        raise BenchmarkSyncError(f"{label} not found: {path.name}")
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise BenchmarkSyncError(f"{label} could not be parsed as JSON") from exc


def _atomic_write_json(target: Path, payload: Any) -> None:
    _reject_symlink(target, target.name)
    target.parent.mkdir(parents=True, exist_ok=True)
    scratch = target.parent / f".{target.name}.{os.getpid()}.tmp"
    _reject_symlink(scratch, scratch.name)
    rendered = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"
    try:
        scratch.write_text(rendered, encoding="utf-8")
        os.replace(scratch, target)
    finally:
        if scratch.exists():
            scratch.unlink(missing_ok=True)


def _load_rings(root: Path) -> tuple[list[str], set[str], set[str]]:
    rings_path = root / "site" / "rings.json"
    rings = _read_json(rings_path, "site/rings.json")
    if not isinstance(rings, dict):
        raise BenchmarkSyncError("site/rings.json must be an object")
    anchor = rings.get("anchor")
    open_wave = rings.get("openWave")
    sealed = rings.get("sealedHoldout")
    if (
        not isinstance(anchor, list)
        or not isinstance(open_wave, list)
        or not isinstance(sealed, list)
        or not all(isinstance(x, str) and x for x in (*anchor, *open_wave, *sealed))
    ):
        raise BenchmarkSyncError("site/rings.json lists must contain non-empty task IDs")
    open_ordered = [*anchor, *open_wave]
    open_set = set(open_ordered)
    sealed_set = set(sealed)
    if len(open_ordered) != 21 or len(open_set) != 21 or len(sealed_set) != 8 or not open_set.isdisjoint(sealed_set):
        raise BenchmarkSyncError("site/rings.json must partition 21 open tasks and 8 disjoint sealed holdouts")
    return open_ordered, open_set, sealed_set


def _clean_text(value: Any, *, label: str, max_len: int, sealed_ids: set[str]) -> str:
    if not isinstance(value, str):
        raise BenchmarkSyncError(f"{label}: expected string")
    collapsed = re.sub(r"\s+", " ", value).strip()
    if not collapsed or len(collapsed) > max_len:
        raise BenchmarkSyncError(f"{label}: empty or exceeds {max_len} characters")
    if FORBIDDEN_TEXT_RE.search(collapsed):
        raise BenchmarkSyncError(f"{label}: contains private path, IP, credential, or forbidden token")
    for sealed_id in sealed_ids:
        if sealed_mentioned(collapsed, {sealed_id}):
            raise BenchmarkSyncError(f"{label}: references sealed holdout task")
    return collapsed


def _task_blind_interview(run_dir: Path, task_id: str, sealed_ids: set[str]) -> dict[str, Any]:
    task_dir = run_dir / "tasks" / task_id
    receipt_path = task_dir / "ab_bundle" / "receipt.json"
    worker_path = task_dir / "worker_result.json"
    for path in (task_dir, task_dir / "ab_bundle", receipt_path, worker_path):
        _reject_symlink(path, "Task interview source")
    receipt = _read_json(receipt_path, "Task receipt") if receipt_path.is_file() else {}
    worker = _read_json(worker_path, "Worker result") if worker_path.is_file() else {}
    if not isinstance(receipt, dict) or not isinstance(worker, dict):
        raise BenchmarkSyncError("Task interview sources must be objects")
    blind = receipt.get("blind_interview") or worker.get("blind_interview") or {}
    if not isinstance(blind, dict):
        raise BenchmarkSyncError("Task blind_interview must be an object")

    def reject_post_grade(value: Any) -> None:
        if isinstance(value, dict):
            for key, child in value.items():
                if str(key).lower() in POST_SCORE_INTERVIEW_KEYS or POST_GRADE_RE.search(str(key)):
                    raise BenchmarkSyncError("Task blind interview contains post-score keys")
                reject_post_grade(child)
        elif isinstance(value, list):
            for child in value:
                reject_post_grade(child)

    reject_post_grade(blind)

    def clean(value: Any, limit: int, *, sentence: bool = False) -> str:
        try:
            return concise_text(value, limit, forbidden=FORBIDDEN_TEXT_RE,
                                sealed_ids=sealed_ids, blind=True, sentence=sentence)
        except ValueError as exc:
            raise BenchmarkSyncError(f"Task interview: {exc}") from exc

    confidence = blind.get("confidence")
    if confidence is not None and (
        isinstance(confidence, bool) or not isinstance(confidence, (int, float))
        or not math.isfinite(confidence) or not 0 <= confidence <= 1
    ):
        raise BenchmarkSyncError("Task interview confidence must be a number in 0..1")

    def signals(field: str) -> list[str]:
        values = blind.get(field, [])
        if not isinstance(values, list):
            raise BenchmarkSyncError(f"Task interview {field} must be a list")
        # Validate all signals, including those omitted from the concise projection.
        return list(dict.fromkeys(clean(value, 160, sentence=True) for value in values))[:2]

    result = {
        "confidence": confidence,
        "hardestJudgment": clean(blind.get("hardest_engineering_judgment") or
                                 "No score-blind interview was recorded.", 220, sentence=True),
        "conflicts": signals("authority_or_source_conflicts"),
        "weakPoints": signals("suspected_weak_points"),
    }
    reason = receipt.get("failure_reason") or worker.get("failure_reason")
    if receipt.get("disposition") == "hold" or reason:
        if reason and not isinstance(reason, str):
            raise BenchmarkSyncError("Task failure reason must be text")
        reason = reason or "Harness held the task; no further reason was recorded."
        # Validate before shortening even a long exception message to its HTTP codes.
        cleaned = clean(reason.replace("_", " "), 160)
        codes = list(dict.fromkeys(re.findall(r"\bHTTP\s+(?:408|429|5\d\d)\b", reason, re.IGNORECASE)))
        result["failureReason"] = "Model " + " / ".join(codes) if codes else cleaned.removeprefix("RuntimeError: ")
    return result


def _clean_string_list(
    value: Any,
    *,
    label: str,
    max_items: int = 12,
    max_item_len: int = 240,
    sealed_ids: set[str],
) -> list[str]:
    if not isinstance(value, list) or len(value) > max_items:
        raise BenchmarkSyncError(f"{label}: expected list of at most {max_items} strings")
    out: list[str] = []
    seen: set[str] = set()
    for idx, raw in enumerate(value):
        cleaned = _clean_text(raw, label=f"{label}[{idx}]", max_len=max_item_len, sealed_ids=sealed_ids)
        key = cleaned.lower()
        if key not in seen:
            seen.add(key)
            out.append(cleaned)
    return out


def _coerce_signal_items(raw: Any, *, sealed_ids: set[str], label: str) -> list[str]:
    if raw is None:
        return []
    if isinstance(raw, str):
        parts = [p.strip() for p in re.split(r"[;\n]+", raw) if p.strip()]
        return [
            _clean_text(part, label=label, max_len=240, sealed_ids=sealed_ids)
            for part in parts[:4]
        ]
    if isinstance(raw, list):
        items: list[str] = []
        for idx, entry in enumerate(raw[:6]):
            if isinstance(entry, str) and entry.strip():
                items.append(_clean_text(entry, label=f"{label}[{idx}]", max_len=240, sealed_ids=sealed_ids))
            elif isinstance(entry, dict):
                text_val = entry.get("summary") or entry.get("point") or entry.get("item") or entry.get("label")
                if isinstance(text_val, str) and text_val.strip():
                    items.append(_clean_text(text_val, label=f"{label}[{idx}]", max_len=240, sealed_ids=sealed_ids))
        return items
    return []


def _extract_blind_interview_signals(
    interviews_payload: Any,
    *,
    open_ids: set[str],
    sealed_ids: set[str],
) -> dict[str, dict[str, Any]]:
    if not isinstance(interviews_payload, dict):
        raise BenchmarkSyncError("blind_interviews_21.json must be a JSON object")
    lower_root_keys = {str(k).lower() for k in interviews_payload.keys()}
    if lower_root_keys & POST_SCORE_INTERVIEW_KEYS:
        raise BenchmarkSyncError("blind_interviews_21.json contains post-score keys at root")
    interviews_map = interviews_payload.get("interviews")
    if not isinstance(interviews_map, dict):
        raise BenchmarkSyncError("blind_interviews_21.json must define an 'interviews' object")

    extracted: dict[str, dict[str, Any]] = {}
    for task_id, blob in interviews_map.items():
        if task_id in sealed_ids or task_id not in open_ids:
            raise BenchmarkSyncError("blind_interviews_21.json contains non-open or sealed task ID")
        if isinstance(blob, dict):
            lower_keys = {str(k).lower() for k in blob.keys()}
            if lower_keys & POST_SCORE_INTERVIEW_KEYS:
                raise BenchmarkSyncError(f"blind_interviews_21.json[{task_id}] contains post-score keys")
            conf_raw = (
                blob.get("confidence")
                if "confidence" in blob
                else blob.get("self_confidence", blob.get("confidence_level"))
            )
            conf_str: str | None = None
            if isinstance(conf_raw, (int, float)) and not isinstance(conf_raw, bool) and math.isfinite(conf_raw):
                if 0.0 <= float(conf_raw) <= 1.0:
                    conf_str = f"{round(float(conf_raw) * 100)}%"
                else:
                    conf_str = f"{round(float(conf_raw), 2)}"
            elif isinstance(conf_raw, str) and conf_raw.strip():
                conf_str = _clean_text(
                    conf_raw,
                    label=f"blind_interviews[{task_id}].confidence",
                    max_len=120,
                    sealed_ids=sealed_ids,
                )

            weak_raw = (
                blob.get("suspected_weak_points")
                or blob.get("suspectedWeakPoints")
                or blob.get("weak_points")
                or blob.get("risks")
            )
            missing_raw = (
                blob.get("missing_inputs")
                or blob.get("missingInputs")
                or blob.get("missing_context")
                or blob.get("assumptions")
            )
            extracted[task_id] = {
                "confidence": conf_str,
                "suspectedWeakPoints": _coerce_signal_items(
                    weak_raw,
                    sealed_ids=sealed_ids,
                    label=f"blind_interviews[{task_id}].suspectedWeakPoints",
                ),
                "missingInputs": _coerce_signal_items(
                    missing_raw,
                    sealed_ids=sealed_ids,
                    label=f"blind_interviews[{task_id}].missingInputs",
                ),
            }
        elif isinstance(blob, str):
            _clean_text(blob, label=f"blind_interviews[{task_id}]", max_len=12000, sealed_ids=sealed_ids)
            extracted[task_id] = {
                "confidence": None,
                "suspectedWeakPoints": [],
                "missingInputs": [],
            }
        else:
            raise BenchmarkSyncError(f"blind_interviews_21.json[{task_id}] must be an object or string")
    return extracted


def validate_and_enrich_observations(
    raw_report: Any,
    *,
    open_ids: set[str],
    sealed_ids: set[str],
    blind_signals: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    if not isinstance(raw_report, dict):
        raise BenchmarkSyncError("Benchmark observations must be a JSON object")
    expected_keys = {"schema", "run_id", "recipe", "observations", "interviews"}
    if set(raw_report.keys()) != expected_keys:
        raise BenchmarkSyncError("Benchmark observations keys must match PLE_BENCHMARK_OBSERVATIONS_V1")
    if raw_report.get("schema") != SCHEMA_ID:
        raise BenchmarkSyncError(f"Unsupported benchmark observations schema: {raw_report.get('schema')!r}")

    run_id = _clean_text(raw_report.get("run_id"), label="run_id", max_len=240, sealed_ids=sealed_ids)
    recipe = _clean_text(raw_report.get("recipe"), label="recipe", max_len=240, sealed_ids=sealed_ids)

    def normalize_items(items: Any, section: str, enrich_interviews: bool = False) -> list[dict[str, Any]]:
        if not isinstance(items, list) or len(items) > 40:
            raise BenchmarkSyncError(f"{section}: expected list of at most 40 entries")
        allowed_item_keys = {
            "kind",
            "title",
            "summary",
            "theme",
            "confidence",
            "suspectedWeakPoints",
            "missingInputs",
            "taskLists",
        }
        normalized: list[dict[str, Any]] = []
        for idx, item in enumerate(items):
            item_label = f"{section}[{idx}]"
            if not isinstance(item, dict):
                raise BenchmarkSyncError(f"{item_label}: expected object")
            extra = set(item.keys()) - allowed_item_keys
            if extra or not {"kind", "title", "summary"}.issubset(item.keys()):
                raise BenchmarkSyncError(f"{item_label}: invalid field set")

            entry: dict[str, Any] = {
                "kind": _clean_text(item["kind"], label=f"{item_label}.kind", max_len=80, sealed_ids=sealed_ids),
                "title": _clean_text(item["title"], label=f"{item_label}.title", max_len=240, sealed_ids=sealed_ids),
                "summary": _clean_text(item["summary"], label=f"{item_label}.summary", max_len=12000, sealed_ids=sealed_ids),
            }

            matched_task_ids: list[str] = []
            task_lists_out: list[dict[str, Any]] | None = None
            if "taskLists" in item and item["taskLists"] is not None:
                raw_lists = item["taskLists"]
                if not isinstance(raw_lists, list) or len(raw_lists) > 12:
                    raise BenchmarkSyncError(f"{item_label}.taskLists: expected up to 12 groups")
                task_lists_out = []
                for g_idx, group in enumerate(raw_lists):
                    g_label = f"{item_label}.taskLists[{g_idx}]"
                    if not isinstance(group, dict) or set(group.keys()) != {"label", "ids"}:
                        raise BenchmarkSyncError(f"{g_label}: expected label and ids")
                    label_str = _clean_text(group["label"], label=f"{g_label}.label", max_len=240, sealed_ids=sealed_ids)
                    ids_raw = group["ids"]
                    if not isinstance(ids_raw, list) or not (1 <= len(ids_raw) <= 21):
                        raise BenchmarkSyncError(f"{g_label}.ids: expected 1..21 open task IDs")
                    clean_ids: list[str] = []
                    for task_id in ids_raw:
                        if not isinstance(task_id, str) or task_id in sealed_ids or task_id not in open_ids:
                            raise BenchmarkSyncError(f"{g_label}.ids: non-open or sealed task ID")
                        if task_id not in clean_ids:
                            clean_ids.append(task_id)
                        if task_id not in matched_task_ids:
                            matched_task_ids.append(task_id)
                    task_lists_out.append({"label": label_str, "ids": clean_ids})

            theme_val = item.get("theme")
            if theme_val is not None:
                entry["theme"] = _clean_text(theme_val, label=f"{item_label}.theme", max_len=160, sealed_ids=sealed_ids)
            elif enrich_interviews and blind_signals and entry["kind"].lower() == "interview takeaway" and task_lists_out:
                entry["theme"] = entry["title"]

            conf_val = item.get("confidence")
            if conf_val is not None:
                entry["confidence"] = _clean_text(conf_val, label=f"{item_label}.confidence", max_len=240, sealed_ids=sealed_ids)
            elif enrich_interviews and blind_signals and matched_task_ids:
                conf_counts: dict[str, int] = {}
                for task_id in matched_task_ids:
                    c_str = (blind_signals.get(task_id) or {}).get("confidence")
                    if c_str:
                        conf_counts[c_str] = conf_counts.get(c_str, 0) + 1
                if conf_counts:
                    summary_conf = ", ".join(
                        f"{k} ({v})" if len(conf_counts) > 1 or v > 1 else k
                        for k, v in conf_counts.items()
                    )
                    entry["confidence"] = _clean_text(
                        summary_conf,
                        label=f"{item_label}.confidence",
                        max_len=240,
                        sealed_ids=sealed_ids,
                    )

            weak_val = item.get("suspectedWeakPoints")
            if weak_val is not None:
                weak_clean = _clean_string_list(weak_val, label=f"{item_label}.suspectedWeakPoints", sealed_ids=sealed_ids)
                if weak_clean:
                    entry["suspectedWeakPoints"] = weak_clean
            elif enrich_interviews and blind_signals and matched_task_ids:
                agg_weak: list[str] = []
                seen_weak: set[str] = set()
                for task_id in matched_task_ids:
                    for w in (blind_signals.get(task_id) or {}).get("suspectedWeakPoints", []):
                        if w.lower() not in seen_weak and len(agg_weak) < 4:
                            seen_weak.add(w.lower())
                            agg_weak.append(w)
                if agg_weak:
                    entry["suspectedWeakPoints"] = agg_weak

            missing_val = item.get("missingInputs")
            if missing_val is not None:
                missing_clean = _clean_string_list(missing_val, label=f"{item_label}.missingInputs", sealed_ids=sealed_ids)
                if missing_clean:
                    entry["missingInputs"] = missing_clean
            elif enrich_interviews and blind_signals and matched_task_ids:
                agg_missing: list[str] = []
                seen_missing: set[str] = set()
                for task_id in matched_task_ids:
                    for m in (blind_signals.get(task_id) or {}).get("missingInputs", []):
                        if m.lower() not in seen_missing and len(agg_missing) < 4:
                            seen_missing.add(m.lower())
                            agg_missing.append(m)
                if agg_missing:
                    entry["missingInputs"] = agg_missing

            if task_lists_out is not None:
                entry["taskLists"] = task_lists_out

            normalized.append(entry)
        return normalized

    return {
        "schema": SCHEMA_ID,
        "run_id": run_id,
        "recipe": recipe,
        "observations": normalize_items(raw_report.get("observations"), "observations", enrich_interviews=False),
        "interviews": normalize_items(raw_report.get("interviews"), "interviews", enrich_interviews=True),
    }


def _bounded_score(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise BenchmarkSyncError(f"{label}: expected finite numeric score")
    score = round(float(value), 6)
    if score < 0.0 or score > 1.0:
        raise BenchmarkSyncError(f"{label}: score {score} outside [0, 1]")
    return score


def _bounded_nonneg_int(value: Any, default: int | None = None) -> int | None:
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, int) and 0 <= value <= 100_000_000:
        return value
    return default


def _bounded_seconds(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)) and math.isfinite(value) and 0.0 <= float(value) <= 604800.0:
        return round(float(value), 3)
    return None


def _clean_digest(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    trimmed = value.strip()
    if SHA256_RE.match(trimmed):
        return trimmed.lower()
    return None


def _task_token_counts(run_dir: Path, task_id: str) -> dict[str, int]:
    bundle = run_dir / "tasks" / task_id / "ab_bundle"
    for path in (run_dir / "tasks", bundle.parent, bundle, bundle / "traces"):
        _reject_symlink(path, "task telemetry directory")
    counts: dict[str, int] = {}
    receipt = bundle / "receipt.json"
    if receipt.exists():
        payload = _read_json(receipt, "task receipt")
        for section in (payload, payload.get("timing", {}), payload.get("usage", {})):
            for key in ("input_tokens", "output_tokens", "cache_read_input_tokens"):
                if key in section:
                    value = _bounded_nonneg_int(section[key])
                    if value is None:
                        raise BenchmarkSyncError(f"Task receipt {key} must be a non-negative integer")
                    counts[key] = value
    usages = []
    for path in sorted((bundle / "traces").glob("*_trace.json")):
        trace = _read_json(path, "task trace")
        usages.extend(event["usage"] for event in trace.get("events", [])
                      if event.get("type") == "assistant" and isinstance(event.get("usage"), dict))
    if usages:
        for key in ("input_tokens", "output_tokens", "cache_read_input_tokens"):
            if not all(key in usage for usage in usages):
                continue
            values = [_bounded_nonneg_int(usage[key]) for usage in usages]
            if any(value is None for value in values):
                raise BenchmarkSyncError(f"Task trace {key} must be a non-negative integer")
            total = sum(values)
            # Anthropic trace input excludes cache reads/writes; gateway input includes both.
            if key == "input_tokens":
                for usage in usages:
                    for cache_key in ("cache_creation_input_tokens", "cache_read_input_tokens"):
                        value = _bounded_nonneg_int(usage.get(cache_key, 0))
                        if value is None:
                            raise BenchmarkSyncError("Invalid trace cache token count")
                        total += value
            if key not in counts or key == "cache_read_input_tokens":
                counts[key] = total
    return counts


def _sweep_wall_seconds(summary: dict[str, Any]) -> float | None:
    if summary.get("started_at") is not None and summary.get("finished_at") is not None:
        try:
            start = datetime.fromisoformat(summary["started_at"].replace("Z", "+00:00"))
            finish = datetime.fromisoformat(summary["finished_at"].replace("Z", "+00:00"))
            if start.tzinfo is None or finish.tzinfo is None:
                raise ValueError("Missing timezone")
            seconds = _bounded_seconds((finish - start).total_seconds())
        except (ValueError, TypeError, AttributeError) as exc:
            raise BenchmarkSyncError("Invalid sweep start/finish timestamps") from exc
        if seconds is None:
            raise BenchmarkSyncError("Invalid elapsed sweep wall-clock")
        return seconds
    return _bounded_seconds(summary.get("elapsed_sec"))


def _resolve_iso_utc(explicit_at: str | None, ab_summary: dict[str, Any] | None, fallback_path: Path) -> str:
    candidates = [
        explicit_at,
        (ab_summary or {}).get("completed_at_utc"),
        (ab_summary or {}).get("finished_at"),
        (ab_summary or {}).get("captured_at_utc"),
        (ab_summary or {}).get("at"),
    ]
    for candidate in candidates:
        if isinstance(candidate, str) and ISO_UTC_RE.match(candidate.strip()):
            return candidate.strip()
    mtime = fallback_path.stat().st_mtime
    return datetime.fromtimestamp(mtime, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def build_open_activity_run(
    ab_summary: Any,
    *,
    expected_run_id: str,
    open_ordered: list[str],
    open_ids: set[str],
    sealed_ids: set[str],
    arm: str = "candidate",
    at_utc: str,
    run_dir: Path | None = None,
) -> dict[str, Any]:
    if arm not in ("candidate", "control"):
        raise BenchmarkSyncError(f"Unsupported arm: {arm!r}")
    if not ISO_UTC_RE.match(at_utc):
        raise BenchmarkSyncError(f"Invalid UTC timestamp: {at_utc!r}")
    if not isinstance(ab_summary, dict):
        raise BenchmarkSyncError("benchmarks_ab_summary.json must be a JSON object")

    candidate = ab_summary.get("candidate") or {}
    if not isinstance(candidate, dict):
        raise BenchmarkSyncError("candidate must be an object")
    is_f20 = bool(re.search(r"f2[.-]?0|f20", expected_run_id, re.IGNORECASE))
    known_f20 = expected_run_id == "open21-f20-bench1-20261215-180911"
    known_f21 = expected_run_id == "open21-f21-bench1" and candidate.get("commit") == "d626ba022645285f581059802496838198e29737"
    def provenance_text(value: Any, label: str, fallback: str) -> str:
        return _clean_text(value if value is not None else fallback,
                           label=label, max_len=600, sealed_ids=sealed_ids)

    factory_loop = provenance_text(
        ab_summary.get("factory_loop") or ab_summary.get("factoryLoop"),
        "factory_loop", "Open21-AB-v2 · Clean-Room Cold-Start" if known_f21 else "Open21-AB-v2 (Dual-Snapshot A→A+B · ReplayAgent)",
    )
    harness_bundle = {
        "label": provenance_text(candidate.get("name"), "candidate.name",
                                 "FreeHand-5Stage F2.0" if is_f20 else "Unrecorded Open-21 candidate"),
        "commit": provenance_text(candidate.get("commit"), "candidate.commit", "1968399" if known_f20 else "Not recorded"),
        "image": provenance_text(candidate.get("serve_image_tag"), "candidate.serve_image_tag",
                                 "plebench-serve:481fd8f9dde4213c" if known_f20 else "Not recorded"),
        "packs": _clean_string_list(candidate.get("packs", ["Modalities v2", "Stage-0 DSL Fallback", "Physics/3D Pack"] if known_f20 else []),
                                    label="candidate.packs", sealed_ids=sealed_ids),
    }
    model_config = {
        "model": provenance_text(ab_summary.get("model_name") or candidate.get("model"), "model_name",
                                 "claude-opus-5-5" if known_f20 or known_f21 else "Not recorded"),
        "solveEffort": provenance_text(ab_summary.get("solve_effort") or candidate.get("solve_effort"), "solve_effort",
                                       "high" if known_f20 or known_f21 else "Not recorded"),
        "fixEffort": provenance_text(ab_summary.get("fix_effort") or candidate.get("fix_effort"), "fix_effort",
                                     "medium" if known_f20 or known_f21 else "Not recorded"),
    }
    summary_run_id = ab_summary.get("run_id")
    if not isinstance(summary_run_id, str) or summary_run_id.strip() != expected_run_id:
        raise BenchmarkSyncError("benchmarks_ab_summary.json run_id does not match benchmark_observations.json")

    raw_tasks = ab_summary.get("tasks")
    if not isinstance(raw_tasks, list) or not raw_tasks:
        raise BenchmarkSyncError("benchmarks_ab_summary.json must contain a non-empty tasks list")

    by_task: dict[str, dict[str, Any]] = {}
    for idx, row in enumerate(raw_tasks):
        if not isinstance(row, dict):
            raise BenchmarkSyncError(f"tasks[{idx}] must be an object")
        task_id = row.get("task")
        if not isinstance(task_id, str) or task_id in sealed_ids or task_id not in open_ids:
            raise BenchmarkSyncError(f"tasks[{idx}] references non-open or sealed task ID")
        if task_id in by_task:
            raise BenchmarkSyncError(f"Duplicate task entry in benchmarks_ab_summary.json: {task_id}")
        by_task[task_id] = row

    if set(by_task) != open_ids or re.search(r"canary", expected_run_id, re.IGNORECASE):
        raise BenchmarkSyncError("Only completed full 21-task Open-21 sweeps may be synced")
    if ab_summary.get("status", "completed") != "completed":
        raise BenchmarkSyncError("Open-21 sweep is not completed")
    if "status" not in ab_summary and not any(
        ISO_UTC_RE.fullmatch(str(ab_summary.get(key, ""))) for key in ("completed_at_utc", "finished_at")
    ):
        raise BenchmarkSyncError("Open-21 sweep needs an explicit completion status or timestamp")
    if (ab_summary.get("sealed_holdout_untouched", True) is not True or
            ab_summary.get("sealed_holdout_count", 8) != 8):
        raise BenchmarkSyncError("Open-21 sweep must leave all 8 sealed holdouts untouched")
    if any(row.get("status") in {"running", "queued", "pending", "paused"} for row in by_task.values()):
        raise BenchmarkSyncError("Open-21 sweep contains unfinished tasks")

    ordered_ids = [t for t in open_ordered if t in by_task]
    trials: list[dict[str, Any]] = []
    ab_entries: list[dict[str, Any]] = []
    any_rolled_back = False
    any_scored = False
    total_compactions = 0

    for task_id in ordered_ids:
        row = by_task[task_id]
        ab_measured = bool(row.get("ab_measured"))
        compactions = _bounded_nonneg_int(row.get("compactions"), 0) or 0
        compaction_violation = bool(row.get("compaction_violation") or row.get("compactionViolation") or compactions > 0)
        zero_badge = "zero_compaction_violation" if compaction_violation else "verified_zero_compactions"
        total_compactions += compactions

        digest_a = _clean_digest(row.get("snapshot_a_digest") or row.get("snapshotADigest"))
        digest_ab = _clean_digest(row.get("final_ab_digest") or row.get("finalABDigest"))
        raw_outcome = str(row.get("repair_outcome") or row.get("repairOutcome") or row.get("disposition") or "").strip()
        raw_outcome = {
            "noop_reuses_a": "clean_verified",
            "rollback_reuses_a": "rolled_back_to_A",
            "repaired_gain": "repaired_verified",
            "repaired_neutral": "repaired_verified",
            "repaired_regression": "repaired_verified",
            "repaired_regressed": "repaired_verified",
            "repaired_unchanged": "repaired_verified",
            "repaired_unmeasured_a": "repaired_verified",
            "partial_a_recovered": "repaired_verified",
            "unmeasured_hold": "hold",
        }.get(raw_outcome, raw_outcome)
        comparable = row.get("comparable", True)
        if not isinstance(comparable, bool):
            raise BenchmarkSyncError(f"tasks[{task_id}].comparable must be a boolean")

        seconds = _bounded_seconds(row.get("elapsed_sec") if "elapsed_sec" in row else row.get("seconds"))
        dispatches = _bounded_nonneg_int(next(
            (row[key] for key in ("agent_turns", "calls", "completed_calls", "dispatches") if row.get(key) is not None),
            None,
        ))
        tools = _bounded_nonneg_int(row.get("tools"))

        if not ab_measured or (comparable and row.get("score_a") is None) or row.get("score_ab") is None or raw_outcome == "hold":
            trial_state = "interrupted"
            trial_score: float | None = None
            ab_state = "interrupted"
            repair_outcome = "hold"
            score_a: float | None = None
            score_ab: float | None = None
            delta_val: float | None = None
        else:
            score_a = None if row.get("score_a") is None else _bounded_score(row["score_a"], f"tasks[{task_id}].score_a")
            score_ab = _bounded_score(row.get("score_ab"), f"tasks[{task_id}].score_ab")
            reused_flag = bool(row.get("reused_a") or row.get("reuses_a"))
            second_grade = bool(row.get("second_grade"))
            digests_distinct = bool(digest_a and digest_ab and digest_a != digest_ab)

            if not comparable:
                repair_outcome = "repaired_verified"
                delta_val = None
            elif raw_outcome in ("rolled_back_to_A", "rollback"):
                repair_outcome = "rolled_back_to_A"
                score_ab = score_a
                delta_val = 0.0
                if digest_a and not digest_ab:
                    digest_ab = digest_a
                any_rolled_back = True
            elif raw_outcome in ("clean_verified", "unchanged_clean", "noop", "reused_a"):
                repair_outcome = "clean_verified" if raw_outcome != "unchanged_clean" else "unchanged_clean"
                score_ab = score_a
                delta_val = 0.0
                if digest_a and not digest_ab:
                    digest_ab = digest_a
            elif raw_outcome in ("repaired_verified", "repaired"):
                repair_outcome = "repaired_verified"
                delta_val = round(score_ab - score_a, 6)
            elif reused_flag:
                repair_outcome = "clean_verified"
                score_ab = score_a
                delta_val = 0.0
                if digest_a and not digest_ab:
                    digest_ab = digest_a
            elif round(score_ab - score_a, 6) != 0.0 or second_grade or digests_distinct or score_ab == 0.0:
                repair_outcome = "repaired_verified"
                delta_val = round(score_ab - score_a, 6)
            else:
                repair_outcome = "clean_verified"
                score_ab = score_a
                delta_val = 0.0

            trial_state = "completed"
            trial_score = score_ab
            ab_state = "completed"
            any_scored = True

        trials.append(
            {
                "arm": arm,
                "slot": 1,
                "task": task_id,
                "release": None,
                "state": trial_state,
                "at": at_utc,
                "seconds": seconds,
                "dispatches": dispatches,
                "tools": tools,
                "checks": None,
                "score": trial_score,
                "kb": row.get("kb") if row.get("kb") in {"ready", "unavailable"} else None,
                "toolkit": row.get("toolkit") if row.get("toolkit") in {"attempted", "observed"} else None,
            }
        )

        ab_entry: dict[str, Any] = {
            "arm": arm,
            "slot": 1,
            "task": task_id,
            "state": ab_state,
            "snapshotAScore": score_a,
            "finalABScore": score_ab,
            "repairDelta": delta_val,
            "compactions": compactions,
            "compactionViolation": compaction_violation,
            "zeroCompactionBadge": zero_badge,
            "repairOutcome": repair_outcome,
            "stageTelemetry": None,
            "wallSeconds": seconds,
        }
        if run_dir is not None:
            ab_entry["blindInterview"] = _task_blind_interview(run_dir, task_id, sealed_ids)
        if not comparable:
            ab_entry["comparable"] = False
        if digest_a:
            ab_entry["snapshotADigest"] = digest_a
        if digest_ab:
            ab_entry["finalABDigest"] = digest_ab
        raw_audit = row.get("tool_audit", row.get("toolAudit"))
        if raw_audit is not None:
            if not isinstance(raw_audit, dict) or set(raw_audit) - {"mcp", "toolkit"} or any(
                value not in {"observed", "attempted", "unavailable", "not_used"} for value in raw_audit.values()
            ):
                raise BenchmarkSyncError(f"tasks[{task_id}].tool_audit contains invalid statuses")
            ab_entry["toolAudit"] = dict(raw_audit)
        artifact_counts = _task_token_counts(run_dir, task_id) if run_dir is not None else {}
        for field, aliases in {
            "inputTokens": ("inputTokens", "cumulative_input_tokens", "input_tokens"),
            "outputTokens": ("outputTokens", "cumulative_output_tokens", "output_tokens"),
            "cachedInputTokens": ("cachedInputTokens", "cache_read_input_tokens"),
            "calls": ("agent_turns", "calls", "completed_calls", "dispatches"),
        }.items():
            value = next((row[key] for key in aliases if row.get(key) is not None), None)
            if value is None:
                value = artifact_counts.get(aliases[-1])
            if value is not None:
                cleaned = _bounded_nonneg_int(value)
                if cleaned is None:
                    raise BenchmarkSyncError(f"tasks[{task_id}].{field} must be a non-negative integer")
                ab_entry[field] = cleaned
        if "cachedInputTokens" in ab_entry and (
            "inputTokens" not in ab_entry or ab_entry["cachedInputTokens"] > ab_entry["inputTokens"]
        ):
            raise BenchmarkSyncError("Task cached input tokens exceed recorded input tokens")
        ab_entries.append(ab_entry)

    run_violation = total_compactions > 0 or any(item["compactionViolation"] for item in ab_entries)
    atomic_rollback = (
        "rolled_back_to_A"
        if any_rolled_back
        else ("clean_locked" if any_scored else "standby")
    )
    run_elapsed = _sweep_wall_seconds(ab_summary)
    worker_seconds = [entry["wallSeconds"] for entry in ab_entries]
    stage_steps = [
        {
            "stage": stage_num,
            "name": stage_name,
            "state": (
                "rolled_back"
                if stage_num == 5 and any_rolled_back
                else ("completed" if any_scored else "pending")
            ),
            "seconds": run_elapsed if (stage_num == 5 and any_scored and len(HARNESS_STAGE_SPECS) == 6) else None,
            "compactions": total_compactions if stage_num == 1 else 0,
        }
        for stage_num, stage_name in HARNESS_STAGE_SPECS
    ]

    digest_id = hashlib.sha256(f"open:{expected_run_id}".encode("utf-8")).hexdigest()[:16]
    return {
        "id": f"activity-{digest_id}",
        "benchmarkRunId": expected_run_id,
        "kind": "open",
        "wave": None,
        "state": "completed",
        "at": at_utc,
        "wallSeconds": run_elapsed,
        "workerWallSeconds": round(sum(worker_seconds), 3) if all(value is not None for value in worker_seconds) else None,
        "factoryLoop": factory_loop,
        "harnessBundle": harness_bundle,
        "modelConfig": model_config,
        "trials": trials,
        "stageTelemetry": {
            "currentStage": 5 if any_scored else None,
            "compactions": total_compactions,
            "compactionViolation": run_violation,
            "zeroCompactionBadge": "zero_compaction_violation" if run_violation else "verified_zero_compactions",
            "atomicRollback": atomic_rollback,
            "stages": stage_steps,
        },
        "abBenchmarks": ab_entries,
    }


def merge_activity_run(existing_activity: Any, new_run: dict[str, Any]) -> list[dict[str, Any]]:
    if not isinstance(existing_activity, list):
        raise BenchmarkSyncError("site/activity.json must contain a JSON array")
    if any(isinstance(item, dict) and item.get("id") == new_run["id"] for item in existing_activity):
        return [new_run if isinstance(item, dict) and item.get("id") == new_run["id"] else item
                for item in existing_activity]
    kept = [
        item
        for item in existing_activity
        if isinstance(item, dict) and item.get("id") != new_run["id"]
    ]
    kept.append(new_run)
    kept.sort(key=lambda item: (str(item.get("at") or ""), str(item.get("id") or "")))
    return kept


def sync_benchmark_to_fieldbook(
    source: Path | None,
    *,
    root: Path,
    ab_summary_path: Path | None = None,
    blind_interviews_path: Path | None = None,
    observations_only: bool = False,
    scores_only: bool = False,
    arm: str = "candidate",
    explicit_at: str | None = None,
    clear: bool = False,
    dry_run: bool = False,
) -> dict[str, Any]:
    root = root.resolve()
    if scores_only and (observations_only or clear):
        raise BenchmarkSyncError("--scores-only cannot be combined with --observations-only or --clear")
    open_ordered, open_ids, sealed_ids = _load_rings(root)
    obs_target = root / "site" / "benchmark_observations.json"
    activity_target = root / "site" / "activity.json"

    if clear:
        _reject_symlink(obs_target, obs_target.name)
        if not dry_run and obs_target.exists():
            obs_target.unlink()
        return {
            "status": "cleared",
            "dry_run": dry_run,
            "observations_target": "site/benchmark_observations.json",
        }

    if source is None:
        raise BenchmarkSyncError("Provide a run directory or benchmark_observations.json path (or --clear)")
    _reject_symlink(source, "source")

    if source.is_dir():
        obs_source = source / "benchmark_observations.json"
        if ab_summary_path is None and not observations_only:
            candidate_ab = source / "benchmarks_ab_summary.json"
            if candidate_ab.exists():
                ab_summary_path = candidate_ab
        if blind_interviews_path is None:
            candidate_interviews = source / "blind_interviews_21.json"
            if candidate_interviews.exists():
                blind_interviews_path = candidate_interviews
    else:
        obs_source = source

    raw_ab = _read_json(ab_summary_path, "benchmarks_ab_summary.json") if ab_summary_path is not None and not observations_only else None
    if raw_ab is None and not observations_only:
        raise BenchmarkSyncError("A completed full Open-21 benchmarks_ab_summary.json is required")
    raw_obs = ({
        "schema": SCHEMA_ID,
        "run_id": raw_ab.get("run_id") if isinstance(raw_ab, dict) else None,
        "recipe": raw_ab.get("recipe") if isinstance(raw_ab, dict) else None,
        "observations": [], "interviews": [],
    } if scores_only or not obs_source.exists() else _read_json(obs_source, "benchmark_observations.json"))
    if scores_only and raw_ab is None:
        raise BenchmarkSyncError("--scores-only requires benchmarks_ab_summary.json")
    blind_signals: dict[str, dict[str, Any]] | None = None
    if blind_interviews_path is not None and not scores_only:
        raw_interviews = _read_json(blind_interviews_path, "blind_interviews_21.json")
        if not isinstance(raw_interviews, dict) or not isinstance(raw_interviews.get("interviews"), dict):
            raise BenchmarkSyncError("blind_interviews_21.json must define an interviews object")
        for task_id, interview in raw_interviews["interviews"].items():
            if task_id not in open_ids or not isinstance(interview, dict):
                raise BenchmarkSyncError("Blind interview references a non-open task or invalid object")
            if {str(key).lower() for key in interview} & POST_SCORE_INTERVIEW_KEYS:
                raise BenchmarkSyncError("Blind interview contains post-score keys")

    structured = raw_obs.get("schema") == TAKEAWAY_SCHEMA if isinstance(raw_obs, dict) else False
    if structured:
        try:
            if set(raw_obs) != {"schema", "run_id", "recipe", "takeaways"}:
                raise ValueError("Invalid structured benchmark report fields")
            validate_takeaways(raw_obs["takeaways"], forbidden=FORBIDDEN_TEXT_RE, sealed_ids=sealed_ids)
        except ValueError as exc:
            raise BenchmarkSyncError(str(exc)) from exc
        legacy_obs = {key: raw_obs[key] for key in ("run_id", "recipe")}
        legacy_obs.update(schema=SCHEMA_ID, observations=[], interviews=[])
    else:
        legacy_obs = raw_obs
        if isinstance(raw_obs, dict) and raw_ab is not None:
            rows = raw_obs.get("observations")
            editorial = isinstance(rows, list) and 4 <= len(rows) <= 5 and all(
                isinstance(item, dict) and item.get("kind") in {"Win", "Root Cause", "Fix Shipped", "Architecture"}
                for item in rows
            )
            # Old frozen runners can still emit private, verbose dumps. Their
            # prose is not an input to the new public executive summary.
            legacy_obs = {**raw_obs, "interviews": [],
                          "observations": rows if editorial else []}

    validated_obs = validate_and_enrich_observations(
        legacy_obs,
        open_ids=open_ids,
        sealed_ids=sealed_ids,
        blind_signals=blind_signals,
    )
    if observations_only:
        existing = _read_json(activity_target, "site/activity.json")
        matching = [run for run in existing if run.get("benchmarkRunId") == validated_obs["run_id"]]
        if not any(
            run.get("kind") == "open" and run.get("state") == "completed" and
            len(entries := [entry for entry in run.get("abBenchmarks", []) if entry.get("arm") == "candidate"]) == 21 and
            {entry.get("task") for entry in entries} == open_ids and
            all(entry.get("state") == "completed" or
                (entry.get("repairOutcome") == "hold" and entry.get("state") in {"interrupted", "failed"})
                for entry in entries)
            for run in matching
        ) or "canary" in validated_obs["run_id"].lower():
            raise BenchmarkSyncError("Observations require an already synced completed full Open-21 sweep")

    updated_activity_id: str | None = None
    scored_tasks = 0
    unmeasured_tasks = 0
    merged_activity: list[dict[str, Any]] | None = None

    if ab_summary_path is not None and not observations_only:
        at_utc = _resolve_iso_utc(explicit_at, raw_ab if isinstance(raw_ab, dict) else None,
                                  obs_source if not scores_only and obs_source.is_file() else ab_summary_path)
        open_run = build_open_activity_run(
            raw_ab,
            expected_run_id=validated_obs["run_id"],
            open_ordered=open_ordered,
            open_ids=open_ids,
            sealed_ids=sealed_ids,
            arm=arm,
            at_utc=at_utc,
            run_dir=ab_summary_path.parent,
        )
        if scores_only and "canary" in validated_obs["run_id"].lower():
            open_run["factoryLoop"] += " · Canary"
        existing_activity = _read_json(activity_target, "site/activity.json")
        merged_activity = merge_activity_run(existing_activity, open_run)
        updated_activity_id = open_run["id"]
        scored_tasks = sum(1 for item in open_run["abBenchmarks"] if item["state"] == "completed")
        unmeasured_tasks = sum(1 for item in open_run["abBenchmarks"] if item["state"] != "completed")

    collection = {"schema": TAKEAWAY_SCHEMA, "runs": {}}
    if not scores_only:
        if obs_target.exists():
            previous = _read_json(obs_target, "Stored benchmark takeaways")
            if not isinstance(previous, dict) or previous.get("schema") not in {SCHEMA_ID, TAKEAWAY_SCHEMA}:
                raise BenchmarkSyncError("Invalid stored benchmark takeaways schema")
            if previous.get("schema") == TAKEAWAY_SCHEMA:
                if set(previous) != {"schema", "runs"} or not isinstance(previous["runs"], dict):
                    raise BenchmarkSyncError("Invalid stored benchmark takeaways")
                collection["runs"].update(previous["runs"])
        try:
            if structured:
                takeaway_run = {key: raw_obs[key] for key in ("run_id", "recipe", "takeaways")}
            elif (4 <= len(validated_obs["observations"]) <= 5 and all(
                item["kind"] in {"Win", "Root Cause", "Fix Shipped", "Architecture"}
                and set(item) == {"kind", "title", "summary"} for item in validated_obs["observations"]
            )):
                takeaway_run = {
                    "run_id": validated_obs["run_id"], "recipe": validated_obs["recipe"],
                    "takeaways": [{"tag": item["kind"], "title": item["title"], "summary": item["summary"]}
                                  for item in validated_obs["observations"]],
                }
            else:
                takeaway_run = build_takeaways(
                    source if source.is_dir() else source.parent,
                    raw_ab or {**validated_obs, "tasks": []},
                    forbidden=FORBIDDEN_TEXT_RE, sealed_ids=sealed_ids,
                )
            collection["runs"][validated_obs["run_id"]] = takeaway_run
            for key, report in collection["runs"].items():
                if not isinstance(report, dict) or set(report) != {"run_id", "recipe", "takeaways"} or report["run_id"] != key:
                    raise BenchmarkSyncError("Invalid stored per-run takeaway fields")
                for field in ("run_id", "recipe"):
                    _clean_text(report[field], label=field, max_len=240, sealed_ids=sealed_ids)
                validate_takeaways(report["takeaways"], forbidden=FORBIDDEN_TEXT_RE, sealed_ids=sealed_ids)
        except ValueError as exc:
            raise BenchmarkSyncError(str(exc)) from exc

    if not dry_run:
        if not scores_only:
            _atomic_write_json(obs_target, collection)
        if merged_activity is not None:
            _atomic_write_json(activity_target, merged_activity)

    return {
        "status": "synced",
        "dry_run": dry_run,
        "run_id": validated_obs["run_id"],
        "recipe": validated_obs["recipe"],
        "observations_count": len(collection["runs"][validated_obs["run_id"]]["takeaways"]) if not scores_only else 0,
        "interviews_count": sum("blindInterview" in entry for entry in open_run["abBenchmarks"]) if merged_activity else 0,
        "enriched_from_blind_interviews": blind_signals is not None,
        "activity_run_id": updated_activity_id,
        "scored_open_tasks": scored_tasks,
        "unmeasured_open_tasks": unmeasured_tasks,
        "updated_files": [
            *([] if scores_only else ["site/benchmark_observations.json"]),
            *(["site/activity.json"] if merged_activity is not None else []),
        ],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate and sync cleared benchmark observations (+ paired A->A+B summary) into site/."
    )
    parser.add_argument(
        "source",
        nargs="?",
        type=Path,
        help="Completed open-ring run directory or benchmark_observations.json path",
    )
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parents[1],
        help="Fieldbook repository root containing site/rings.json",
    )
    parser.add_argument(
        "--ab-summary",
        type=Path,
        default=None,
        help="Optional explicit path to benchmarks_ab_summary.json",
    )
    parser.add_argument(
        "--blind-interviews",
        type=Path,
        default=None,
        help="Optional explicit path to blind_interviews_21.json",
    )
    parser.add_argument(
        "--observations-only",
        action="store_true",
        help="Sync only site/benchmark_observations.json without modifying site/activity.json",
    )
    parser.add_argument(
        "--scores-only",
        action="store_true",
        help="Sync measured pairs from benchmarks_ab_summary.json without requiring or changing observations",
    )
    parser.add_argument(
        "--arm",
        choices=("candidate", "control"),
        default="candidate",
        help="Evaluation arm label for abBenchmarks projection (default: candidate)",
    )
    parser.add_argument(
        "--at",
        default=None,
        help="Explicit UTC timestamp (YYYY-MM-DDTHH:MM:SSZ) for activity projection",
    )
    parser.add_argument(
        "--clear",
        action="store_true",
        help="Remove site/benchmark_observations.json",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate inputs and print receipt without writing files",
    )
    args = parser.parse_args(argv)

    try:
        receipt = sync_benchmark_to_fieldbook(
            args.source,
            root=args.root,
            ab_summary_path=args.ab_summary,
            blind_interviews_path=args.blind_interviews,
            observations_only=args.observations_only,
            scores_only=args.scores_only,
            arm=args.arm,
            explicit_at=args.at,
            clear=args.clear,
            dry_run=args.dry_run,
        )
    except BenchmarkSyncError as exc:
        sys.stderr.write(f"error: {exc}\n")
        return 1

    sys.stdout.write(json.dumps(receipt, indent=2) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
