import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.run_activity import read_activity


class ActivityTests(unittest.TestCase):
    def setUp(self):
        area = tempfile.TemporaryDirectory()
        self.addCleanup(area.cleanup)
        self.root = Path(area.name)

    def write(self, name, data):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(data if isinstance(data, str) else json.dumps(data), encoding="utf-8")
        return path

    def test_only_real_arena_emits_safe_active_metrics_without_copying_events(self):
        arena = "factory-fictional-arena/runs"
        for name, backend, mode in (("scripted", "scripted-smoke", "run"), ("dry", "hermes", "dry-run")):
            self.write(f"{arena}/{name}/arena_comparison.json", dict(backend=backend, mode=mode))
            self.write(f"{arena}/{name}/control/case_01/execution.json", "not read")
        self.write(f"{arena}/running/candidate/case_02/tool_events.jsonl", "\n".join(map(json.dumps, [
            {"type": "kb_bootstrap", "ready": True, "timestamp": 1796947200000},
            {"type": "tool_use", "name": "terminal", "id": "secret", "input": {"command": "python -m pe_toolkit secret"},
             "timestamp": "2026-12-11T00:00:02Z"},
            {"type": "tool_result", "id": "secret", "is_error": False, "output": "SECRET", "timestamp": "2026-12-11T00:00:05Z"},
        ])) + "\n{")
        self.write(f"{arena}/running/control/case_02/execution.json", {
            "status": "completed", "provider_dispatches": 4, "seconds": 12, "tool_calls": 3, "artifact": "SECRET",
        })
        run, = read_activity(self.root)
        control, candidate = run["trials"]
        self.assertEqual((control["state"], control["checks"], control["dispatches"]), ("completed", None, 4))
        self.assertEqual((candidate["state"], candidate["kb"], candidate["toolkit"], candidate["seconds"]),
                         ("running", "ready", "observed", 5))
        self.assertNotIn("secret", json.dumps(run).lower())

    def test_only_executed_open_matched_ledgers_admit_scores(self):
        root = "solver-factory/runs"
        rings = {"anchor": ["anchor-slug"], "openWave": ["open-slug"], "sealedHoldout": ["sealed-slug"]}
        self.write(f"{root}/release-holdout-hidden/ledger.json", "must never be opened")
        planned = {"mode": "wave-ab", "dry_run": False, "allowed": True, "status": "complete", "wave": "wave_1",
                   "trial_steps": [{"status": "completed", "trial": 1, "attempts": 2, "task": "open-slug",
                                    "arm": "control", "score": 0, "source": "SECRET"}]}
        self.write(f"{root}/wave-ab-open/ledger.json", planned)
        self.write(f"{root}/wave-ab-open/control/open-slug/trial_01-attempt-2/eval/results.json", {
            "complete": True, "tasks": [{"id": "open-slug", "score": 0, "measured": True, "seconds": 61,
                                         "payload": "SECRET"}],
        })
        self.write(f"{root}/wave-ab-dry/ledger.json", {**planned, "dry_run": True})
        self.write(f"{root}/wave-ab-wrong-ring/ledger.json", {**planned, "trial_steps": [
            {**planned["trial_steps"][0], "task": "sealed-slug"}]})
        run, = read_activity(self.root, rings)
        self.assertEqual((run["wave"], run["trials"][0]["score"]), (1, 0))
        self.assertEqual(run["trials"][0]["seconds"], 61)
        self.assertNotIn("SECRET", json.dumps(run))


if __name__ == "__main__":
    unittest.main()
