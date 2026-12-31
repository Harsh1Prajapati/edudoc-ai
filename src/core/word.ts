/** Writes the paper, the answer key and the lecture plan as Word files. */
import type * as Docx from "docx";
import { markingOf, totalOf, type Paper, type Part } from "./paper.ts";
import type { Lecture } from "./plan.ts";
import type { Unit } from "./types.ts";

export interface Heading {
  college: string;
  course: string;
  code: string;
  exam: string;
  date: string;
  minutes: number;
}
export const timeOf = (minutes: number): string => {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [hours && `${hours} ${hours === 1 ? "hour" : "hours"}`, rest && `${rest} minutes`].filter(Boolean).join(" ");
};
export const dayOf = (iso: string): string => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
export const instructionOf = ({ count, attempt, marks }: Part): string =>
  `${attempt < count ? `Attempt any ${attempt} of ${count}.` : "Attempt all."} ${marks} ${marks === 1 ? "mark" : "marks"} each.`;
export const letterOf = (index: number): string => String.fromCharCode(97 + index);
/** The printed lines of a question: one, or a) and b) with half of the marks each. */
export const linesOf = (text: string, marks: number, halves: boolean): string[] =>
  !halves ? text.split("\n") : text.split("\n").map((line, i) => `${letterOf(i)}) ${line} (${i ? marks - Math.floor(marks / 2) : Math.floor(marks / 2)})`);

export type Place = (section: number, page: number) => string;
const FONT = "Times New Roman";

export function paperFile(d: typeof Docx, paper: Paper, head: Heading, set: string, showLevels: boolean, units: Unit[]): Docx.Document {
  const children: (Docx.Paragraph | Docx.Table)[] = [...headOf(d, head, totalOf(paper.parts.map((p) => p.part)), set)];
  paper.parts.forEach(({ part, slots }, p) => {
    children.push(partTitle(d, part, p));
    children.push(table(d, showLevels ? [700, 6500, 900, 900, 1300] : [700, 8500, 1100], [
      ["", "", "Marks", ...(showLevels ? ["Unit", "Level"] : [])].map((text) => [line(d, text, { bold: true, center: text !== "" })]),
      ...slots.map(({ question, marks }, s) => [[line(d, `${s + 1}.`)],
        [...linesOf(question.text, marks, Boolean(question.halves)).map((text) => line(d, text)), ...(question.options ?? []).map((option, o) => line(d, `${letterOf(o)}) ${option}`, { indent: true }))],
        [line(d, String(marks), { center: true })], ...(showLevels ? [[line(d, units[question.unit] ? String(question.unit + 1) : "", { center: true })], [line(d, question.level, { center: true })]] : [])]),
    ]));
  });
  return finished(d, children);
}

export function keyFile(d: typeof Docx, paper: Paper, head: Heading, set: string, place: Place): Docx.Document {
  const children: (Docx.Paragraph | Docx.Table)[] = [...headOf(d, { ...head, exam: `${head.exam}: answer key`.replace(/^: a/, "A") }, totalOf(paper.parts.map((p) => p.part)), set)];
  paper.parts.forEach(({ part, slots }, p) => {
    children.push(partTitle(d, part, p));
    slots.forEach((slot, s) => {
      const { question } = slot;
      children.push(line(d, `${s + 1}. ${question.text.replace("\n", " ")} (${slot.marks})`, { bold: true, space: true }));
      if (question.options) children.push(line(d, `${letterOf(question.right!)}) ${question.options[question.right!]}`));
      else for (const point of markingOf(slot)) children.push(line(d, `${point.text} [${point.marks}] (${place(point.section, point.page)})`, { indent: true }));
      if (!question.options && !question.points.length) children.push(line(d, "The notes hold no answer for this question.", { indent: true }));
    });
  });
  return finished(d, children);
}

export function planFile(d: typeof Docx, lectures: Lecture[], head: Heading, units: Unit[], where: (lecture: Lecture) => string): Docx.Document {
  return finished(d, [
    ...headOf(d, { ...head, exam: "Lecture plan", minutes: 0, date: "" }, 0, ""),
    line(d, ""),
    table(d, [800, 1900, 2100, 3700, 1300, 900], [
      ["No.", "Date", "Unit", "Topics", "Notes", "Done"].map((text) => [line(d, text, { bold: true })]),
      ...lectures.map((one) => [String(one.number), dayOf(one.date), units[one.unit]!.title, one.topics.join("; "), where(one), ""].map((text) => [line(d, text)])),
    ], true),
  ]);
}

interface Style {
  bold?: boolean;
  center?: boolean;
  indent?: boolean;
  space?: boolean;
  size?: number;
}
const line = (d: typeof Docx, text: string, { bold, center, indent, space, size = 23 }: Style = {}): Docx.Paragraph =>
  new d.Paragraph({ alignment: center ? d.AlignmentType.CENTER : d.AlignmentType.LEFT, spacing: { before: space ? 160 : 30, after: 30 }, ...(indent && { indent: { left: 360 } }), children: [new d.TextRun({ text, bold, size, font: FONT })] });

function headOf(d: typeof Docx, head: Heading, marks: number, set: string): Docx.Paragraph[] {
  const pair = (left: string, right: string): Docx.Paragraph => new d.Paragraph({ tabStops: [{ type: d.TabStopType.RIGHT, position: 10300 }], spacing: { before: 60 }, children: [new d.TextRun({ text: `${left}\t${right}`, size: 23, font: FONT })] });
  const lines = [head.college && line(d, head.college, { bold: true, center: true, size: 30 }), head.exam && line(d, `${head.exam}${set ? `, set ${set}` : ""}`, { bold: true, center: true, size: 26 }), (head.course || head.code) && line(d, [head.course, head.code].filter(Boolean).join(", "), { center: true, size: 25 })];
  return [...lines.filter((one) => one !== "" && one !== undefined), ...(marks ? [pair(`Time: ${timeOf(head.minutes)}`, `Maximum marks: ${marks}`), ...(head.date ? [pair(`Date: ${dayOf(head.date)}`, "Roll no. ____________")] : [])] : [])] as Docx.Paragraph[];
}
const partTitle = (d: typeof Docx, part: Part, p: number): Docx.Paragraph =>
  new d.Paragraph({ spacing: { before: 280, after: 80 }, keepNext: true, children: [new d.TextRun({ text: `Section ${String.fromCharCode(65 + p)}: ${part.title}. `, bold: true, size: 24, font: FONT }), new d.TextRun({ text: instructionOf(part), italics: true, size: 23, font: FONT })] });

function table(d: typeof Docx, widths: number[], rows: Docx.Paragraph[][][], lines = false): Docx.Table {
  const border = { style: lines ? d.BorderStyle.SINGLE : d.BorderStyle.NONE, size: 4, color: "808080" };
  return new d.Table({ width: { size: widths.reduce((a, b) => a + b, 0), type: d.WidthType.DXA }, columnWidths: widths, borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    rows: rows.map((cells, r) => new d.TableRow({ cantSplit: true, tableHeader: r === 0, children: cells.map((children, c) => new d.TableCell({ width: { size: widths[c]!, type: d.WidthType.DXA }, margins: { top: 40, bottom: 40, left: 80, right: 80 }, children })) })) });
}
const finished = (d: typeof Docx, children: (Docx.Paragraph | Docx.Table)[]): Docx.Document =>
  new d.Document({ creator: "EduDoc AI", sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 900, bottom: 900, left: 800, right: 800 } } }, children }] });
