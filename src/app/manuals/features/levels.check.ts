import assert from "node:assert/strict";
import {
  countLevels,
  levelForPosition,
  normalizeLevel,
  parseLevelFilter,
  resolveChapterLevels,
  stepWithinFilter,
} from "./levels.ts";

assert.equal(normalizeLevel("Beginner"), "beginner");
assert.equal(normalizeLevel("Mid"), "intermediate");
assert.equal(normalizeLevel(" expert "), "pro");
assert.equal(normalizeLevel("nonsense"), undefined);
assert.equal(normalizeLevel(3), undefined);

// Quarters: 8 chapters → 2 each.
assert.deepEqual(
  Array.from({ length: 8 }, (_, i) => levelForPosition(i, 8)),
  ["beginner", "beginner", "intermediate", "intermediate", "advanced", "advanced", "pro", "pro"]
);
assert.equal(levelForPosition(0, 1), "beginner");
assert.equal(levelForPosition(0, 0), "beginner");
assert.equal(levelForPosition(9, 10), "pro");

// Explicit level wins; sub-chapters inherit parent's level.
const levels = resolveChapterLevels([
  { id: "a" },
  { id: "b", level: "Advanced" },
  { id: "b1", parentId: "b" },
  { id: "c" },
]);
assert.deepEqual(levels, ["beginner", "advanced", "advanced", "pro"]);
assert.deepEqual(countLevels(levels), { beginner: 1, intermediate: 0, advanced: 2, pro: 1 });

assert.equal(stepWithinFilter(levels, "advanced", 0, 1), 1);
assert.equal(stepWithinFilter(levels, "advanced", 2, 1), null);
assert.equal(stepWithinFilter(levels, "all", 2, -1), 1);
assert.equal(stepWithinFilter(levels, "beginner", 3, -1), 0);

assert.equal(parseLevelFilter("all"), "all");
assert.equal(parseLevelFilter("pro"), "pro");
assert.equal(parseLevelFilter(null), "all");

console.log("levels.check: ok");
