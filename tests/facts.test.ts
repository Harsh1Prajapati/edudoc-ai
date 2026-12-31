import assert from "node:assert/strict";
import { test } from "node:test";
import { outlineOf } from "../src/core/outline.ts";
import { PATTERNS, Setter } from "../src/core/paper.ts";
import { makeBank } from "../src/core/questions.ts";
import { bytes, read, words } from "./help.ts";

const text = `# Sorting

## Merge sort
Merge sort is a sorting algorithm that divides a list into two halves, sorts each half and merges the sorted halves. The time complexity of merge sort is O(n log n) in all cases. However, merge sort needs extra memory because the merged list is a new list. Merge sort is stable because equal items keep their order. The last step of merge sort is the merge.

## Breadth first search
Breadth first search is a method that visits all neighbours of a vertex before it goes deeper. Breadth first search uses a queue because the oldest vertex comes first. It is slow because of that.

## Applications of sorting
- Showing results in order.
- Finding duplicate records.
- Preparing data for a search.
`;
const bank = makeBank(outlineOf([await read("sorting.md", bytes(text))]), words);

test("small questions come from single sentences", () => {
  assert.deepEqual(bank.questions.filter((q) => q.kind === "fact").map((q) => [q.text, q.level]), [
    ["What is the time complexity of merge sort?", "Remember"], ["Why does merge sort need extra memory?", "Understand"], ["Why is merge sort stable?", "Understand"], ["Why does breadth first search use a queue?", "Understand"]]);
});

test("the name of a list is not a term", () => {
  assert.ok(!bank.terms.some((term) => /application/.test(term.key)));
  assert.ok(bank.questions.some((q) => q.text === "List the applications of sorting."));
});

test("a question that was asked before is found in other words and short forms", () => {
  const setter = new Setter(bank, words), old = ["Explain the working of BFS.", "Compare arrays and lists."];
  assert.equal(setter.twin("Explain breadth first search.", old), old[0]);
  assert.equal(setter.twin("Explain merge sort.", old), undefined);
  assert.equal(setter.twin("Explain merge sort.", ["What is the time complexity of merge sort?"]), undefined);
});

test("notes that are too short give a shorter paper, not a wrong one", () => {
  const { parts } = new Setter(bank, words).make(PATTERNS[2]!.parts, { weights: [1], old: [], seed: 1 });
  const slots = parts.flatMap((part) => part.slots);
  assert.ok(slots.length > 3 && slots.length < 22);
});
