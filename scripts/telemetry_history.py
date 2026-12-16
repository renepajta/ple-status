"""Read-only, cached projection of public-safe task timing and stage history."""

import base64
from datetime import datetime, timezone
import json
import math
import time


STAGES = ("s1", "s2", "s3", "s5", "grade")
_JSON_CACHE = {}
_HISTORY = {}


def number(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value >= 0 else None


def epoch(value):
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed.timestamp() if parsed.tzinfo else None
    except ValueError:
        return None


def utc(value):
    return datetime.fromtimestamp(value, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if value is not None else None


def cached_json(path):
    try:
        stat = path.stat()
    except FileNotFoundError:
        _JSON_CACHE.pop(path, None)
        return None, None
    signature = (stat.st_mtime_ns, stat.st_size)
    prior = _JSON_CACHE.get(path)
    if prior and prior[0] == signature:
        return prior[1], stat.st_mtime
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            raise ValueError("expected an object")
    except (OSError, ValueError) as exc:
        print(f"[telemetry] invalid {path.name}: {type(exc).__name__}", flush=True)
        data = None
    _JSON_CACHE[path] = (signature, data)
    return data, stat.st_mtime


def task_history(task_dir, step, telemetry, now=None):
    now = time.time() if now is None else now
    result, result_mtime = cached_json(task_dir / "worker_result.json")
    receipt, receipt_mtime = cached_json(task_dir / "ab_bundle" / "receipt.json")
    _, solve_mtime = cached_json(task_dir / "solve_complete.json")
    telemetry = telemetry or {}
    prior = _HISTORY.setdefault(task_dir, {
        "stages_activated": dict.fromkeys(STAGES, False),
        "stage_durations_sec": dict.fromkeys(STAGES),
        "stage_states": dict.fromkeys(STAGES, "unknown"),
    })
    activated, durations, states = (prior[key].copy() for key in
                                   ("stages_activated", "stage_durations_sec", "stage_states"))
    states = {key: "completed" if value == "running" else value for key, value in states.items()}
    started = epoch((result or {}).get("started_at"))
    elapsed = number(telemetry.get("elapsed_sec", step.get("elapsed_sec", (result or {}).get("elapsed_sec"))))
    finished = epoch((result or {}).get("finished_at")) or (result_mtime if result else None)
    if started is None and elapsed is not None and elapsed > 0:
        started = (finished or number(telemetry.get("updated_at_epoch")) or now) - elapsed
    findings = None
    records = (receipt or {}).get("stage_records", [])
    records = records if isinstance(records, list) else []
    for record in records:
        if not isinstance(record, dict):
            continue
        key = {"build": "s1", "check": "s2", "repair": "s3", "review": "s5"}.get(record.get("stage"))
        if not key:
            continue
        skipped = str(record.get("status", "")).upper().startswith("SKIPPED")
        activated[key] = not skipped
        states[key] = "skipped" if skipped else "completed"
        start, end = number(record.get("start_sec")), number(record.get("end_sec"))
        duration = number(record.get("duration_sec"))
        if start is not None and end is not None and end >= start:
            duration = end - start
        if duration is not None:
            durations[key] = round(duration, 3)
        if key == "s2":
            findings = number(record.get("finding_count"))
            if findings is None and isinstance(record.get("findings"), list):
                findings = len(record["findings"])
    if receipt and activated["s5"]:
        regression = next((r for r in records if isinstance(r, dict) and r.get("stage") == "regression"), {})
        before, after = receipt.get("snapshot_a_digests"), receipt.get("final_ab_digests")
        if regression.get("rolled_back_to_a") or receipt.get("repair_outcome") in {"rolled_back_to_A", "rollback_reuses_a"}:
            states["s5"] = "rolled_back"
        elif isinstance(before, dict) and isinstance(after, dict):
            states["s5"] = "modified" if before != after else "unchanged"
    grading = result is None and (receipt is not None or solve_mtime is not None)
    held = step.get("status") in {"failed", "interrupted"} or (result or {}).get("repair_outcome") in {"hold", "unmeasured_hold"}
    phase = "held" if held else (
        "completed" if result is not None or step.get("status") == "completed" else
        "grading" if grading else str(step.get("phase", "queued")))
    stage_key = {1: "s1", 2: "s2", 3: "s3", 5: "s5"}.get(telemetry.get("stage", step.get("stage")))
    if phase not in {"queued", "completed", "held", "grading"} and stage_key:
        activated[stage_key], states[stage_key] = True, "running"
        stage_wall = number(telemetry.get("stage_wall_sec", step.get("stage_wall_sec")))
        if stage_wall is not None:
            durations[stage_key] = max(durations[stage_key] or 0, stage_wall)
        if stage_key != "s1" and (task_dir / "ab_bundle" / "snapshot_A").is_dir():
            activated["s1"], states["s1"] = True, "completed"
    if grading or result is not None and (receipt_mtime is not None or solve_mtime is not None):
        activated["grade"] = True
        states["grade"] = "running" if grading else "completed"
        grade_start = min(t for t in (receipt_mtime, solve_mtime) if t is not None)
        durations["grade"] = round(max(0, (finished if finished is not None else now) - grade_start), 3)
    if phase == "queued":
        started = None
    cached = number(telemetry.get("cached_input_tokens", (result or {}).get("cached_input_tokens")))
    history = {
        "started_at_utc": utc(started),
        "finished_at_utc": utc(finished),
        "cached_input_tokens": cached,
        "stages_activated": activated,
        "stage_durations_sec": durations,
        "stage_states": states,
        "s2_findings_count": findings,
        "total_wall_sec": number((result or {}).get("elapsed_sec")) if result else elapsed,
        "phase": phase,
    }
    _HISTORY[task_dir] = history
    return history


def _base36(value):
    alphabet = "0123456789abcdefghijklmnopqrstuvwxyz"
    value, out = int(value), ""
    while value:
        value, digit = divmod(value, 36)
        out = alphabet[digit] + out
    return out or "0"


def compatibility_cycle(cycle, started_at, signals):
    started = epoch(started_at)
    if started is None:
        return cycle
    suffix = f"~2:{_base36(started)}:{_base36(signals) if signals is not None else '-'}"
    compact = cycle.replace(" · ", "·").replace("-Lane LPT", "").replace(" (", "(")
    if len(compact) + len(suffix) > 48:
        raise ValueError("sweep metadata exceeds relay-v1 cycle capacity")
    return compact + suffix


def compatibility_history(history, sweep_started_at):
    """Relay-v1's 31-byte discipline slot: version tag + 21 numeric bytes.

    Unknown/overflow values use all-ones sentinels, never invented zeroes.
    The legacy phase score envelope remains intact for older clients.
    """
    start = epoch(sweep_started_at)
    if start is None:
        return None
    data = bytearray()

    def put(value, width):
        limit = (1 << (width * 8)) - 1
        value = number(value)
        encoded = int(value) if value is not None and value < limit else limit
        data.extend(encoded.to_bytes(width, "big"))

    for key in ("started_at_utc", "finished_at_utc"):
        stamp = epoch(history.get(key))
        put(stamp - start if stamp is not None else None, 3)
    for key in ("s1", "s3", "s5", "grade"):
        put(history["stage_durations_sec"][key], 2)
    put(history["stage_durations_sec"]["s2"], 1)
    put(history["cached_input_tokens"], 4)
    flags = sum(1 << bit for bit, key in enumerate(STAGES) if history["stages_activated"][key])
    flags |= 32 if history["stage_states"]["s3"] == "skipped" else 0
    flags |= 64 if history["stage_states"]["s5"] == "modified" else 0
    flags |= 128 if history["stage_states"]["s5"] == "rolled_back" else 0
    put(flags, 1)
    put(history["s2_findings_count"], 1)
    return "t2:" + base64.urlsafe_b64encode(data).decode("ascii")
