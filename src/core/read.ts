/** Reads notes from PDF, Word, PowerPoint and text files. Headings are kept, because they say how a subject is divided. */
import { strFromU8, unzipSync } from "fflate";
import { FileError, type Block, type Notes } from "./types.ts";

export interface PdfPiece {
  str: string;
  hasEOL: boolean;
  transform: number[];
  fontName: string;
}
/** What is needed from pdf.js. It is passed in, because the browser and the tests load it in different ways. */
export type OpenPdf = (data: ArrayBuffer) => Promise<{ numPages: number; page: (n: number) => Promise<{ items: PdfPiece[]; bold: (font: string) => boolean }> }>;

const MAX_BYTES = 60 * 1024 * 1024;

export async function readNotes(name: string, data: ArrayBuffer, openPdf: OpenPdf): Promise<Notes> {
  if (data.byteLength > MAX_BYTES) throw new FileError(`${name} is larger than 60 MB. Split it into units.`);
  const start = new Uint8Array(data.slice(0, 4));
  const base = { name, pageWord: "page" as const, scanned: [] };
  let notes: Notes;
  if (start[0] === 0x25 && start[1] === 0x50) notes = await readPdf(name, data, openPdf);
  else if (start[0] === 0x50 && start[1] === 0x4b) {
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(new Uint8Array(data), { filter: (file) => file.name.endsWith(".xml") || file.name.endsWith(".rels") });
    } catch {
      throw new FileError(`${name} is damaged. Save it again and retry.`);
    }
    if (files["word/document.xml"]) notes = { ...base, ...readWord(strFromU8(files["word/document.xml"]), files["word/styles.xml"] && strFromU8(files["word/styles.xml"])) };
    else if (files["ppt/presentation.xml"]) notes = { ...base, pageWord: "slide", ...readSlides(files) };
    else throw new FileError(`${name} is not a Word or PowerPoint file.`);
  } else if (start[0] === 0xd0 && start[1] === 0xcf) throw new FileError(`${name} is in an old Office format. Save it as .docx or .pptx.`);
  else notes = { ...base, pages: 1, blocks: readPlain(new TextDecoder().decode(data)) };
  if (!notes.blocks.length && !notes.scanned.length) throw new FileError(`${name} has no text in it.`);
  return notes;
}

interface Line {
  text: string;
  size: number;
  bold: boolean;
  page: number;
  y: number;
}
const BULLET = /^\s*(?:q(?:uestion)?\s*\.?\s*\d{1,2}\s*[.):-]|[•●▪■◦○‣∙·*–➢➤❖✓-]|\(?(?:\d{1,2}|[a-z]|[ivx]{1,4})[.)])\s+/i;
const NUMBERED = /^(?:(?:unit|chapter|module|lecture|topic|section|part)\s*[-:.]?\s*(?:\d+|[ivx]+)\b|\d{1,2}(?:\.\d{1,2}){0,3}\.?\s+[A-Z])/i;
const BIG = /^(?:unit|chapter|module|part)\s*[-:.]?\s*(?:\d+|[ivx]+)\b/i;

async function readPdf(name: string, data: ArrayBuffer, openPdf: OpenPdf): Promise<Notes> {
  let pdf: Awaited<ReturnType<OpenPdf>>;
  try {
    pdf = await openPdf(data);
  } catch (error) {
    throw new FileError(/password/i.test(String(error)) ? `${name} is locked with a password. Remove the password and try again.` : `${name} could not be opened. The PDF may be damaged.`);
  }
  const lines: Line[] = [], scanned: number[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const { items, bold } = await pdf.page(n);
    const found = linesOf(items, n, bold);
    if (found.reduce((sum, line) => sum + line.text.length, 0) < 20) scanned.push(n);
    lines.push(...found);
  }
  return { name, pages: pdf.numPages, pageWord: "page", scanned, blocks: joinLines(withoutRepeats(lines, pdf.numPages)) };
}

