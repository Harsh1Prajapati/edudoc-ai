import assert from "node:assert/strict";
import { test } from "node:test";
import * as docx from "docx";
import { strFromU8, unzipSync } from "fflate";
import { markingOf, PATTERNS, review, Setter, totalOf } from "../src/core/paper.ts";
import { datesOf, planLectures } from "../src/core/plan.ts";
import { instructionOf, keyFile, linesOf, paperFile, planFile, timeOf } from "../src/core/word.ts";
import { bank, old, units, words } from "./help.ts";

const setter = new Setter(bank, words);
const choice = { weights: units.map(() => 1), old, seed: 1 };
const head = { college: "Example College", course: "Operating Systems", code: "IT 501", exam: "Mid semester", date: "2027-02-10", minutes: 90 };
const textIn = async (document: docx.Document): Promise<string> => strFromU8(unzipSync(new Uint8Array(await docx.Packer.toArrayBuffer(document)))["word/document.xml"]!).replace(/<w:tab\/>/g, " ").replace(/\t/g, " ").replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"');

test("the usual patterns add up to what their names say", () => {
  for (const { name, parts } of PATTERNS) assert.equal(totalOf(parts), Number(/(\d+) marks/.exec(name)![1]));
});

test("papers are full, balanced and free of repeats", () => {
  for (const { name, parts } of PATTERNS) for (let seed = 1; seed <= 12; seed++) {
    const paper = setter.make(parts, { ...choice, seed }), slots = paper.parts.flatMap((p) => p.slots);
    assert.equal(slots.length, parts.reduce((sum, part) => sum + part.count, 0), `${name}, seed ${seed}`);
    const topics = slots.flatMap((slot) => slot.question.topics);
    assert.equal(new Set(topics).size, topics.length, `${name}, seed ${seed}: a topic comes twice`);
    for (const slot of slots) assert.ok(slot.question.least <= slot.marks && slot.question.most >= slot.marks);
    const { units: share, checks } = review(paper, setter, choice), all = share.reduce((sum, u) => sum + u.marks, 0);
    for (const u of share) assert.ok(u.marks / all > 0.08 && u.marks / all < 0.5, `${name}, seed ${seed}: unit ${u.unit + 1} has ${u.marks} of ${all}`);
    // The longest paper needs nearly all topics of these short notes, so it may have to ask an old question again.
    const wrong = checks.filter((check) => !check.ok && !(name.startsWith("End") && /asked before/.test(check.text)));
    assert.deepEqual(wrong.map((check) => check.text), [], `${name}, seed ${seed}`);
  }
});

test("a unit that is left out is not asked", () => {
  const one = { ...choice, weights: [1, 0, 0, 0] }, paper = setter.make(PATTERNS[2]!.parts, one);
  assert.ok(paper.parts.flatMap((p) => p.slots).every((slot) => slot.question.unit === 0));
  assert.ok(review(paper, setter, one).checks.some((check) => !check.ok && /could not be made/.test(check.text)), "it says when the notes are not enough");
});

test("set B shares no question with set A", () => {
  const a = setter.make(PATTERNS[0]!.parts, choice).parts.flatMap((p) => p.slots.map((slot) => slot.question.id));
  const b = setter.make(PATTERNS[0]!.parts, { ...choice, seed: 2, without: a }).parts.flatMap((p) => p.slots.map((slot) => slot.question.id));
  assert.equal(b.filter((id) => a.includes(id)).length, 0);
});

test("another question for the same place", () => {
  const paper = setter.make(PATTERNS[1]!.parts, choice), now = paper.parts[1]!.slots[0]!.question;
  const next = setter.swap(paper, 1, 0, choice, [])!;
  assert.notEqual(next.id, now.id);
  assert.notEqual(setter.swap(paper, 1, 0, choice, [next.id])!.id, next.id);
});

test("the review finds repeats and old questions", () => {
  const paper = setter.make(PATTERNS[1]!.parts, choice);
  const own = (text: string) => ({ ...paper.parts[1]!.slots[0]!.question, text });
  paper.parts[1]!.slots[0]!.question = own("Explain the round robin scheduling algorithm.");
  paper.parts[1]!.slots[1]!.question = own("Describe round robin scheduling.");
  const texts = review(paper, setter, choice).checks.filter((check) => !check.ok).map((check) => check.text);
  assert.ok(texts.some((text) => /is close to/.test(text)));
  assert.ok(texts.some((text) => /was asked before: "Explain round robin/.test(text)));
});

test("the marks of an answer add up to the marks of its question", () => {
  for (const { parts } of PATTERNS) for (const { slots } of setter.make(parts, choice).parts) for (const slot of slots) {
    const marking = markingOf(slot);
    assert.equal(marking.reduce((sum, point) => sum + point.marks, 0), slot.marks, slot.question.text);
    assert.ok(marking.every((point) => point.marks >= 1 && Number.isInteger(point.marks)));
  }
});

test("lectures cover all sections in order, on the right days", () => {
  const calendar = { lectures: 12, start: "2027-01-04", days: [1, 3], holidays: ["2027-01-06"] };
  assert.deepEqual(datesOf(calendar).slice(0, 3), ["2027-01-04", "2027-01-11", "2027-01-13"]);
  for (const lectures of [3, 12, 40]) {
    const plan = planLectures(units, [1, 1, 1, 1], { ...calendar, lectures });
    assert.equal(plan.length, lectures);
    assert.ok(plan.every((one) => one.topics.length > 0));
    const topics = plan.flatMap((one) => one.topics).filter((topic) => !topic.endsWith("(continued)"));
    assert.deepEqual(topics, units.flatMap((unit) => unit.sections.map((section) => section.title)).filter((title) => title !== "Review questions"));
  }
  assert.deepEqual(planLectures(units, [0, 0, 0, 0], calendar), []);
});

test("Word files hold the paper, the key and the plan", async () => {
  const paper = setter.make(PATTERNS[0]!.parts, choice);
  const printed = await textIn(paperFile(docx, paper, head, "A", true, units));
  assert.match(printed, /Example College\nMid semester, set A\nOperating Systems, IT 501\nTime: 1 hour 30 minutes Maximum marks: 20/);
  assert.match(printed, /Section B: Short answers\. Attempt any 3 of 4\. 5 marks each\./);
  for (const { slots } of paper.parts) for (const { question } of slots) assert.ok(printed.includes(question.text.split("\n")[0]!));
  const key = await textIn(keyFile(docx, paper, head, "A", (_, page) => `page ${page}`));
  assert.match(key, /Mid semester: answer key, set A/);
  assert.ok(key.includes(paper.parts[1]!.slots[0]!.question.points[0]!.text));
  const plan = await textIn(planFile(docx, planLectures(units, [1, 1, 1, 1], { lectures: 10, start: "2027-01-04", days: [1], holidays: [] }), head, units, (one) => `page ${one.pages[0]}`));
  assert.match(plan, /Mon, 4 Jan,? 2027/);
});

test("small texts", () => {
  assert.equal(timeOf(180), "3 hours");
  assert.equal(timeOf(45), "45 minutes");
  assert.equal(instructionOf({ title: "", count: 5, attempt: 5, marks: 1 }), "Attempt all. 1 mark each.");
  assert.deepEqual(linesOf("Explain A.\nCompare A and B.", 10, true), ["a) Explain A. (5)", "b) Compare A and B. (5)"]);
});
