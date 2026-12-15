import contextlib
import io
import json
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch


PUBLISHER = Path.home() / ".local" / "bin" / "ple-telemetry-publisher.py"


@unittest.skipUnless(PUBLISHER.is_file(), "Host telemetry publisher is not installed")
class TelemetryPublisherTests(unittest.TestCase):
    def setUp(self):
        module = runpy.run_path(str(PUBLISHER))
        self.collect = module["collect_snapshot"]
        self.globals = self.collect.__globals__
        self.area = tempfile.TemporaryDirectory()
        self.addCleanup(self.area.cleanup)
        self.root = Path(self.area.name)
        self.run = self.root / "freehand-5stage" / "runs" / "open21-f21"
        self.run.mkdir(parents=True)
        self.task = "roof-deck-design"
        self.ledger = {
            "status": "running",
            "trial_steps": [{"task": self.task, "status": "running", "calls": 99}],
        }

    def snapshot(self):
        (self.run / "ledger.json").write_text(json.dumps(self.ledger))
        with patch.dict(self.globals, {
            "ROOT": self.root, "runner_alive": lambda: True,
            "host_metrics": lambda: (48, 189, 10, 4),
        }), patch("subprocess.check_output", return_value=""), contextlib.redirect_stdout(io.StringIO()):
            return self.collect()

    def test_paused_interrupted_idle_reset_even_with_live_processes(self):
        for state in ("paused", "interrupted", "idle"):
            self.ledger["status"] = state
            result = self.snapshot()
            self.assertEqual(result["status"], "idle")
            self.assertEqual(result["lanes"], [])
            self.assertEqual(result["totals"]["completed_calls"], 0)

    def test_turns_are_real_agent_calls_not_retry_counts(self):
        task = self.run / "tasks" / self.task
        task.mkdir(parents=True)
        (task / "telemetry.json").write_text(json.dumps({
            "calls": 7, "http_429s": 99, "queue_sec": 65,
        }))
        result = self.snapshot()
        lane = result["lanes"][0]
        self.assertEqual(lane["turns"], 7)
        self.assertEqual(lane["completed_calls"], 7)
        self.assertEqual(lane["http_429s"], 99)
        self.assertEqual(lane["queue_sec"], 65)