function linesOf(items: PdfPiece[], page: number, isBold: (font: string) => boolean): Line[] {
  const lines: Line[] = [];
  let line: (Line & { letters: number; heavy: number; end: number }) | null = null;
  for (const item of items) {
    const size = Math.hypot(item.transform[2]!, item.transform[3]!) || Math.abs(item.transform[0]!);
    const y = item.transform[5]!, x = item.transform[4]!;
    if (item.str.trim()) {
      if (!line || Math.abs(line.y - y) > size * 0.6 || x < line.end - size * 20) {
        if (line) lines.push(line);
        line = { text: "", size, bold: false, page, y, letters: 0, heavy: 0, end: x };
      }
      const gap = line.text && !line.text.endsWith(" ") && !item.str.startsWith(" ") && x - line.end > size * 0.15;
      line.text += (gap ? " " : "") + item.str;
      line.size = Math.max(line.size, size);
      line.letters += item.str.length;
      if (isBold(item.fontName)) line.heavy += item.str.length;
      line.end = x + item.str.length * size * 0.45;
    } else if (line && item.str) line.text += " ";
    if (item.hasEOL && line) {
      lines.push(line);
      line = null;
    }
  }
  if (line) lines.push(line);
  return lines.map((one) => ({ text: one.text.replace(/\s+/g, " ").trim(), size: Math.round(one.size * 2) / 2, bold: (one as { heavy?: number }).heavy! > one.text.length * 0.7, page, y: one.y })).filter((one) => one.text);
}

/** Page numbers and lines that stand on many pages, such as the name of the college. */
function withoutRepeats(lines: Line[], pages: number): Line[] {
  const plain = (line: Line): string => line.text.replace(/\d+/g, "#").toLowerCase();
  const seen = new Map<string, Set<number>>();
  for (const line of lines) seen.set(plain(line), (seen.get(plain(line)) ?? new Set()).add(line.page));
  return lines.filter((line) => !/^(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d+)?$/i.test(line.text) && !(pages > 3 && seen.get(plain(line))!.size > Math.max(2, pages * 0.4)));
}

/** Puts lines together to paragraphs. A line that is larger, bold and short, or numbered is a heading. */
function joinLines(lines: Line[]): Block[] {
  const letters = new Map<number, number>();
  for (const line of lines) letters.set(line.size, (letters.get(line.size) ?? 0) + line.text.length);
  const body = [...letters].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 12;
  const large = [...new Set(lines.map((line) => line.size).filter((size) => size > body * 1.12))].sort((a, b) => b - a);
  const blocks: Block[] = [];
  let before: Line | null = null;
  for (const line of lines) {
    const text = line.text;
    const short = text.length < 90 && !/[.;,:]$/.test(text) && /\p{L}{2}/u.test(text);
    const level = !short ? 0 : BIG.test(text) ? 1 : line.size > body * 1.12 ? Math.min(3, 1 + large.indexOf(line.size)) : (line.bold && text.split(" ").length < 12) || (NUMBERED.test(text) && text.split(" ").length < 9 && !BULLET.test(text)) ? 3 : 0;
    const last = blocks.at(-1);
    const follows = last && before && before.page >= line.page - 1;
    if (level) {
      // A heading that takes two lines.
      if (last?.level === level && follows && before!.page === line.page && Math.abs(before!.y - line.y) < line.size * 1.7 && !NUMBERED.test(text)) last.text += " " + text;
      else blocks.push({ text, level, page: line.page });
    } else {
      const item = BULLET.test(text);
      const gap = before && before.page === line.page && before.y - line.y > line.size * 1.9;
      if (follows && !last.level && !item && !gap && !(before!.page !== line.page && /[.!?:]$/.test(last.text))) last.text = last.text.replace(/(\p{Ll})-$/u, "$1") + (/\p{Ll}-$/u.test(last.text) ? "" : " ") + text;
      else blocks.push({ text: text.replace(BULLET, ""), level: 0, page: line.page, ...(item && { item }) });
    }
    before = line;
  }
  return blocks;
}

