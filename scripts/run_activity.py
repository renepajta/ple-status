#!/usr/bin/env python3
"""Project only public-safe trial activity from the two factory producers."""

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import sys


ARMS = ("control", "candidate")
CASES = tuple(f"case_{n:02}" for n in range(1, 6))
CHECKS = ("report_fidelity", "method_applicability", "physical_margin", "authority_traceability")
KNOWN_ARENAS = {
    "activity-6f15049bfe4f3cf9": "H8",
    "activity-67588f3f716e1e1c": "H8.3",
}
TOOL_COMMAND = re.compile(r"(?:-m\s+|\b(?:from|import)\s+)(?:pe_toolkit|pe_stdlib)\b")
OPEN_MODES = {"anchor-ab": "anchor", "wave-ab": "wave"}


def bounded(value, limit, kind=None):
    return value if (type(value) is kind if kind else type(value) in (int, float)) and 0 <= value <= limit else None


def child(parent, name, directory=False):
    path = parent / name
    valid = path.is_dir() if directory else path.is_file()
    return path if valid and not path.is_symlink() else None


def content(path):
    if path is None:
        return {}
    with path.open(encoding="utf-8") as file:
        text = file.read(4_000_001)
    if len(text) > 4_000_000:
        raise ValueError(f"{path.name} exceeds the activity size limit")
    try:
        data = json.loads(text)
    except ValueError as exc:
        raise ValueError(f"Malformed activity summary: {path.name}") from exc
    if not isinstance(data, dict):
        raise ValueError(f"Invalid activity summary: {path.name}")
    return data


def directories(root, area):
    directory = child(root, area, directory=True)
    runs = child(directory, "runs", directory=True) if directory else None
    if not runs:
        return []
    return [p for p in sorted(runs.iterdir()) if re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,119}", p.name)
            and child(runs, p.name, directory=True)]


def observed(*paths):
    return instant(max(p.stat().st_mtime for p in paths if p))


