/** Looks up what the notes say about each term: how they define it, which lists they give, what they compare it with. */
import { keyOf, wordsOf } from "./text.ts";
import type { Term } from "./terms.ts";
import type { Section, Sentence } from "./types.ts";

export interface Definition {
  sentence: Sentence;
  /** The part after "is": a program in execution. */
  meaning: string;
}
export interface List {
  /** What the list is of: "advantages of threads". */
  title: string;
  items: Sentence[];
  section: number;
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const VAGUE = /\b(?:figure|fig\.|table \d|shown (?:above|below)|as follows|following|below|above|we (?:will|have|shall)|this (?:chapter|unit|section|lecture)|see (?:page|section))\b/i;

export const isGoodPoint = ({ text }: Sentence): boolean => text.length > 24 && text.length < 340 && !VAGUE.test(text) && !text.endsWith("?") && !text.endsWith(":") && /\p{L}{3}/u.test(text);

export function definitionOf(term: Term, sections: Section[]): Definition | undefined {
  const name = `(?:${escape(term.text)}|${escape(term.key)})`;
  const direct = new RegExp(`^(?:an?\\s+|the\\s+)?${name}(?:e?s)?(?:\\s*\\([^)]{1,30}\\))?\\s+(?:is|are|refers?\\s+to|means|can\\s+be\\s+defined\\s+as|is\\s+defined\\s+as)\\s+((?:an?|the|one|any|free|memory|when)\\b.{8,})$`, "i");
  const colon = new RegExp(`^${name}\\s*(?:[:–—]|\\s-)\\s+(.{12,})$`, "i");
  let second: Definition | undefined;
  for (const i of term.sections) {
    for (const sentence of sections[i]!.sentences) {
      if (sentence.text.length > 340) continue;
      const found = direct.exec(sentence.text);
      if (found && !VAGUE.test(found[1]!)) return { sentence, meaning: found[1]!.replace(/[.;]$/, "") };
      const after = colon.exec(sentence.text);
      if (after && !second) second = { sentence, meaning: after[1]!.replace(/[.;]$/, "") };
    }
  }
  return second;
}

const KINDS = "types|kinds|classes|categories|advantages|disadvantages|benefits|drawbacks|merits|demerits|limitations|features|characteristics|properties|functions|applications|uses|steps|phases|stages|states|components|elements|parts|objectives|goals|causes|conditions|criteria|principles|methods|techniques|rules|factors|services|responsibilities|roles|operations|laws|layers";
const LISTED = new RegExp(`\\b(?:${KINDS})\\b`, "i");
export const isProsAndCons = (title: string): boolean => /\b(?:advantages|benefits|merits|pros)\b.*\b(?:disadvantages|limitations|drawbacks|demerits|cons)\b/i.test(title);

/** Lists of three or more entries whose heading, or the sentence before them, says what they are. */
export function listsIn(sections: Section[]): List[] {
  const lists: List[] = [];
  sections.forEach((section, index) => {
    let items: Sentence[] = [], intro = "";
    const close = (): void => {
      const said = new RegExp(`\\b((?:[a-z-]+ ){0,2}(?:${KINDS}) (?:of|for|in) [^:.,]{3,50}?)(?: are| is|:|$)`, "i").exec(intro)?.[1];
      const title = LISTED.test(section.title) ? section.title : said;
      if (items.length > 2 && title && title.length < 80) lists.push({ title, items, section: index });
      items = [];
    };
    for (const sentence of section.sentences) {
      if (sentence.item && sentence.text.length < 260) items.push(sentence);
      else {
        close();
        intro = sentence.text;
      }
    }
    close();
  });
  return lists;
}

/** Terms that one sentence sets against each other, with words like "whereas". */
export function comparedIn(sections: Section[], terms: Term[]): Set<string> {
  const pairs = new Set<string>();
  const versus = /\b(?:whereas|while|unlike|in contrast|on the other hand|differs? from|compared (?:to|with)|versus|vs\.?|than|but)\b/i;
  const look = (text: string): void => {
    const key = ` ${wordsOf(text).map((word) => keyOf(word)).join(" ")} `;
    const inside = terms.filter((term) => key.includes(` ${term.key} `)).filter((term, _, all) => !all.some((other) => other !== term && ` ${other.key} `.includes(` ${term.key} `)));
    for (const a of inside) for (const b of inside) if (a !== b) pairs.add(`${a.key}|${b.key}`);
  };
  for (const section of sections) {
    if (/\b(?:vs\.?|versus|difference|differences|comparison|compared)\b/i.test(section.title)) look(section.title);
    for (const { text } of section.sentences) if (versus.test(text)) look(text);
  }
  return pairs;
}

export interface Fact {
  question: string;
  key: string;
  why: boolean;
  /** The sentence that answers it, and the next one if it goes on about the same. */
  sentences: Sentence[];
}
const NO_SUBJECT = /^(?:this|these|that|those|it|they|he|she|we|you|there|such|each|both|some|many|most|here|one|another|if|when|in|for|its|their|other|as|so|not|all)\b/i;
const NO_PROPERTY = /^(?:last|first|next|only|whole|main|same)\b|\b(?:use|end|start|rest|case|majority|kind|type|name|number|result|first|second|third|last|next|same|other|following|set|part|act|value|sum|work)$/i;
const DOES = /^(.{3,60}?) (needs|uses|requires|takes|gives|keeps|allows|makes|works|causes|saves|reduces|improves|increases|avoids|prevents|wastes|helps|stores|follows|performs) (.{4,90}?),? because\b/i;
const IS = /^(.{3,60}?) (is|are|must|can|should) (.{3,90}?),? because\b/i;
const OF = /^the ((?:[a-z-]+ ){0,2}[a-z-]+) of ((?:an? |the )?[^,;:]{3,50}?) (is|are) (.{4,})$/i;

/** Small questions that one sentence of the notes answers: "Why is merge sort stable?" */
export function factsIn(sections: Section[], terms: Term[]): Fact[] {
  const known = terms.map((term) => term.key), found = new Map<string, Fact>();
  const about = (subject: string): boolean => !NO_SUBJECT.test(subject) && subject.split(" ").length <= 7 && !/[,;:()]/.test(subject) && known.some((key) => ` ${keyOf(subject)} `.includes(` ${key} `));
  const lower = (text: string): string => (/^[A-Z][a-z]/.test(text) && !new RegExp(`\\b[^.]{3,}\\b${escape(text.split(" ")[0]!)}\\b`).test(allText) ? text[0]!.toLowerCase() + text.slice(1) : text);
  const allText = sections.map((section) => section.sentences.map((s) => ` ${s.text}`).join("")).join("");
  for (const { sentences } of sections) sentences.forEach((s, i) => {
    if (s.text.length > 260 || VAGUE.test(s.text)) return;
    const text = s.text.replace(/^(?:however|therefore|thus|hence|also|moreover|so|but),? (?=\w)/i, "").replace(/\.$/, "");
    const next = sentences[i + 1], goesOn = next && /^(?:it|this|they|these)\b/i.test(next.text) ? [next] : [];
    const put = (question: string, why: boolean): void => {
      const key = keyOf(question.replace(/^(?:why|what) \w+ |\?$/gi, ""));
      if (!found.has(key)) found.set(key, { question, key, why, sentences: [s, ...goesOn] });
    };
    const does = DOES.exec(text), is = IS.exec(text), of = OF.exec(text);
    if (does && about(does[1]!)) put(`Why does ${lower(does[1]!)} ${does[2]!.toLowerCase().replace(/ses$/, "se").replace(/([^s])s$/, "$1").replace(/^us$/, "use")} ${does[3]}?`, true);
    else if (is && about(is[1]!) && !/\b(?:because|which|that)\b/.test(is[3]!)) put(`Why ${is[2]!.toLowerCase()} ${lower(is[1]!)} ${is[3]}?`, true);
    else if (of && about(of[2]!) && !NO_PROPERTY.test(of[1]!) && !NO_SUBJECT.test(of[2]!)) put(`What ${of[3]!.toLowerCase()} the ${of[1]!.toLowerCase()} of ${of[2]}?`, false);
  });
  return [...found.values()];
}
