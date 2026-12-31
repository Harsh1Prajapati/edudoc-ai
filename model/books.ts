/**
 * Reads chapters of open textbooks (OpenStax, CC BY 4.0) and writes one line per possible term, with the right answer
 * from the book's own glossary: node model/books.ts <folder with the books>
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { SIGNALS, weigh } from "../src/core/terms.ts";
import { keyOf, sentencesOf } from "../src/core/text.ts";
import type { Section } from "../src/core/types.ts";
import { makeWords } from "../src/core/words.ts";

const folder = process.argv[2]!;
export const words = makeWords(readFileSync("public/words/words.txt", "utf8"), new Uint8Array(readFileSync("public/words/vectors.bin")).buffer);
const plain = (xml: string): string => xml.replace(/<m:math[\s\S]*?<\/m:math>/g, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#?\w+;/g, " ").replace(/\s+/g, " ").trim();

/** Everything that would give the answer away is cut out: the glossary, the key terms, and the mark-up of terms. */
function chapter(xml: string): { sections: Section[]; glossary: Set<string> } {
  const glossary = new Set([...xml.matchAll(/<definition[^>]*>\s*<term[^>]*>([\s\S]*?)<\/term>/g)].map((m) => keyOf(plain(m[1]!).replace(/\s*\(.*\)$/, ""))));
  const body = xml.replace(/<glossary[\s\S]*<\/glossary>/, "").replace(/<metadata[\s\S]*?<\/metadata>/, "").replace(/<note[^>]*class="(?:os-teacher|learning-objectives)[\s\S]*?<\/note>/g, "")
    .replace(/<section[^>]*(?:id="keyterms"|class="(?:key-|summary|exercise|section-|review|critical|practice|homework|free|check)[^"]*")[\s\S]*?<\/section>/g, "").replace(/<(exercise|table|figure|equation)\b[\s\S]*?<\/\1>/g, "");
  const sections: Section[] = [{ title: plain(/<title>([\s\S]*?)<\/title>/.exec(body)?.[1] ?? ""), unit: 0, page: 1, sentences: [] }];
  for (const m of body.matchAll(/<section[^>]*>\s*<title>([\s\S]*?)<\/title>|<(para|item)\b[^>]*>([\s\S]*?)<\/\2>/g)) {
    if (m[1] !== undefined) sections.push({ title: plain(m[1]), unit: 0, page: 1, sentences: [] });
    else for (const text of sentencesOf(plain(m[3]!))) sections.at(-1)!.sentences.push({ text, section: sections.length - 1, page: 1, item: m[2] === "item", first: true });
  }
  return { sections, glossary };
}

const lines = [[...SIGNALS, "count", "book", "chapter", "inGlossary"].join(",")];
let chapters = 0, wanted = 0, reached = 0;
["physics", "introduction-business", "statistics"].forEach((book, b) => {
  for (const id of readdirSync(`${folder}/${book}/modules`)) {
    const { sections, glossary } = chapter(readFileSync(`${folder}/${book}/modules/${id}/index.cnxml`, "utf8"));
    if (glossary.size < 3 || sections.flatMap((s) => s.sentences).length < 25) continue;
    chapters++;
    wanted += glossary.size;
    for (const one of weigh(sections, words)) {
      const right = glossary.has(one.key);
      reached += +right;
      lines.push([...one.signals.map((x) => Number(x.toFixed(4))), one.count, b, chapters, +right].join(","));
    }
  }
});
mkdirSync("model/data", { recursive: true });
writeFileSync("model/data/terms.csv", lines.join("\n"));
console.log(`${chapters} chapters, ${wanted} glossary terms, ${reached} of them among ${lines.length - 1} candidates`);
