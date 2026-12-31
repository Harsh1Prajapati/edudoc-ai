import { readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { outlineOf } from "../src/core/outline.ts";
import { makeBank, questionsOfPaper } from "../src/core/questions.ts";
import { readNotes, type OpenPdf, type PdfPiece } from "../src/core/read.ts";
import type { Notes, Unit } from "../src/core/types.ts";
import { makeWords } from "../src/core/words.ts";

const root = new URL("..", import.meta.url);
export const file = (path: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(path, root))).buffer;
export const bytes = (text: string): ArrayBuffer => new Uint8Array(new TextEncoder().encode(text)).buffer;
export const words = makeWords(readFileSync(new URL("public/words/words.txt", root), "utf8"), file("public/words/vectors.bin"));

export const openPdf: OpenPdf = async (data) => {
  const pdf = await getDocument({ data, useSystemFonts: false, verbosity: 0 }).promise;
  return { numPages: pdf.numPages, page: async (n) => {
    const page = await pdf.getPage(n);
    const { items } = await page.getTextContent();
    return { items: items as unknown as PdfPiece[], bold: () => false };
  } };
};
export const read = (name: string, data: ArrayBuffer): Promise<Notes> => readNotes(name, data, openPdf);
export const sample = await read("operating-systems.md", file("src/sample/operating-systems.md"));
export const units: Unit[] = outlineOf([sample]);
export const bank = makeBank(units, words);
export const old = questionsOfPaper((await read("last-year-paper.md", file("src/sample/last-year-paper.md"))).blocks);
