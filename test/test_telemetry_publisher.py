import contextlib
import io
import json
import os
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch


PUBLISHER = Path.home() / ".local" / "bin" / "ple-telemetry-publisher.py"
HISTORY = Path(__file__).resolve().parents[1] / "scripts" / "telemetry_history.py"


class StageHistoryTests(unittest.TestCase):
    def setUp(self):
        self.module = runpy.run_path(str(HISTORY))
        self.area = tempfile.TemporaryDirectory()
        self.addCleanup(self.area.cleanup)
        self.task = Path(self.area.name)
        (self.task / "ab_bundle").mkdir()
        self.start = self.module["epoch"]("2026-12-16T10:00:00Z")

    def write(self, name, data, seconds):
        path = self.task / name
        path.write_text(json.dumps(data))
        os.utime(path, (self.start + seconds, self.start + seconds))
        return path

    def history(self, step=None, telemetry=None, seconds=240):
        return self.module["task_history"](self.task, step or {"status": "running", "stage": 5, "phase": "review"}, telemetry, self.start + seconds)

    def receipt(self, repair="SKIPPED_CLEAN", rollback=False):
        return {
            "stage_records": [
                {"stage": "build", "start_sec": 1, "end_sec": 61},
                {"stage": "check", "finding_count": 1},
                {"stage": "repair", "status": repair, **({"start_sec": 62, "end_sec": 92} if repair != "SKIPPED_CLEAN" else {})},
                {"stage": "review", "start_sec": 100, "end_sec": 180},
                {"stage": "regression", "rolled_back_to_a": rollback},
            ],
            "snapshot_a_digests": {"file": "a"},
            "final_ab_digests": {"file": "b"},
        }

    def test_receipt_is_grading_until_worker_result_and_keeps_finished_history(self):
        self.write("ab_bundle/receipt.json", self.receipt(), 180)
        grading = self.history()
        self.assertEqual(grading["phase"], "grading")
        self.assertEqual(grading["stage_durations_sec"]["grade"], 60)
        self.assertEqual(grading["stage_states"]["s3"], "skipped")
        self.assertFalse(grading["stages_activated"]["s3"])
        self.write("worker_result.json", {
            "started_at": "2026-12-16T10:00:00Z", "finished_at": "2026-12-16T10:04:00Z",
            "cached_input_tokens": 123456,
        }, 242)
        done = self.history(seconds=500)
        self.assertEqual(done["phase"], "completed")
        self.assertEqual(done["stage_durations_sec"], {"s1": 60, "s2": None, "s3": None, "s5": 80, "grade": 60})
        self.assertEqual(done["stage_states"]["s5"], "modified")
        self.assertEqual(done["s2_findings_count"], 1)
        self.assertEqual(done["finished_at_utc"], "2026-12-16T10:04:00Z")
        self.assertEqual(done["cached_input_tokens"], 123456)
        self.assertEqual(len(self.module["compatibility_history"](done, "2026-12-16T10:00:00Z")), 31)
        cycle = self.module["compatibility_cycle"]("F22 (abc1234) · Open21-AB-v2 (10-Lane LPT)", "2026-12-16T10:00:00Z", 390)
        self.assertEqual(cycle, "F22(abc1234)·Open21-AB-v2(10)~2:tq4ug0:au")
        self.assertLessEqual(len(cycle), 48)

    def test_repair_rollback_and_missing_timestamp_use_result_mtime(self):
        self.write("ab_bundle/receipt.json", self.receipt("completed", True), 180)
        self.write("worker_result.json", {"elapsed_sec": 240}, 240)
        result = self.history()
        self.assertEqual(result["started_at_utc"], "2026-12-16T10:00:00Z")
        self.assertEqual(result["finished_at_utc"], "2026-12-16T10:04:00Z")
        self.assertTrue(result["stages_activated"]["s3"])
        self.assertEqual(result["stage_durations_sec"]["s3"], 30)
        self.assertEqual(result["stage_states"]["s5"], "rolled_back")

    def test_solve_marker_alone_is_grading_and_observed_stages_survive_transition(self):
        first = self.history({"stage": 1, "phase": "build"}, {"stage_wall_sec": 30})
        self.assertTrue(first["stages_activated"]["s1"])
        second = self.history(telemetry={"stage_wall_sec": 20})
        self.assertEqual(second["stage_durations_sec"]["s1"], 30)
        self.assertTrue(second["stages_activated"]["s5"])
        self.write("solve_complete.json", {"eval_ab_finished": True}, 200)
        self.assertEqual(self.history()["phase"], "grading")

    def test_completed_worker_hold_is_held_not_a_measured_finish(self):
        self.write("worker_result.json", {"repair_outcome": "unmeasured_hold"}, 240)
        held = self.history({"status": "completed", "stage": 5})
        self.assertEqual(held["phase"], "held")
        self.assertEqual(held["finished_at_utc"], "2026-12-16T10:04:00Z")

    def test_json_cache_reads_only_when_mtime_or_size_changes(self):
        path = self.write("worker_result.json", {"elapsed_sec": 240}, 240)
        read = Path.read_text
        with patch.object(Path, "read_text", autospec=True, side_effect=read) as mocked:
            self.module["cached_json"](path)
            self.module["cached_json"](path)
            self.assertEqual(mocked.call_count, 1)
            path.write_text('{"elapsed_sec":2400}')
            self.module["cached_json"](path)
            self.assertEqual(mocked.call_count, 2)

    def test_invalid_cached_json_reports_once_and_never_leaks_contents(self):
        path = self.task / "worker_result.json"
        path.write_text("{private malformed content")
        with contextlib.redirect_stdout(io.StringIO()) as output:
            self.module["cached_json"](path)
            self.module["cached_json"](path)
        self.assertEqual(output.getvalue().count("invalid worker_result.json"), 1)
        self.assertNotIn("private malformed", output.getvalue())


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
            "started_at": "2026-12-16T10:00:00Z",
            "slot_429_signals": 390,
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
        self.assertEqual(result["slot_429_signals"], 390)
        self.assertEqual(result["totals"]["slot_429_signals"], 390)
        self.assertEqual(result["started_at_utc"], "2026-12-16T10:00:00Z")
        self.assertGreater(result["sweep_elapsed_sec"], 0)

    def test_unknown_task_throttling_is_not_reported_as_zero(self):
        lane = self.snapshot()["lanes"][0]
        self.assertIsNone(lane["http_429s"])
