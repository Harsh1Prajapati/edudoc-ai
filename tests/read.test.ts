import assert from "node:assert/strict";
import { test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { outlineOf, sectionsOf } from "../src/core/outline.ts";
import { readPlain } from "../src/core/read.ts";
import { keyOf, sentencesOf, singular } from "../src/core/text.ts";
import { bytes, file, read, sample } from "./help.ts";

const zip = (files: Record<string, string>): ArrayBuffer => zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)]))).slice().buffer;

test("sentences end at full stops, not at short forms", () => {
  assert.deepEqual(sentencesOf("Pages, e.g. of 4 KB, are used. See Fig. 3 for it. Is it fast? Yes."), ["Pages, e.g. of 4 KB, are used.", "See Fig. 3 for it.", "Is it fast?", "Yes."]);
});

test("one key for singular, plural, capitals and hyphens", () => {
  assert.deepEqual(["Processes", "memories", "status", "class", "analysis", "threads"].map(singular), ["process", "memory", "status", "class", "analysis", "thread"]);
  assert.equal(keyOf("Page-Tables"), keyOf("page table"));
  assert.notEqual(keyOf("non-preemptive scheduling"), keyOf("preemptive scheduling"));
});

test("a PDF gives the same units and sections as the text it was made from", async () => {
  const pdf = await read("notes.pdf", file("tests/files/notes.pdf"));
  const shape = (notes: typeof pdf) => outlineOf([notes]).map((unit) => [unit.title, ...unit.sections.map((section) => section.title)]);
  assert.equal(pdf.scanned.length, 0);
  assert.deepEqual(shape(pdf), shape(sample));
  const all = pdf.blocks.map((block) => block.text).join("\n");
  assert.ok(!/College of Example|Page \d/.test(all), "headers and footers are left out");
  assert.ok(all.includes("A process is a program in execution. A program is only a file on the disk, while a process has a program counter, registers, a stack and memory of its own."), "lines are joined");
  const pages = sectionsOf(outlineOf([pdf])).map((section) => section.page);
  assert.deepEqual(pages, [...pages].sort((a, b) => a - b));
  assert.ok(pages.at(-1)! >= 4);
});

test("Word files keep headings, lists and pages", async () => {
  const p = (text: string, style = "", more = ""): string => `<w:p><w:pPr>${style && `<w:pStyle w:val="${style}"/>`}${more}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  const notes = await read("notes.docx", zip({ "word/styles.xml": '<w:style w:type="paragraph" w:styleId="Kop1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>',
    "word/document.xml": `<w:body>${p("Sorting &amp; searching", "Kop1")}${p("A heap is a tree.")}${p("fast", "", "<w:numPr/>")}<w:p><w:r><w:br w:type="page"/></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>Bubble sort</w:t></w:r></w:p>${p("Bubble sort is slow.")}</w:body>` }));
  assert.deepEqual(notes.blocks, [{ text: "Sorting & searching", level: 1, page: 1 }, { text: "A heap is a tree.", level: 0, page: 1 }, { text: "fast", level: 0, page: 1, item: true }, { text: "Bubble sort", level: 3, page: 2 }, { text: "Bubble sort is slow.", level: 0, page: 2 }]);
});

test("PowerPoint files are read in the order of the slides, with the speaker notes", async () => {
  const shape = (kind: string, ...lines: string[]): string => `<p:sp><p:nvPr><p:ph type="${kind}"/></p:nvPr>${lines.map((text) => `<a:p><a:r><a:t>${text}</a:t></a:r></a:p>`).join("")}</p:sp>`;
  const notes = await read("slides.pptx", zip({ "ppt/presentation.xml": '<p:sldId id="256" r:id="rId3"/><p:sldId id="257" r:id="rId2"/>', "ppt/_rels/presentation.xml.rels": '<Relationship Id="rId2" Target="slides/slide1.xml"/><Relationship Id="rId3" Target="slides/slide2.xml"/>',
    "ppt/slides/slide2.xml": shape("title", "Stacks") + shape("body", "Last in, first out", "Push and pop"), "ppt/slides/slide1.xml": shape("ctrTitle", "Queues") + shape("sldNum", "2"),
    "ppt/slides/_rels/slide1.xml.rels": '<Relationship Id="rId1" Target="../notesSlides/notesSlide1.xml"/>', "ppt/notesSlides/notesSlide1.xml": shape("body", "A queue is a list that is served in order.") }));
  assert.equal(notes.pageWord, "slide");
  assert.deepEqual(notes.blocks.map((b) => [b.text, b.level, b.page]), [["Stacks", 2, 1], ["Last in, first out", 0, 1], ["Push and pop", 0, 1], ["Queues", 2, 2], ["A queue is a list that is served in order.", 0, 2]]);
});

test("plain text: headings by their look, paragraphs over several lines", () => {
  const blocks = readPlain("Unit 1: Trees\n\nBinary trees\nA tree is a graph\nwithout cycles.\n\n1. Root\n2. Leaf");
  assert.deepEqual(blocks.map((b) => [b.text, b.level]), [["Unit 1: Trees", 1], ["Binary trees", 2], ["A tree is a graph without cycles.", 0], ["Root", 0], ["Leaf", 0]]);
});

test("several files become several units", async () => {
  const one = await read("unit_1.txt", bytes("Trees\n\nA tree is a graph without cycles.")), two = await read("graphs.md", bytes("# Graphs\n\nA graph is a set of nodes and edges."));
  assert.deepEqual(outlineOf([one, two]).map((unit) => [unit.title, unit.file]), [["Unit 1", 0], ["Graphs", 1]]);
});

test("files that cannot be used say why", async () => {
  await assert.rejects(read("a.txt", bytes("  \n ")), /no text/);
  await assert.rejects(read("a.pdf", bytes("%PDF-1.7 broken")), /could not be opened/);
  await assert.rejects(read("a.docx", new Uint8Array([0x50, 0x4b, 3, 4, 9]).buffer), /damaged/);
  await assert.rejects(read("a.xlsx", zip({ "xl/workbook.xml": "" })), /not a Word or PowerPoint/);
  await assert.rejects(read("a.doc", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]).buffer), /old Office/);
});
