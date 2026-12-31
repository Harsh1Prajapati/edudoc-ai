/** A piece of the notes: a heading or a paragraph. */
export interface Block {
  text: string;
  /** 0 for normal text, 1 to 3 for headings, 1 being the largest. */
  level: number;
  page: number;
  /** An entry of a list. */
  item?: boolean;
}

export interface Notes {
  name: string;
  pages: number;
  /** What a page is called in this kind of file. */
  pageWord: "page" | "slide";
  blocks: Block[];
  /** Pages that are pictures, with no text to read. */
  scanned: number[];
}

export interface Sentence {
  text: string;
  /** Index of the heading that this sentence is under. */
  section: number;
  page: number;
  item: boolean;
  /** The first sentence of its paragraph. */
  first: boolean;
}

export interface Section {
  title: string;
  /** Index of the unit it belongs to. */
  unit: number;
  page: number;
  sentences: Sentence[];
}

export interface Unit {
  title: string;
  file: number;
  sections: Section[];
}

export type Level = "Remember" | "Understand" | "Apply" | "Analyse" | "Evaluate" | "Create";
export class FileError extends Error {}
