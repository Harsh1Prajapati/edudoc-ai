/**
 * Finds the terms that a chapter is about, such as "deadlock" or "round robin scheduling".
 * A small model weighs sixteen signals. It was trained on the glossaries of open textbooks: see model/train.py.
 */
import trained from "./terms.json" with { type: "json" };
import { canName, keyOf, singular, STOP, wordsOf } from "./text.ts";
import type { Section } from "./types.ts";
import { likeness, rarity, vectorOf, type Words } from "./words.ts";

export const SIGNALS = ["often", "rare", "inTitle", "defined", "named", "held", "early", "spread", "onTopic", "acronym", "two", "three", "nested", "oddEnd", "ingStart", "joined"] as const;
type Signal = (typeof SIGNALS)[number];
const MODEL = trained as { bias: number; weights: Record<Signal, number> };

export interface Term {
  key: string;
  /** As the notes write it most often. */
  text: string;
  /** From 0 to 1: how much it looks like something a glossary would explain. */
  weight: number;
  count: number;
  /** Sections in which it appears, the one with most mentions first. */
  sections: number[];
}
interface Candidate {
  key: string;
  forms: Map<string, number>;
  count: number;
  inTitle: number;
  perSection: Map<number, number>;
  first: number;
  size: number;
}

/** Small words that may stand inside a term: law of motion, analysis of variance. */
const INNER = new Set(["of", "and", "in", "to", "for", "the"]);
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** At the start of a sentence a capital says nothing: "Paging is" and "paging". Names in the possessive keep it. */
const unstart = (word: string): string => (/^[A-Z][a-z]+$/.test(word) ? word.toLowerCase() : word);

function phrasesOf(text: string): string[] {
  const found: string[] = [];
  let begins = true;
  for (const part of text.split(/[,;:()[\]"“”?!/|=<>{}•→–—]|\.(?=\s|$)/)) {
    const words = wordsOf(part);
    if (begins && words[0]) words[0] = unstart(words[0]);
    if (words.length) begins = false;
    for (let i = 0; i < words.length; i++) {
      if (!canName(words[i]!)) continue;
      for (let j = i; j < Math.min(words.length, i + 5); j++) {
        const inner = words.slice(i + 1, j);
        if (inner.some((word) => STOP.has(word.toLowerCase()) && !INNER.has(word.toLowerCase()))) break;
        const named = j - i + 1 - inner.filter((word) => INNER.has(word.toLowerCase())).length;
        if (canName(words[j]!) && named <= 4) found.push(words.slice(i, j + 1).join(" "));
      }
    }
  }
  return found;
}

export function findCandidates(sections: Section[]): Map<string, Candidate> {
  const all = new Map<string, Candidate>();
  let position = 0;
  const add = (phrase: string, section: number, title: boolean): void => {
    const key = keyOf(phrase);
    const one = all.get(key) ?? { key, forms: new Map(), count: 0, inTitle: 0, perSection: new Map(), first: position, size: key.split(" ").filter((w) => !INNER.has(w)).length };
    one.count++;
    if (title) one.inTitle++;
    else one.forms.set(phrase, (one.forms.get(phrase) ?? 0) + 1);
    one.perSection.set(section, (one.perSection.get(section) ?? 0) + 1);
    all.set(key, one);
  };
  sections.forEach((section, i) => {
    for (const phrase of phrasesOf(section.title)) add(phrase, i, true);
    for (const { text } of section.sentences) {
      position++;
      for (const phrase of phrasesOf(text)) add(phrase, i, false);
    }
  });
  return all;
}

export interface Weighed extends Candidate {
  signals: number[];
}

export function weigh(sections: Section[], words: Words): Weighed[] {
  const all = findCandidates(sections);
  const sentences = sections.flatMap((section) => section.sentences.map((s) => s.text));
  const whole = sentences.join("\n");
  const topic = vectorOf(words, whole);
  const longer = new Map<string, number>();
  for (const one of all.values()) {
    const parts = one.key.split(" ");
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j <= parts.length; j++) {
      const inner = parts.slice(i, j).join(" ");
      if (inner !== one.key) longer.set(inner, Math.max(longer.get(inner) ?? 0, one.count));
    }
  }
  const lower = whole.toLowerCase();
  const enough = sentences.length > 60 ? 2 : 1;
  return [...all.values()].filter((one) => one.count >= enough || one.inTitle > 0 || one.size > 1).map((one) => {
    const parts = one.key.split(" ").filter((word) => !INNER.has(word));
    const form = commonForm(one).toLowerCase();
    const defined = one.count > 0 && new RegExp(`(?:^|\\n|[(“"] ?)(?:(?:an?|the) )?${escape(form)}s? ?(?:\\([^)]{1,20}\\) )?(?:is|are|refers? to|means?|can be defined|describes?|occurs? when)\\b`).test(lower);
    const named = new RegExp(`(?:called|known as|termed|referred to as|defined as|named) (?:an? |the )?[“"]?${escape(form)}`).test(lower);
    const alone = Math.min(...parts.map((part) => all.get(part)?.count ?? one.count));
    return { ...one, signals: [
      Math.log(one.count) / Math.log(20),
      parts.reduce((sum, word) => sum + rarity(words, word), 0) / parts.length,
      Math.min(1, one.inTitle),
      +defined, +named,
      parts.length > 1 ? Math.min(1, one.count / Math.max(1, alone)) : 0,
      1 - one.first / (sentences.length + 1),
      Math.min(1, (one.perSection.size - 1) / 4),
      Math.max(0, likeness(topic, vectorOf(words, one.key))),
      +/^[A-Z]{2,6}s?$/.test(commonForm(one)),
      +(one.size === 2), +(one.size >= 3),
      Math.min(1, (longer.get(one.key) ?? 0) / one.count),
      +/(?:ed|ing|er|est)$/.test(parts.at(-1)!),
      +(parts.length > 1 && /ing$/.test(parts[0]!)),
      +/ (?:and|the|to|for|in) /.test(one.key),
    ] };
  });
}

function commonForm(one: Candidate): string {
  const forms = [...one.forms].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length);
  return forms[0]?.[0] ?? one.key;
}
export const weightOf = (signals: number[]): number =>
  1 / (1 + Math.exp(-SIGNALS.reduce((sum, name, i) => sum + MODEL.weights[name] * signals[i]!, MODEL.bias)));