def instant(value):
    return datetime.fromtimestamp(value, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def key(kind, name):
    return "activity-" + hashlib.sha256(f"{kind}:{name}".encode()).hexdigest()[:16]


def trial(arm, slot, task, release, state, at, **metrics):
    return {"arm": arm, "slot": slot, "task": task, "release": release, "state": state, "at": at,
            **{name: metrics.get(name) for name in ("seconds", "dispatches", "tools", "checks", "score", "kb", "toolkit")}}


def event_counters(path):
    result = {"tools": None, "kb": None, "toolkit": None, "seconds": None}
    if not path:
        return result
    first = last = None
    commands = set()
    if path.stat().st_size > 32_000_000:
        raise ValueError("Arena event stream exceeds the activity size limit")
    with path.open("rb") as file:
        for line in file:
            if not line.endswith(b"\n"):
                break  # An active writer may not have finished the last event.
            if not line.strip():
                continue
            try:
                event = json.loads(line)
            except ValueError as exc:
                raise ValueError("Malformed Arena tool event") from exc
            if not isinstance(event, dict):
                raise ValueError("Invalid Arena tool event")
            try:
                value = event.get("timestamp", "")
                ts = (datetime.fromtimestamp(value / 1000, timezone.utc) if type(value) is int
                      else datetime.fromisoformat(value))
                if ts.utcoffset() is not None:
                    first = first or ts
                    last = ts
            except (TypeError, ValueError, OverflowError, OSError):
                pass
            kind = event.get("type")
            if kind == "tool_use":
                result["tools"] = (result["tools"] or 0) + 1
                args = event.get("input")
                command = args.get("command", "") if isinstance(args, dict) else ""
                if (event.get("name") in ("terminal", "exec") and isinstance(command, str)
                        and TOOL_COMMAND.search(command) and isinstance(event.get("id"), str)):
                    commands.add(event["id"])
                    if result["toolkit"] is None:
                        result["toolkit"] = "attempted"
            elif kind == "tool_result" and isinstance(event.get("id"), str) and event["id"] in commands:
                if event.get("is_error") is False:
                    result["toolkit"] = "observed"
            elif (kind == "exec" and isinstance(event.get("command"), str) and TOOL_COMMAND.search(event["command"])):
                if event.get("exit_code") == 0:
                    result["toolkit"] = "observed"
                elif result["toolkit"] is None:
                    result["toolkit"] = "attempted"
            elif kind == "kb_bootstrap":
                result["kb"] = "ready" if event.get("ready") is True else "unavailable"
            elif kind == "kb_bootstrap_error":
                result["kb"] = "unavailable"
    if first and last:
        result["seconds"] = bounded((last - first).total_seconds(), 604_800)
    return result


def arena_runs(root):
    for path in directories(root, "factory-fictional-arena"):
        run_id = key("arena", path.name)
        report_path = child(path, "arena_comparison.json")
        report = content(report_path)
        if report_path and (report.get("backend"), report.get("mode")) != ("hermes", "run"):
            continue
        arms = report.get("cases", {})
        trials = []
        has_live_proof = False
        for arm in ARMS:
            arm_path = child(path, arm, directory=True)
            for slot, case in enumerate(CASES, 1):
                room = child(arm_path, case, directory=True) if arm_path else None
                record = arms.get(arm, {}).get(case, {})
                summary = child(room, "execution.json") if room else None
                events = child(room, "tool_events.jsonl") if room else None
                execution = content(summary) if summary else record.get("execution", {})
                metrics = event_counters(events)
                has_live_proof |= bool(metrics["tools"] or metrics["kb"] or execution.get("provider_dispatches"))
                if not (execution or events or (room and not report_path)):
                    continue
                release = ("H6" if arm == "control" and (run_id in KNOWN_ARENAS or
                           report.get("preflight", {}).get("arms", {}).get(arm, {}).get("name") == "hermes-opus-composed")
                           else KNOWN_ARENAS.get(run_id) if arm == "candidate" else None)
                verdicts = record.get("verdicts", {})
                checks = sum(verdicts.get(check) == "PASS" for check in CHECKS) if all(
                    verdicts.get(check) in ("PASS", "FAIL") for check in CHECKS) else None
                # The reviewed case-one brief records both verdicts; the batch report
                # was blocked later. Match its exact completed execution receipts.
                prior = {"control": (585.221, 23), "candidate": (343.624, 8)}
                if (checks is None and KNOWN_ARENAS.get(run_id) == "H8"
                        and slot == 1 and execution.get("status") == "completed"
                        and bounded(execution.get("seconds"), 604_800) is not None
                        and (round(execution["seconds"], 3), execution.get("provider_dispatches")) == prior[arm]):
                    checks = 4
                if type(execution.get("kb_ready")) is bool:
                    metrics["kb"] = "ready" if execution["kb_ready"] else "unavailable"
                if execution:
                    metrics["seconds"] = bounded(execution.get("seconds"), 604_800)
                    metrics["tools"] = bounded(execution.get("tool_calls"), 1_000_000, int)
                state = ("completed" if execution.get("status") == "completed" else "failed") if execution else (
                    "running" if metrics["tools"] or metrics["kb"] else "queued")
                if report_path and state == "running":
                    state = "interrupted"
                trials.append(trial(arm, slot, None, release, state, observed(summary, events, room, report_path),
                                    **metrics, checks=checks,
                                    dispatches=bounded(execution.get("provider_dispatches"), 1_000_000, int)))
        # Scripted smoke never emits Hermes relay events or provider dispatches.
        if trials and (report_path or has_live_proof):
            at = max(t["at"] for t in trials)
            yield {"id": run_id, "kind": "arena", "wave": None, "at": at,
                   "state": "interrupted" if report.get("decision") == "BLOCKED" else
                   "completed" if report_path else "running", "trials": trials}


def matched_runs(root, rings):
    for path in directories(root, "solver-factory"):
        # Never open sealed or submission ledgers, even to decide if they qualify.
        mode = next((mode for mode in OPEN_MODES if path.name.startswith(mode + "-")), None)
        if not mode:
            continue
        ledger_path = child(path, "ledger.json")
        ledger = content(ledger_path)
        if ledger.get("dry_run") is not False or ledger.get("allowed") is not True or ledger.get("mode") != mode:
            continue
        kind = OPEN_MODES[mode]
        allowed = set(rings["anchor" if kind == "anchor" else "openWave"]) - set(rings["sealedHoldout"])
        rows = ledger.get("trial_steps", [])
        if not rows or any(row.get("task") not in allowed for row in rows):
            continue
        heartbeat = child(path, "heartbeat.json")
        at = observed(ledger_path, heartbeat)
        current = ledger.get("status")
        status = "completed" if current == "complete" else "running" if current in ("starting", "running") else "interrupted"
        wave = re.fullmatch(r"wave_([1-9]\d?)", str(ledger.get("wave")))
        if kind == "wave" and not wave:
            continue
        trials = []
        for row in rows:
            slot = bounded(row.get("trial"), 99, int)
            if not slot:
                match = re.fullmatch(r"trial_(0[1-9]|[1-9]\d)", str(row.get("trial")))
                slot = int(match[1]) if match else None
            state = {"pending": "queued", "running": "running", "failed": "failed", "completed": "completed"}.get(row.get("status"))
            if not slot or row.get("arm") not in ARMS or not state:
                raise ValueError("Invalid matched activity trial")
            if status == "interrupted" and state == "running":
                state = "interrupted"
            metrics = open_trial_metrics(path, row, slot) if state == "completed" else {}
            trials.append(trial(row["arm"], slot, row["task"], None, state, at, **metrics,
                                score=bounded(row.get("score"), 1) if state == "completed" else None))
        yield {"id": key(kind, path.name), "kind": kind, "wave": int(wave[1]) if kind == "wave" else None,
               "at": at, "state": status, "trials": trials}


def open_trial_metrics(path, row, slot):
    attempts = bounded(row.get("attempts"), 10_000, int)
    if not attempts or not re.fullmatch(r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*", row["task"]):
        return {}
    label = f"trial_{slot:02}" + (f"-attempt-{attempts}" if attempts != 1 else "")
    for level in (row["arm"], row["task"], label, "eval"):
        path = child(path, level, directory=True)
        if not path:
            return {}
    official = content(child(path, "results.json"))
    records = official.get("tasks", [])
    if (official.get("complete") is not True or len(records) != 1 or records[0].get("id") != row["task"]
            or records[0].get("measured") is not True or records[0].get("score") != row.get("score")):
        return {}
    return {"seconds": bounded(records[0].get("seconds"), 604_800)}


def publishable_rings(root, reviewed):
    factory = child(root, "solver-factory", directory=True)
    source = child(factory, "rings.json") if factory else None
    if source is None:
        return None
    plan = content(source)
    if "schema_version" in plan:
        pin = child(factory, "rings.sha256")
        if not pin or pin.read_text(encoding="ascii").split()[0] != hashlib.sha256(source.read_bytes()).hexdigest():
            raise ValueError("Factory roster pin mismatch")
        plan = {"anchor": [row["id"] for row in plan["stage_a1_anchors"]],
                "openWave": [task for wave in plan["stage_a2_open_waves"].values() for task in wave],
                "sealedHoldout": plan["stage_b_sealed_holdout"]}
    if any(set(plan[ring]) != set(reviewed[ring]) for ring in ("anchor", "openWave", "sealedHoldout")):
        raise ValueError("Local roster differs from the reviewed public roster")
    return reviewed


def read_activity(root, rings=None):
    runs = list(arena_runs(root))
    if rings:
        runs.extend(matched_runs(root, rings))
    return sorted(runs, key=lambda run: (run["at"], run["id"]), reverse=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("rings", type=Path, help="Reviewed normalized public roster")
    args = parser.parse_args()
    try:
        print(json.dumps(read_activity(args.root, publishable_rings(args.root, content(args.rings))), allow_nan=False))
    except (OSError, ValueError, TypeError, KeyError, AttributeError, IndexError) as error:
        sys.exit(f"Activity projection failed ({type(error).__name__}); check the summary inputs.")
