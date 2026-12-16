from __future__ import annotations

import contextlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

from sync_benchmark_to_fieldbook import (  # noqa: E402
    BenchmarkSyncError,
    main as sync_cli_main,
    merge_activity_run,
    sync_benchmark_to_fieldbook,
)


class SyncBenchmarkTests(unittest.TestCase):
    def test_backfill_replaces_only_the_matching_run_without_reordering_history(self) -> None:
        prior = [{"id": "new", "at": "z"}, {"id": "old", "at": "a"}]
        updated = {**prior[0], "wallSeconds": 60}
        self.assertEqual(merge_activity_run(prior, updated), [updated, prior[1]])

    def setUp(self) -> None:
        scratch_parent = REPO_ROOT / ".impeccable" / "sync-scratch"
        scratch_parent.mkdir(parents=True, exist_ok=True)
        area = tempfile.TemporaryDirectory(dir=scratch_parent)
        self.addCleanup(area.cleanup)
        self.work = Path(area.name)

        self.fieldbook = self.work / "fieldbook"
        shutil.copytree(REPO_ROOT / "site", self.fieldbook / "site")
        (self.fieldbook / "site" / "benchmark_observations.json").unlink(missing_ok=True)
        rings = json.loads((self.fieldbook / "site" / "rings.json").read_text(encoding="utf-8"))
        self.open_tasks: list[str] = [*rings["anchor"], *rings["openWave"]]
        self.sealed_tasks: list[str] = list(rings["sealedHoldout"])

    def _sample_run_dir(self, name: str = "open21-f10-sample") -> Path:
        run_dir = self.work / name
        run_dir.mkdir(parents=True, exist_ok=True)

        obs = {
            "schema": "PLE_BENCHMARK_OBSERVATIONS_V1",
            "run_id": name,
            "recipe": "F1.0 (6-stage A -> A+B)",
            "observations": [
                {
                    "kind": "Outer-Loop Repair",
                    "title": "A -> A+B delta (+4.20 pp across 20 comparable open tasks)",
                    "summary": "Standalone moved 48.0% -> 52.5%; Live MCP moved 41.0% -> 44.8%.",
                    "taskLists": [
                        {
                            "label": "Improved under Stage 2-5 repair",
                            "ids": [self.open_tasks[0], self.open_tasks[1]],
                        }
                    ],
                },
                {
                    "kind": "Binary Gate Cliffs",
                    "title": "1 measured task remained at 0.00%",
                    "summary": "Measured zero is distinct from unmeasured holds.",
                    "taskLists": [
                        {
                            "label": "0.00% after repair",
                            "ids": [self.open_tasks[2]],
                        }
                    ],
                },
            ],
            "interviews": [
                {
                    "kind": "Coverage",
                    "title": "20 / 21 score-blind solver interviews captured",
                    "summary": "Collected before score reveal.",
                },
                {
                    "kind": "Interview takeaway",
                    "title": "Workbook & formula-cache verification",
                    "summary": "2 interviewed tasks flagged workbook cache or unit schedule friction.",
                    "taskLists": [
                        {
                            "label": "Workbook & formula-cache verification",
                            "ids": [self.open_tasks[0], self.open_tasks[1]],
                        }
                    ],
                },
            ],
        }
        (run_dir / "benchmark_observations.json").write_text(json.dumps(obs, indent=2), encoding="utf-8")

        blind_interviews = {
            "interviews": {
                self.open_tasks[0]: {
                    "confidence": 0.75,
                    "suspected_weak_points": ["Cached formula cells not evaluated", "Unit header mismatch"],
                    "missing_inputs": ["Explicit rounding rule for schedule totals"],
                },
                self.open_tasks[1]: {
                    "confidence": "Moderate",
                    "suspected_weak_points": ["Cached formula cells not evaluated"],
                    "missing_inputs": ["Governing load combination table clarification"],
                },
            }
        }
        (run_dir / "blind_interviews_21.json").write_text(
            json.dumps(blind_interviews, indent=2),
            encoding="utf-8",
        )

        digest_a = "a" * 64
        digest_b = "b" * 64
        tasks_rows = []
        for idx, task_id in enumerate(self.open_tasks):
            if idx == 0:
                tasks_rows.append(
                    {
                        "task": task_id,
                        "ab_measured": True,
                        "score_a": 0.50,
                        "score_ab": 0.75,
                        "delta": 0.25,
                        "snapshot_a_digest": digest_a,
                        "final_ab_digest": digest_b,
                        "repair_outcome": "repaired_verified",
                        "compactions": 0,
                        "tool_audit": {"mcp": "not_used", "toolkit": "observed"},
                    }
                )
            elif idx == 1:
                tasks_rows.append(
                    {
                        "task": task_id,
                        "ab_measured": True,
                        "score_a": 0.80,
                        "score_ab": 0.80,
                        "delta": 0.0,
                        "snapshot_a_digest": digest_a,
                        "final_ab_digest": digest_a,
                        "repair_outcome": "rolled_back_to_A",
                        "compactions": 0,
                    }
                )
            elif idx == 2:
                tasks_rows.append(
                    {
                        "task": task_id,
                        "ab_measured": True,
                        "score_a": 0.0,
                        "score_ab": 0.0,
                        "delta": 0.0,
                        "snapshot_a_digest": digest_a,
                        "final_ab_digest": digest_b,
                        "compactions": 0,
                    }
                )
            elif idx == 3:
                tasks_rows.append(
                    {
                        "task": task_id,
                        "ab_measured": False,
                        "score_a": None,
                        "score_ab": None,
                        "delta": None,
                        "compactions": 0,
                    }
                )
            else:
                tasks_rows.append(
                    {
                        "task": task_id,
                        "ab_measured": True,
                        "score_a": 0.60,
                        "score_ab": 0.60,
                        "delta": 0.0,
                        "reused_a": True,
                        "snapshot_a_digest": digest_a,
                        "final_ab_digest": digest_a,
                        "compactions": 0,
                    }
                )

        ab_summary = {
            "run_id": name,
            "recipe": "F1.0 (6-stage A -> A+B)",
            "completed_at_utc": "2026-12-20T08:00:00Z",
            "elapsed_sec": 1840.5,
            "tasks": tasks_rows,
        }
        (run_dir / "benchmarks_ab_summary.json").write_text(
            json.dumps(ab_summary, indent=2),
            encoding="utf-8",
        )
        return run_dir

    def test_completed_f22_sync_extracts_runtime_and_cache_without_source_writes(self) -> None:
        run_dir = self._sample_run_dir("open21-f22-bench2")
        summary_path = run_dir / "benchmarks_ab_summary.json"
        summary = json.loads(summary_path.read_text())
        summary.update(started_at="2026-12-20T07:00:00Z", finished_at="2026-12-20T08:00:00Z", elapsed_sec=999)
        for idx, row in enumerate(summary["tasks"]):
            row["elapsed_sec"] = 100 + idx
        summary_path.write_text(json.dumps(summary))
        for idx in range(3):
            bundle = run_dir / "tasks" / self.open_tasks[idx] / "ab_bundle"
            (bundle / "traces").mkdir(parents=True)
            if idx < 2:
                (bundle / "receipt.json").write_text(json.dumps({"timing": {
                    "input_tokens": 1200, "output_tokens": 30, "cache_read_input_tokens": 450,
                }}))
            if idx != 1:
                for stage in (0, 1):
                    (bundle / "traces" / f"stage{stage}_trace.json").write_text(json.dumps({"events": [
                        {"type": "assistant", "usage": {
                            "input_tokens": 100, "cache_read_input_tokens": 150,
                            "cache_creation_input_tokens": 25, "output_tokens": 10,
                        }},
                        {"type": "tool_result", "result": {"cache_read_input_tokens": 999999}},
                    ]}))
        before = {path: path.read_bytes() for path in run_dir.rglob("*") if path.is_file()}
        sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook, scores_only=True)
        run = next(r for r in json.loads((self.fieldbook / "site" / "activity.json").read_text()) if r.get("benchmarkRunId") == "open21-f22-bench2")
        self.assertEqual(run["wallSeconds"], 3600)
        self.assertEqual(run["workerWallSeconds"], sum(range(100, 121)))
        first, second, third, fourth = run["abBenchmarks"][:4]
        self.assertEqual(first["wallSeconds"], 100)
        self.assertEqual((first["inputTokens"], first["outputTokens"], first["cachedInputTokens"]), (1200, 30, 300))
        self.assertEqual(second["cachedInputTokens"], 450)
        self.assertEqual((third["inputTokens"], third["outputTokens"], third["cachedInputTokens"]), (550, 20, 300))
        self.assertNotIn("cachedInputTokens", fourth)
        self.assertEqual(before, {path: path.read_bytes() for path in run_dir.rglob("*") if path.is_file()})
        activity_before = (self.fieldbook / "site" / "activity.json").read_bytes()
        summary["tasks"][0]["cache_read_input_tokens"] = 1201
        summary["tasks"][0]["input_tokens"] = 1200
        summary_path.write_text(json.dumps(summary))
        with self.assertRaisesRegex(BenchmarkSyncError, "exceed"):
            sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook, scores_only=True)
        self.assertEqual(activity_before, (self.fieldbook / "site" / "activity.json").read_bytes())

    def test_missing_worker_timing_stays_unknown_and_reversed_sweep_is_rejected(self) -> None:
        run_dir = self._sample_run_dir()
        summary_path = run_dir / "benchmarks_ab_summary.json"
        summary = json.loads(summary_path.read_text())
        summary["tasks"][0]["elapsed_sec"] = 100
        summary_path.write_text(json.dumps(summary))
        sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)
        run = json.loads((self.fieldbook / "site" / "activity.json").read_text())[-1]
        self.assertEqual(run["wallSeconds"], 1840.5)
        self.assertIsNone(run["workerWallSeconds"])
        summary.update(started_at="2026-12-20T09:00:00Z", finished_at="2026-12-20T08:00:00Z")
        summary_path.write_text(json.dumps(summary))
        with self.assertRaisesRegex(BenchmarkSyncError, "wall-clock"):
            sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)

    def test_scores_only_preserves_observations_and_dry_run_is_read_only(self) -> None:
        run_dir = self._sample_run_dir("open21-f21-example")
        (run_dir / "benchmark_observations.json").unlink()
        obs_target = self.fieldbook / "site" / "benchmark_observations.json"
        obs_target.write_text('{"existing":"preserved"}', encoding="utf-8")
        activity_target = self.fieldbook / "site" / "activity.json"
        before = activity_target.read_bytes()
        receipt = sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook, scores_only=True, dry_run=True)
        self.assertEqual(activity_target.read_bytes(), before)
        self.assertEqual(receipt["scored_open_tasks"], 20)
        self.assertEqual(receipt["updated_files"], ["site/activity.json"])
        sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook, scores_only=True)
        self.assertEqual(obs_target.read_text(encoding="utf-8"), '{"existing":"preserved"}')
        runs = json.loads(activity_target.read_text(encoding="utf-8"))
        self.assertEqual(runs[-1]["benchmarkRunId"], "open21-f21-example")
        self.assertEqual(runs[-1]["abBenchmarks"][0]["toolAudit"], {"mcp": "not_used", "toolkit": "observed"})
        for kwargs in ({"observations_only": True}, {"clear": True}):
            with self.assertRaises(BenchmarkSyncError):
                sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook, scores_only=True, **kwargs)

    def test_partial_canary_and_unfinished_sweeps_are_rejected_without_writes(self) -> None:
        run_dir = self._sample_run_dir("open21-f21-full")
        summary_path = run_dir / "benchmarks_ab_summary.json"
        original = json.loads(summary_path.read_text())
        before = (self.fieldbook / "site" / "activity.json").read_bytes()
        for changes in ({"tasks": original["tasks"][:2]}, {"status": "paused"},
                        {"tasks": [{**original["tasks"][0], "status": "running"}, *original["tasks"][1:]]}):
            summary_path.write_text(json.dumps({**original, **changes}))
            with self.assertRaises(BenchmarkSyncError):
                sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)
            self.assertEqual((self.fieldbook / "site" / "activity.json").read_bytes(), before)
        canary = self._sample_run_dir("canary2-f21")
        with self.assertRaises(BenchmarkSyncError):
            sync_benchmark_to_fieldbook(canary, root=self.fieldbook)

    def test_f21_wrapper_cli_dry_run_full21_is_read_only(self) -> None:
        run_dir = self._sample_run_dir("open21-f21-benchmark1")
        before = (self.fieldbook / "site" / "activity.json").read_bytes()
        wrapper = REPO_ROOT / "sync_benchmark_to_fieldbook.py"
        if not wrapper.is_file():
            wrapper = REPO_ROOT / "scripts" / "sync_benchmark_to_fieldbook.py"
        result = subprocess.run(
            [sys.executable, str(wrapper),
             str(run_dir), "--root", str(self.fieldbook), "--dry-run"],
            check=True, text=True, capture_output=True,
        )
        receipt = json.loads(result.stdout)
        self.assertEqual(receipt["scored_open_tasks"] + receipt["unmeasured_open_tasks"], 21)
        self.assertTrue(receipt["dry_run"])
        self.assertEqual((self.fieldbook / "site" / "activity.json").read_bytes(), before)

    def test_single_command_sync_enriches_interviews_and_projects_four_cell_states(self) -> None:
        run_dir = self._sample_run_dir()
        prior_activity = json.loads((self.fieldbook / "site" / "activity.json").read_text(encoding="utf-8"))
        prior_ids = {item["id"] for item in prior_activity}

        with contextlib.redirect_stdout(io.StringIO()):
            rc = sync_cli_main([str(run_dir), "--root", str(self.fieldbook)])
        self.assertEqual(rc, 0)

        synced_obs = json.loads(
            (self.fieldbook / "site" / "benchmark_observations.json").read_text(encoding="utf-8")
        )
        self.assertEqual(synced_obs["schema"], "PLE_BENCHMARK_TAKEAWAYS_V2")
        takeaways = synced_obs["runs"][run_dir.name]["takeaways"]
        self.assertEqual(len(takeaways), 4)
        self.assertNotIn("taskLists", json.dumps(synced_obs))
        for item in takeaways:
            self.assertLessEqual(len(item["title"]), 90)
            self.assertLessEqual(len(item["summary"]), 240)

        synced_activity = json.loads((self.fieldbook / "site" / "activity.json").read_text(encoding="utf-8"))
        self.assertTrue(prior_ids.issubset({item["id"] for item in synced_activity}))
        self.assertEqual(len(synced_activity), len(prior_activity) + 1)

        # Re-running the exact sync is idempotent and preserves run count.
        receipt2 = sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)
        self.assertEqual(receipt2["scored_open_tasks"], 20)
        self.assertEqual(receipt2["unmeasured_open_tasks"], 1)
        synced_activity_again = json.loads(
            (self.fieldbook / "site" / "activity.json").read_text(encoding="utf-8")
        )
        self.assertEqual(synced_activity, synced_activity_again)

        # Verify Node schema, 4-state cell classifier, and F1.0 Score Trends accept the synced Fieldbook.
        node_check = subprocess.run(
            [
                "node",
                "--input-type=module",
                "-e",
                (
                    "import {pathToFileURL} from 'node:url';"
                    "import {readFieldbook} from './scripts/fieldbook-data.mjs';"
                    "import {computeOpen21Benchmarks, computeScoreTrends} from './site/projection.mjs';"
                    "const book = readFieldbook(pathToFileURL(process.argv[1] + '/'));"
                    "const bench = computeOpen21Benchmarks(book);"
                    "const trends = computeScoreTrends(book);"
                    "console.log(JSON.stringify({"
                    "  scored: bench.summary.scoredCount,"
                    "  comparable: bench.summary.comparableCount,"
                    "  cellStates: bench.summary.cellStates,"
                    "  f10State: trends.open21Sweeps[0].state,"
                    "  f10Denom: trends.open21Sweeps[0].denominatorLabel"
                    "}));"
                ),
                str(self.fieldbook),
            ],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=True,
        )
        parsed = json.loads(node_check.stdout)
        self.assertEqual(parsed["scored"], 20)
        self.assertEqual(parsed["comparable"], 20)
        self.assertEqual(parsed["cellStates"]["measuredZero"], 1)
        self.assertEqual(parsed["cellStates"]["reusedA"], 18)
        self.assertEqual(parsed["cellStates"]["unmeasuredHold"], 1)
        self.assertEqual(parsed["cellStates"]["sealedHoldout"], 8)
        self.assertEqual(parsed["f10State"], "completed")
        self.assertEqual(parsed["f10Denom"], "20 / 21 scored · 20 / 21 comparable")

        # --clear removes site/benchmark_observations.json cleanly.
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(sync_cli_main(["--clear", "--root", str(self.fieldbook)]), 0)
        self.assertFalse((self.fieldbook / "site" / "benchmark_observations.json").exists())

    def test_receipt_and_worker_interviews_are_concise_blind_and_read_only(self) -> None:
        run_dir = self._sample_run_dir()
        private_path = "/" + "filesystem/private/draft.xlsx"
        receipt = {"disposition": "hold", "failure_reason": "review: RuntimeError: Model HTTP 500",
                   "blind_interview": {
                       "confidence": 0.12,
                       "hardest_engineering_judgment": f"Choose the governing source in {private_path}. Another sentence.",
                       "authority_or_source_conflicts": ["Revision B supersedes the older note.", "Authority remains unclear.", "Third conflict."],
                       "suspected_weak_points": ["Check the workbook totals. " + "Long detail " * 40, "Confirm units."],
                   }}
        bundle = run_dir / "tasks" / self.open_tasks[0] / "ab_bundle"
        bundle.mkdir(parents=True)
        (bundle / "receipt.json").write_text(json.dumps(receipt))
        worker_dir = run_dir / "tasks" / self.open_tasks[1]
        worker_dir.mkdir(parents=True)
        (worker_dir / "worker_result.json").write_text(json.dumps({"blind_interview": {
            "confidence": 0.75, "hardest_engineering_judgment": "Choose a conservative load."
        }}))
        before = {path: path.read_bytes() for path in run_dir.rglob("*") if path.is_file()}
        sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)
        run = json.loads((self.fieldbook / "site" / "activity.json").read_text())[-1]
        first, second, missing = [entry["blindInterview"] for entry in run["abBenchmarks"][:3]]
        self.assertEqual(first["confidence"], 0.12)
        self.assertEqual(first["failureReason"], "Model HTTP 500")
        self.assertNotIn(private_path, json.dumps(first))
        self.assertNotIn("Another sentence", first["hardestJudgment"])
        self.assertEqual(len(first["conflicts"]), 2)
        self.assertEqual(first["weakPoints"][0], "Check the workbook totals.")
        self.assertEqual(second["confidence"], 0.75)
        self.assertIsNone(missing["confidence"])
        self.assertEqual(before, {path: path.read_bytes() for path in run_dir.rglob("*") if path.is_file()})

        activity_before = (self.fieldbook / "site" / "activity.json").read_bytes()
        valid_blind = receipt["blind_interview"]
        for poison in ({"score_ab": 0.9}, {"hardest_engineering_judgment": "Actual score: 90%."},
                       {"confidence": 1.1}, {"confidence": True},
                       {"suspected_weak_points": ["Safe."] * 2 + [self.sealed_tasks[0]]},
                       {"authority_or_source_conflicts": ["", ".".join(["192", "0", "2", "1"])]},
                       {"hardest_engineering_judgment": self.sealed_tasks[0].replace("-", " ").title()}):
            receipt["blind_interview"] = {**valid_blind, **poison}
            (bundle / "receipt.json").write_text(json.dumps(receipt))
            with self.assertRaises(BenchmarkSyncError):
                sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)
            self.assertEqual(activity_before, (self.fieldbook / "site" / "activity.json").read_bytes())

    def test_future_runs_extract_editorial_bullets_or_stats_and_preserve_prior_takeaways(self) -> None:
        first = self._sample_run_dir("open21-f22-example")
        legacy_path = first / "benchmark_observations.json"
        legacy = json.loads(legacy_path.read_text())
        legacy["observations"][0]["summary"] = (
            "| Cluster | --- | {'noop_reuses_a': 12} " + "/" + "tmp/private/trace " + "old dump " * 2000
        )
        legacy_path.write_text(json.dumps(legacy))
        sync_benchmark_to_fieldbook(first, root=self.fieldbook)
        second = self._sample_run_dir("open21-f23-example")
        (second / "benchmark_observations.json").unlink()
        (second / "META_HARNESS_REPORT.md").write_text(
            "| Cluster | Unsafe table |\n| --- | --- |\n"
            "- [Root Cause] Retry boundary: Preserve transcript state on transient errors.\n"
            "- [Architecture] Cache placement: Reuse the stable prompt prefix.\n"
        )
        sync_benchmark_to_fieldbook(second, root=self.fieldbook)
        target = self.fieldbook / "site" / "benchmark_observations.json"
        collection = json.loads(target.read_text())
        self.assertEqual(set(collection["runs"]), {first.name, second.name})
        items = collection["runs"][second.name]["takeaways"]
        self.assertEqual(len(items), 4)
        self.assertEqual(items[0]["title"], "Retry boundary")
        self.assertFalse(any("|" in item["summary"] or "{" in item["summary"] for item in items))
        before = target.read_bytes()
        sync_benchmark_to_fieldbook(second, root=self.fieldbook)
        self.assertEqual(target.read_bytes(), before)

    def test_fail_closed_blocks_holdout_post_score_keys_and_private_values(self) -> None:
        run_dir = self._sample_run_dir("open21-neg")

        # Sealed identities in published metadata are rejected.
        bad_obs = json.loads((run_dir / "benchmark_observations.json").read_text(encoding="utf-8"))
        bad_obs["recipe"] = f"Referenced {self.sealed_tasks[0]} by mistake."
        (run_dir / "benchmark_observations.json").write_text(json.dumps(bad_obs), encoding="utf-8")
        with self.assertRaises(BenchmarkSyncError):
            sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)

        # Restore clean observations; inject post-score key into blind_interviews_21.json
        run_dir2 = self._sample_run_dir("open21-neg2")
        bad_interviews = json.loads((run_dir2 / "blind_interviews_21.json").read_text(encoding="utf-8"))
        bad_interviews["interviews"][self.open_tasks[0]]["score"] = 0.75
        (run_dir2 / "blind_interviews_21.json").write_text(json.dumps(bad_interviews), encoding="utf-8")
        with self.assertRaises(BenchmarkSyncError):
            sync_benchmark_to_fieldbook(run_dir2, root=self.fieldbook)

        # Private metadata must never enter the per-run report.
        run_dir3 = self._sample_run_dir("open21-neg3")
        leaked_ip = ".".join(["192", "168", "1", "42"])
        obs3 = json.loads((run_dir3 / "benchmark_observations.json").read_text(encoding="utf-8"))
        obs3["recipe"] = f"Fetched from {leaked_ip}"
        (run_dir3 / "benchmark_observations.json").write_text(json.dumps(obs3), encoding="utf-8")
        with self.assertRaises(BenchmarkSyncError):
            sync_benchmark_to_fieldbook(run_dir3, root=self.fieldbook)

    def test_f20_completion_hook_dry_run_and_candidate_provenance(self) -> None:
        run_dir = self._sample_run_dir("open21-f20-bench1-20261215-180911")
        path = run_dir / "benchmarks_ab_summary.json"
        summary = json.loads(path.read_text())
        summary["candidate"] = {
            "name": "freehand-opus-candidate-f20", "commit": "1968399",
            "serve_image_tag": "plebench-serve:481fd8f9dde4213c",
            "packs": ["Modalities v2", "Physics/3D Pack"],
        }
        summary["factory_loop"] = "Open21-AB-v2 · Dual-Snapshot A→A+B · ReplayAgent · 14-Lane LPT"
        summary["tasks"][0].update(cumulative_input_tokens=1000, cumulative_output_tokens=500, completed_calls=2)
        path.write_text(json.dumps(summary))
        target = self.fieldbook / "site" / "activity.json"
        before = target.read_bytes()
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(sync_cli_main([str(run_dir), "--root", str(self.fieldbook), "--dry-run"]), 0)
        self.assertEqual(target.read_bytes(), before)
        self.assertFalse((self.fieldbook / "site" / "benchmark_observations.json").exists())
        receipt = sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)
        activity = json.loads(target.read_text())
        run = next(row for row in activity if row["id"] == receipt["activity_run_id"])
        self.assertEqual(run["factoryLoop"], summary["factory_loop"])
        self.assertEqual(run["harnessBundle"], {
            "label": summary["candidate"]["name"], "commit": "1968399",
            "image": summary["candidate"]["serve_image_tag"],
            "packs": summary["candidate"]["packs"],
        })
        self.assertEqual(run["modelConfig"], {"model": "claude-opus-5-5", "solveEffort": "high", "fixEffort": "medium"})
        self.assertEqual(run["abBenchmarks"][0]["inputTokens"], 1000)
        self.assertEqual(run["abBenchmarks"][0]["outputTokens"], 500)
        check = subprocess.run(["node", "--input-type=module", "-e", (
            "import {readFileSync} from 'node:fs';"
            "import {validateActivity} from './site/schema.mjs';"
            "const rows=JSON.parse(readFileSync(process.argv[1]));"
            "const rings=JSON.parse(readFileSync('./site/rings.json'));"
            "validateActivity(rows,rings);"
        ), str(target)], cwd=REPO_ROOT, capture_output=True, text=True)
        self.assertEqual(check.returncode, 0, check.stderr)
        summary["candidate"]["commit"] = self.sealed_tasks[0]
        path.write_text(json.dumps(summary))
        with self.assertRaises(BenchmarkSyncError):
            sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)

    def test_f21_finished_summary_preserves_recovery_denominators_outcomes_and_turns(self) -> None:
        run_dir = self._sample_run_dir("open21-f21-bench1")
        path = run_dir / "benchmarks_ab_summary.json"
        summary = json.loads(path.read_text())
        summary["finished_at"] = summary.pop("completed_at_utc")
        summary["candidate"] = {
            "name": "freehand-opus-candidate-f21",
            "commit": "d626ba022645285f581059802496838198e29737",
            "serve_image_tag": "serve:f21",
        }
        summary["sealed_holdout_untouched"] = True
        summary["sealed_holdout_count"] = 8
        outcomes = ["repaired_gain", "rollback_reuses_a", "repaired_neutral", "partial_a_recovered"]
        for idx, row in enumerate(summary["tasks"]):
            row.update(
                calls=7, agent_turns=7, completed_calls=99, gateway_http_dispatches=123,
                input_tokens=1000, output_tokens=500,
                repair_outcome=outcomes[idx] if idx < len(outcomes) else "noop_reuses_a",
            )
        summary["tasks"][3].update(
            status="partial_a_recovered", comparable=False, ab_measured=True,
            score_a=0.0, score_ab=0.25, delta=None,
        )
        path.write_text(json.dumps(summary))
        receipt = sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)
        self.assertEqual(receipt["scored_open_tasks"], 21)
        target = self.fieldbook / "site" / "activity.json"
        activity = json.loads(target.read_text())
        run = next(row for row in activity if row["id"] == receipt["activity_run_id"])
        self.assertEqual(run["at"], summary["finished_at"])
        self.assertEqual(run["factoryLoop"], "Open21-AB-v2 · Clean-Room Cold-Start")
        self.assertEqual(run["modelConfig"], {"model": "claude-opus-5-5", "solveEffort": "high", "fixEffort": "medium"})
        self.assertTrue(all(row["calls"] == 7 for row in run["abBenchmarks"]))
        self.assertTrue(all(row["dispatches"] == 7 for row in run["trials"]))
        self.assertEqual([row["repairOutcome"] for row in run["abBenchmarks"][:4]], [
            "repaired_verified", "rolled_back_to_A", "repaired_verified", "repaired_verified",
        ])
        recovered = run["abBenchmarks"][3]
        self.assertEqual((recovered["snapshotAScore"], recovered["finalABScore"], recovered["repairDelta"]),
                         (0.0, 0.25, None))
        self.assertFalse(recovered["comparable"])
        check = subprocess.run(["node", "--input-type=module", "-e", (
            "import assert from 'node:assert/strict';"
            "import {pathToFileURL} from 'node:url';"
            "import {readFieldbook} from './scripts/fieldbook-data.mjs';"
            "import {computeOpen21Benchmarks, parseFeed} from './site/projection.mjs';"
            "const book=readFieldbook(pathToFileURL(process.argv[1]+'/'));"
            f"const run=book.activity.find(row=>row.id==='{receipt['activity_run_id']}');"
            "const current={...book,activity:[run]};"
            "const view=computeOpen21Benchmarks(parseFeed(current));"
            "assert.equal(view.summary.scoredCount,21);"
            "assert.equal(view.summary.comparableCount,20);"
            "assert.equal(view.summary.netRepairDeltaMean,0.0125);"
            "assert.equal(view.summary.afterRepairMean,0.571429);"
            "assert.equal(view.cohorts.reduce((n,row)=>n+row.scoredTasks,0),21);"
            "assert.equal(view.cohorts.reduce((n,row)=>n+row.comparableTasks,0),20);"
            "assert.equal(view.disciplines.reduce((n,row)=>n+row.comparableTasks,0),20);"
            "assert(view.rows.every(row=>row.estCostUsd!==null));"
            "assert.throws(()=>parseFeed({...current,activity:[{...run,abBenchmarks:"
            "run.abBenchmarks.map(row=>row.comparable===false?{...row,repairDelta:0.25}:row)}]}),"
            "/score\\/delta consistency/);"
        ), str(self.fieldbook)], cwd=REPO_ROOT, capture_output=True, text=True)
        self.assertEqual(check.returncode, 0, check.stderr)
        for changes in ({"sealed_holdout_untouched": False}, {"sealed_holdout_count": 7},
                        {"tasks": [{**summary["tasks"][0], "comparable": "false"}, *summary["tasks"][1:]]}):
            path.write_text(json.dumps({**summary, **changes}))
            before = target.read_bytes()
            with self.assertRaises(BenchmarkSyncError):
                sync_benchmark_to_fieldbook(run_dir, root=self.fieldbook)
            self.assertEqual(target.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