export function findTerms(sections: Section[], words: Words, most = 60): Term[] {
  const found = weigh(sections, words).map((one) => ({ one, weight: weightOf(one.signals) })).sort((a, b) => b.weight - a.weight);
  const taken: Term[] = [];
  for (const { one, weight } of found) {
    if (taken.length >= most || weight < 0.08) break;
    if (LIST_OF.test(one.key)) continue;
    // "round robin" says nothing new next to "round robin scheduling" if they always come together.
    const same = taken.find((term) => (` ${term.key} `.includes(` ${one.key} `) || ` ${one.key} `.includes(` ${term.key} `)) && Math.min(term.count, one.count) >= 0.8 * Math.max(term.count, one.count));
    if (same) {
      if (one.key.length > same.key.length && one.size <= 3) Object.assign(same, { key: one.key, text: textOf(one) });
      continue;
    }
    taken.push({ key: one.key, text: textOf(one), weight, count: one.count, sections: [...one.perSection].sort((a, b) => b[1] - a[1]).map(([section]) => section) });
  }
  return withTitles(taken, sections).slice(0, most);
}

/** "Applications of sorting" is the name of a list, not a term. */
const LIST_OF = /^(?:application|advantage|disadvantage|benefit|limitation|feature|type|kind|example|step|property|characteristic|use|difference|state) of\b/;
const NO_TERM = /^(?:introduction|overview|summary|conclusion|basics|background|concepts?|more|notes?|definitions?|motivation|example)\b|\b(?:vs\.?|versus|difference|comparison|types|kinds|advantages|disadvantages|benefits|limitations|features|characteristics|properties|applications|uses|steps|phases|stages|states|criteria|conditions|examples?|concepts?|introduction|problems?|questions?)\b/i;

const EXPLAINED = /^(?:(an?|the)\s+)?(\p{L}[\p{L}\p{N} -]{2,45}?)(?:\s*\([^)]{1,30}\))?\s+(?:is|are|means|refers to)\s+(?:an?|the)\s+[\p{L} -]{2,50}?\s(?:that|which|in which|where|of|for|used|to)\b/iu;

/** The headings of the notes are the surest terms of all, if the text below them speaks about them. */
function withTitles(terms: Term[], sections: Section[]): Term[] {
  const all = [...terms];
  sections.forEach((section, index) => {
    const title = section.title.replace(/^(?:the|an?)\s+/i, "").replace(/\s*\([^)]*\)$/, ""), key = keyOf(title), size = key.split(" ").length;
    if (size > 6 || NO_TERM.test(title) || !canName(title.split(" ").at(-1)!)) return;
    const count = section.sentences.filter((s) => keyOf(s.text).includes(key)).length;
    if (!count) return;
    const found = all.find((term) => term.key === key);
    if (found) {
      found.weight = Math.max(found.weight, 0.6);
      found.sections = [index, ...found.sections.filter((i) => i !== index)];
    } else {
      const written = section.sentences.map((s) => new RegExp(`(.)?${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").exec(s.text)).find((m) => m?.[1]) ;
      const text = written ? written[0].slice(1) : title.split(" ").map((word, i) => (i && /^[A-Z][a-z]+$/.test(word) ? word.toLowerCase() : i ? word : unstart(word))).join(" ");
      all.push({ key, text, weight: 0.6, count, sections: [index] });
    }
  });
  // So is a word that opens a paragraph and is explained at once: "A protocol is a set of rules for ..."
  sections.forEach((section, index) => section.sentences.forEach((sentence) => {
    const [, article, name] = (sentence.first && EXPLAINED.exec(sentence.text)) || [];
    if (!name || name.split(" ").length > 4 || NO_TERM.test(name) || !canName(name.split(" ").at(-1)!) || name.split(" ").some((word) => STOP.has(word.toLowerCase()))) return;
    const key = keyOf(name), found = all.find((term) => term.key === key);
    if (found) found.weight = Math.max(found.weight, 0.35);
    else all.push({ key, text: article ? name : name.split(" ").map((word, i) => (i ? word : unstart(word))).join(" "), weight: 0.35, count: section.sentences.filter((s) => keyOf(s.text).includes(key)).length, sections: [index] });
  }));
  // "serve scheduling" is only a piece of "first come first serve scheduling".
  return all.filter((term) => !all.some((other) => other !== term && ` ${other.key} `.includes(` ${term.key} `) && other.count >= term.count * 0.7 && other.sections[0] === term.sections[0] && other.weight >= term.weight))
    .sort((a, b) => b.weight - a.weight);
}

/** Names keep their capitals. A word that only had one because it began a sentence does not. */
function textOf(one: Candidate): string {
  const forms = [...one.forms].sort((a, b) => b[1] - a[1]).map(([form]) => form);
  const plain = forms.find((form) => form === form.toLowerCase());
  return plain ?? commonForm(one);
}

export const sameTerm = (a: string, b: string): boolean => a.split(" ").map(singular).join(" ") === b.split(" ").map(singular).join(" ");
