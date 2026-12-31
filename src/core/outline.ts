/** Divides the notes into units and sections. */
import { sentencesOf } from "./text.ts";
import type { Notes, Section, Unit } from "./types.ts";

const SKIP = /^(?:references?|bibliography|further reading|acknowledge?ments?|(?:table of )?contents|index|thank you|any questions\??|syllabus|course outcomes?|learning (?:objectives|outcomes)|objectives|outline|agenda)\b/i;
/** Lists of questions at the end of a chapter are kept apart: they are ready-made questions. */
export const EXERCISES = /\b(?:exercises?|review questions?|question bank|practice (?:questions?|problems?)|sample questions?|important questions?|assignment|tutorial|problems)\b/i;

const clean = (title: string): string => title.replace(/^(?:unit|chapter|module|part|lecture)\s*[-:.]?\s*(?:\d+|[ivx]+)\b\s*[-:.–—]?\s*/i, "").replace(/^\d+(?:\.\d+)*[.)]?\s+/, "").replace(/\s*[(-]?\s*cont(?:d|inued)\.?\)?\s*$/i, "").trim();
const fileTitle = (name: string): string => name.replace(/\.\w+$/, "").replace(/[_-]+/g, " ").replace(/\b\p{L}/u, (c) => c.toUpperCase());

export function outlineOf(files: Notes[]): Unit[] {
  const units: Unit[] = [];
  files.forEach((notes, file) => {
    const top = notes.blocks.filter((block) => block.level === 1);
    // One large heading is the title of the file. Two or more divide it.
    const divide = top.length > 1;
    let unit: Unit = { title: (!divide && top[0] && clean(top[0].text)) || fileTitle(notes.name), file, sections: [] };
    let section: Section | null = null, skip = false;
    const open = (title: string, page: number): Section => {
      section = { title, unit: units.length, page, sentences: [] };
      unit.sections.push(section);
      return section;
    };
    const close = (): void => {
      unit.sections = unit.sections.filter((one) => one.sentences.length);
      if (unit.sections.length) units.push(unit);
    };
    for (const block of notes.blocks) {
      if (block.level) {
        const title = clean(block.text) || block.text;
        skip = SKIP.test(title);
        if (divide && block.level === 1 && !skip) {
          close();
          unit = { title, file, sections: [] };
          section = null;
        } else if (!skip && !(block.level === 1 && !divide)) open(title, block.page);
      } else if (!skip) {
        const into: Section = section ?? open(unit.title, block.page);
        into.sentences.push(...sentencesOf(block.text).map((text, i) => ({ text, section: 0, page: block.page, item: Boolean(block.item), first: i === 0 })));
      }
    }
    close();
  });
  let index = 0;
  units.forEach((unit, u) => unit.sections.forEach((section) => {
    section.unit = u;
    section.sentences.forEach((sentence) => (sentence.section = index));
    index++;
  }));
  return units;
}

export const sectionsOf = (units: Unit[]): Section[] => units.flatMap((unit) => unit.sections);
