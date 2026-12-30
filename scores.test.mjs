import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLeaderboard, displayScore } from "./scores.js";

const dimensions = ["subject", "objects", "scene_camera", "action", "motion", "physics", "visual", "audio"]
  .map((id) => ({ id, subitems: [] }));

function task(...samples) {
  return { data: { method: { dimensions, scale: [1, 5], decimals: 2 }, samples } };
}

function sample(id, changes = {}) {
  const scores = Object.fromEntries(dimensions.map(({ id }) => [id, 4]));
  return { id, scores: { ...scores, ...changes } };
}

test("combine by ID, average each metric and ignore rounded per-task totals", () => {
  const tasks = [
    task(sample("b"), { ...sample("a", { visual: 3 }), display_score: "3.88" }),
    task({ ...sample("a", { subject: 5, objects: 5, action: 5, motion: 5, physics: 5 }), display_score: "4.63" }, sample("b")),
  ];
  const { samples } = buildLeaderboard(tasks);
  assert.deepEqual(samples.map((s) => s.id), ["a", "b"]);
  assert.deepEqual(Object.values(samples[0].scores), [4.5, 4.5, 4, 4.5, 4.5, 4.5, 3.5, 4]);
  assert.equal(samples[0].display_score, "4.25");
  assert.equal(samples[1].display_score, "4.00");
});

test("new tasks count equally, absent models receive no zero and ties stay exact", () => {
  const tasks = [
    task(sample("a", { action: 5 }), sample("b", { motion: 5 }), sample("c", { action: 5 })),
    task(sample("a"), sample("b")),
    task(sample("a", { objects: 4.5 }), sample("b", { visual: 4.5 })),
  ];
  const { samples: [c, a, b] } = buildLeaderboard(tasks);
  assert.equal(c.id, "c");
  assert.equal(c.results.size, 1);
  assert.equal(c.display_score, "4.13");
  assert.equal(a.scores.action, 13 / 3);
  assert.equal(a.scores.objects, 12.5 / 3);
  assert.equal(a.mean, 4.0625);
  assert.equal(a.mean, b.mean);
  assert.equal(a.display_score, "4.06");
});

test("round half up at display time", () => {
  assert.equal(displayScore(4.145, 2), "4.15");
  assert.equal(displayScore(3.8125, 2), "3.81");
});