export function readPlain(text: string): Block[] {
  const blocks: Block[] = [];
  let open = false;
  const put = (block: Omit<Block, "page">, more: boolean): void => {
    blocks.push({ ...block, page: 1 });
    open = more;
  };
  const lines = text.replace(/\r/g, "").split("\n").map((line) => line.trim());
  for (const [i, line] of lines.entries()) {
    const mark = /^(#{1,6})\s+(.*)/.exec(line);
    // A line that goes on in small letters is the start of a paragraph, not a heading.
    const few = !/^\p{Ll}/u.test(lines[i + 1] ?? "") && line.length < 70 && line.split(" ").length < 10 && !/[.;,:?]$/.test(line);
    if (!line) open = false;
    else if (mark) put({ text: mark[2]!, level: Math.min(3, mark[1]!.length) }, false);
    else if (BIG.test(line) && line.length < 90) put({ text: line, level: 1 }, false);
    else if (BULLET.test(line)) put({ text: line.replace(BULLET, ""), level: 0, item: true }, true);
    else if (!open && few && (NUMBERED.test(line) || /^[A-Z][\p{L}\d ()&/'-]+$/u.test(line))) put({ text: line, level: 2 }, false);
    else if (open) blocks.at(-1)!.text += " " + line;
    else put({ text: line, level: 0 }, true);
  }
  return blocks;
}

const unescape = (text: string): string => text.replace(/&(lt|gt|quot|apos|amp|#x?[\da-f]+);/gi, (all, name: string) =>
  ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[name.toLowerCase()] ?? (/^#x/i.test(name) ? String.fromCodePoint(parseInt(name.slice(2), 16)) : name.startsWith("#") ? String.fromCodePoint(Number(name.slice(1))) : all));

function readWord(xml: string, styles = ""): Pick<Notes, "pages" | "blocks"> {
  const levels = new Map<string, number>(), lists = new Set<string>();
  for (const [, id, inside] of styles.matchAll(/<w:style [^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)) {
    const name = /<w:name w:val="([^"]+)"/.exec(inside!)?.[1] ?? "", outline = /<w:outlineLvl w:val="(\d)"/.exec(inside!)?.[1];
    if (/^list\b/i.test(name) || (outline === undefined && /<w:numPr\b/.test(inside!))) lists.add(id!);
    if (/^title$/i.test(name)) levels.set(id!, 1);
    else if (outline !== undefined) levels.set(id!, Math.min(3, Number(outline) + 1));
    else if (/^heading \d/i.test(name)) levels.set(id!, Math.min(3, Number(name.slice(-1))));
  }
  const blocks: Block[] = [];
  let page = 1;
  for (const [paragraph] of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    if (/<w:lastRenderedPageBreak|<w:br [^>]*w:type="page"/.test(paragraph)) page++;
    const runs = [...paragraph.matchAll(/<w:r[ >][\s\S]*?<\/w:r>/g)].map(([run]) => ({
      text: unescape([...run.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)\b/g)].map((m) => (m[2] ? " " : m[1])).join("")), bold: /<w:b(?: w:val="(?:1|true)")?\/>/.test(run) }));
    const text = runs.map((run) => run.text).join("").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const style = /<w:pStyle w:val="([^"]+)"/.exec(paragraph)?.[1] ?? "";
    const bold = runs.every((run) => run.bold || !run.text.trim());
    const level = levels.get(style) ?? (/^heading\s?\d/i.test(style) ? Math.min(3, Number(style.slice(-1))) : BIG.test(text) && text.length < 90 ? 1 : bold && text.length < 90 && !/[.;,]$/.test(text) ? 3 : 0);
    const item = !level && (/<w:numPr\b/.test(paragraph) || lists.has(style) || BULLET.test(text));
    blocks.push({ text: level ? text : text.replace(BULLET, ""), level, page, ...(item && { item }) });
  }
  return { pages: page, blocks };
}

function readSlides(files: Record<string, Uint8Array>): Pick<Notes, "pages" | "blocks"> {
  const xml = (path: string): string => (files[path] ? strFromU8(files[path]) : "");
  const targets = new Map([...xml("ppt/_rels/presentation.xml.rels").matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => [/ Id="([^"]+)"/.exec(tag)?.[1], / Target="([^"]+)"/.exec(tag)?.[1]]));
  const order = [...xml("ppt/presentation.xml").matchAll(/<p:sldId [^>]*r:id="([^"]+)"/g)].map((m) => "ppt/" + targets.get(m[1])?.replace(/^\/?(ppt\/)?/, ""));
  const blocks: Block[] = [];
  order.forEach((path, i) => {
    for (const [shape] of xml(path).matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)) {
      const kind = /<p:ph[^>]*type="(\w+)"/.exec(shape)?.[1] ?? "";
      if (["sldNum", "ftr", "dt"].includes(kind)) continue;
      const lines = [...shape.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)].map(([p]) => unescape([...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join("")).replace(/\s+/g, " ").trim()).filter(Boolean);
      if (/title/i.test(kind)) {
        const text = lines.join(" ");
        // Slides that go on with "…contd" stay under the first one.
        if (text && blocks.findLast((block) => block.level)?.text !== text) blocks.push({ text, level: BIG.test(text) ? 1 : 2, page: i + 1 });
      } else for (const text of lines) blocks.push({ text: text.replace(BULLET, ""), level: 0, page: i + 1, item: true });
    }
    const notes = /Target="\.\.\/(notesSlides\/[^"]+)"/.exec(xml(path.replace("slides/", "slides/_rels/") + ".rels"))?.[1];
    if (notes) for (const [shape] of xml("ppt/" + notes).matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)) {
      if (!/type="body"/.test(shape)) continue;
      for (const [p] of shape.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)) {
        const text = unescape([...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join("")).trim();
        if (text) blocks.push({ text, level: 0, page: i + 1 });
      }
    }
  });
  return { pages: order.length, blocks };
}
