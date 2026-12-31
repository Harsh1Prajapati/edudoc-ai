import assert from "node:assert/strict";
import { test } from "node:test";
import { definitionOf, listsIn } from "../src/core/facts.ts";
import { sectionsOf } from "../src/core/outline.ts";
import { levelOf, readQuestions } from "../src/core/questions.ts";
import { likeness, vectorOf } from "../src/core/words.ts";
import { bank, old, units, words } from "./help.ts";

const sections = sectionsOf(units), texts = bank.questions.map((q) => q.text);

test("texts with a like meaning get like vectors", () => {
  const like = (a: string, b: string): number => likeness(vectorOf(words, a), vectorOf(words, b));
  assert.ok(like("virtual memory", "demand paging of memory") > like("virtual memory", "voting rights"));
  assert.ok(Math.abs(like("deadlocks", "deadlocks") - 1) < 1e-5);
});

test("the main terms of the notes are found, whole and in the right case", () => {
  const terms = bank.terms.map((term) => term.text);
  for (const term of ["process", "thread", "context switch", "deadlock avoidance", "round robin scheduling", "first come first serve scheduling", "virtual memory", "paging", "CPU scheduling", "resource allocation graph"]) assert.ok(terms.includes(term), term);
  for (const piece of ["serve scheduling", "shortest job", "prevention", "avoidance"]) assert.ok(!terms.includes(piece), piece);
});

test("definitions and lists come from the notes", () => {
  const term = bank.terms.find((one) => one.text === "deadlock")!;
  assert.match(definitionOf(term, sections)!.meaning, /^a situation in which a set of processes is blocked/);
  const lists = listsIn(sections);
  assert.deepEqual(lists.map((list) => [list.title, list.items.length]), [["States of a process", 5], ["Advantages of threads", 4], ["Scheduling criteria", 5], ["Necessary conditions for deadlock", 4]]);
});

test("questions read well", () => {
  for (const text of ["Define a process.", "Differentiate between a process and a thread.", "Differentiate between preemptive scheduling and non-preemptive scheduling.", "Explain the necessary conditions for deadlock.", "List the advantages of threads.", "Define the convoy effect.", "Explain deadlock prevention."]) assert.ok(texts.includes(text), text);
  for (const text of texts) {
    assert.match(text, /^[A-Z][\s\S]*[.?]$/, text);
    assert.ok(!/ {2}|\bundefined\b|\.\./.test(text), text);
  }
});

test("a multiple choice question has four different options and does not give the answer away", () => {
  const choices = bank.questions.filter((q) => q.kind === "choice");
  assert.ok(choices.length > 8);
  for (const { text, options, right } of choices) {
    assert.equal(new Set(options).size, 4);
    const last = options![right!]!.toLowerCase().split(" ").at(-1)!;
    assert.ok(!text.toLowerCase().includes(last), text);
  }
});

test("every answer is made of sentences from the notes", () => {
  const all = new Set(sections.flatMap((section) => section.sentences.map((s) => s.text)));
  for (const q of bank.questions) {
    for (const point of q.points) assert.ok(all.has(point.text));
    if (q.kind !== "ready") assert.ok(q.points.length > 0, q.text);
  }
});

test("problems from the notes are kept whole and go to the unit they are about", () => {
  const ready = bank.questions.filter((q) => q.kind === "ready");
  assert.deepEqual(ready.map((q) => [q.unit + 1, q.most, q.level]), [[2, 5, "Apply"], [4, 4, "Apply"], [2, 5, "Apply"], [3, 4, "Evaluate"]]);
  assert.match(ready[0]!.text, /^Three processes arrive .* Calculate the average waiting time/);
});

test("questions of an old paper", () => {
  assert.deepEqual(old, ["Define a process.", "What is thrashing?", "What is meant by a context switch?", "Explain round robin scheduling with an example.", "State and explain the necessary conditions for deadlock.", "Differentiate between paging and segmentation."]);
  const lines = ["Q.1 a) Define a stack. [2 marks]", "(b) Compare arrays and lists (5M)", "Attempt any three", "3) A queue holds 5, 7. Find the front."].map((text) => ({ text, page: 1, section: 0, item: true, first: true }));
  assert.deepEqual(readQuestions({ sentences: lines }).map((q) => [q.text, q.marks]), [["Define a stack.", 2], ["Compare arrays and lists", 5], ["A queue holds 5, 7. Find the front.", undefined]]);
});

test("Bloom levels follow the verb", () => {
  const cases = { "Define paging.": "Remember", "Explain paging.": "Understand", "With a neat diagram, explain paging.": "Understand", "Calculate the offset.": "Apply", "Differentiate between A and B.": "Analyse", "Is it safe? Justify your answer.": "Evaluate", "Design a scheduler.": "Create", "Write a short note on threads.": "Understand", "Write an algorithm for sorting.": "Create" };
  for (const [text, level] of Object.entries(cases)) assert.equal(levelOf(text), level, text);
});
