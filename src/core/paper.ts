/** Puts a paper together: the right marks, all units, a mix of levels, and nothing asked twice. */
import { LEVELS, type Bank, type Question } from "./questions.ts";
import { keyOf, singular, STOP } from "./text.ts";
import type { Level } from "./types.ts";
import { likeness, vectorOf, type Words } from "./words.ts";

export interface Part {
  title: string;
  /** Questions printed, and how many of them count. */
  count: number;
  attempt: number;
  marks: number;
  /** Only questions with four options. */
  choice?: boolean;
}
export interface Pattern {
  name: string;
  minutes: number;
  parts: Part[];
}
export const PATTERNS: Pattern[] = [
  { name: "Unit test, 20 marks", minutes: 45, parts: [{ title: "Multiple choice", count: 5, attempt: 5, marks: 1, choice: true }, { title: "Short answers", count: 4, attempt: 3, marks: 5 }] },
  { name: "Mid semester, 40 marks", minutes: 90, parts: [{ title: "Very short answers", count: 5, attempt: 5, marks: 2 }, { title: "Short answers", count: 5, attempt: 4, marks: 5 }, { title: "Long answer", count: 2, attempt: 1, marks: 10 }] },
  { name: "End semester, 80 marks", minutes: 180, parts: [{ title: "Very short answers", count: 10, attempt: 10, marks: 2 }, { title: "Short answers", count: 6, attempt: 4, marks: 5 }, { title: "Long answers", count: 6, attempt: 4, marks: 10 }] },
];
export const totalOf = (parts: Part[]): number => parts.reduce((sum, part) => sum + part.attempt * part.marks, 0);

export interface Slot {
  question: Question;
  marks: number;
  /** A person changed the words. */
  edited?: boolean;
}
export interface Paper {
  parts: { part: Part; slots: Slot[] }[];
}

/** The share of marks for each level. A usual paper leans on understanding. */
const TARGET: Record<Level, number> = { Remember: 0.25, Understand: 0.35, Apply: 0.15, Analyse: 0.15, Evaluate: 0.1, Create: 0 };
const ALIKE = 0.82;

export interface Choice {
  /** How much each unit counts, 0 for not at all. */
  weights: number[];
  /** Questions of old papers. */
  old: string[];
  /** Questions that must not come, such as those of set A. */
  without?: string[];
  seed: number;
}

export function randomFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What a question is about, without the words that every question has. */
const plainOf = (text: string): string => text.replace(/^(?:define|explain|list the|describe how|write a short note on|differentiate between|compare|distinguish between|why (?:is|are|does|must|can|should)|illustrate|discuss the|state and explain|state|what (?:is|are)(?: meant by)?|what do you mean by|which term means)\s+/i, "").replace(/\b(?:with (?:a suitable |an )?example(?: of your own)?|works|in detail)\b/gi, "");

const SMALL = /^(?:why\b|what (?:is|are) the \w+(?: \w+)? of\b)/i;

export class Setter {
  #vectors = new Map<string, Float32Array>();
  #terms: Set<string>;
  /** Short forms by capitals: BFS for breadth first search. */
  #short = new Map<string, string>();
  readonly bank: Bank;
  readonly words: Words;
  constructor(bank: Bank, words: Words) {
    this.bank = bank;
    this.words = words;
    this.#terms = new Set(bank.terms.map((term) => term.key));
    for (const { text } of bank.terms) {
      const first = text.split(/[ -]/).map((word) => word[0]?.toUpperCase() ?? "").join("");
      for (const short of [first, ...(first.length > 3 ? [first.slice(0, -1)] : [])]) if (short.length > 1 && !this.#short.has(short)) this.#short.set(short, text);
    }
  }

  #plain(text: string): string {
    return plainOf(text).replace(/\b[A-Z]{2,6}\b/g, (short) => this.#short.get(short) ?? short);
  }

  #vector(text: string): Float32Array {
    const plain = this.#plain(text);
    return this.#vectors.get(plain) ?? this.#vectors.set(plain, vectorOf(this.words, plain)).get(plain)!;
  }

  /** The question of the list that asks nearly the same, if there is one. */
  twin(text: string, others: string[]): string | undefined {
    let best: string | undefined, most = ALIKE;
    for (const other of others) {
      const like = likeness(this.#vector(text), this.#vector(other));
      if (like > most && !this.#apart(text, other)) [best, most] = [other, like];
    }
    return best;
  }

  /** "Deadlock prevention" and "deadlock avoidance" are close, but each has a word of its own that the other does not mean. */
  #apart(a: string, b: string): boolean {
    // "What is the time complexity of merge sort?" is smaller than "Explain merge sort".
    if (SMALL.test(a) !== SMALL.test(b)) return true;
    const [one, other] = [a, b].map((text) => keyOf(this.#plain(text).replace(/^(?:the concept of )?(?:an?|the)\s+|[.?]\s*$/gi, "").trim()));
    if (one !== other && this.#terms.has(one!) && this.#terms.has(other!)) return true;
    const own = (text: string): string[] => this.#plain(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word && !STOP.has(word.toLowerCase())).map(singular);
    const [first, second] = [own(a), own(b)];
    const left = first.filter((word) => !second.includes(word)), right = second.filter((word) => !first.includes(word));
    return left.length > 0 && right.length > 0 && likeness(vectorOf(this.words, left.join(" ")), vectorOf(this.words, right.join(" "))) < 0.75;
  }

  make(parts: Part[], choice: Choice): Paper {
    const random = randomFrom(choice.seed);
    const paper: Paper = { parts: parts.map((part) => ({ part, slots: [] })) };
    // Long questions are the hardest to place, so they are chosen first.
    for (const entry of [...paper.parts].sort((a, b) => b.part.marks - a.part.marks)) {
      for (let i = 0; i < entry.part.count; i++) {
        const question = this.#best(paper, entry.part, choice, random);
        if (question) entry.slots.push({ question: shuffled(question, random), marks: entry.part.marks });
      }
      entry.slots.sort((a, b) => a.question.unit - b.question.unit);
    }
    return paper;
  }

  /** Another question for the same place. */
  swap(paper: Paper, part: number, slot: number, choice: Choice, seen: string[]): Question | undefined {
    const rest: Paper = { parts: paper.parts.map((entry, p) => (p === part ? { ...entry, slots: entry.slots.filter((_, s) => s !== slot) } : entry)) };
    const random = randomFrom(choice.seed + seen.length * 101);
    const entry = paper.parts[part]!, now = entry.slots[slot]!.question;
    const question = this.#best(rest, entry.part, { ...choice, without: [...(choice.without ?? []), ...seen, now.id] }, random, now.unit);
    return question && shuffled(question, random);
  }

  #best(paper: Paper, part: Part, choice: Choice, random: () => number, unit?: number): Question | undefined {
    const slots = paper.parts.flatMap((entry) => entry.slots);
    const marks = slots.reduce((sum, slot) => sum + slot.marks, 0) || 1;
    const share = (test: (slot: Slot) => boolean): number => slots.filter(test).reduce((sum, slot) => sum + slot.marks, 0) / marks;
    const weight = choice.weights.reduce((sum, w) => sum + w, 0) || 1;
    const taken = new Set(slots.flatMap((slot) => slot.question.topics)), texts = slots.map((slot) => slot.question.text);
    const without = new Set(choice.without);
    let best: Question | undefined, most = -Infinity;
    for (const q of this.bank.questions) {
      if (!choice.weights[q.unit] || without.has(q.id) || (q.kind === "choice") !== Boolean(part.choice)) continue;
      if (q.least > part.marks || q.most < part.marks || q.topics.some((topic) => taken.has(topic))) continue;
      let score = q.worth + random() * 0.25;
      score += 1.6 * (choice.weights[q.unit]! / weight - share((slot) => slot.question.unit === q.unit));
      if (!part.choice) score += 1.2 * (TARGET[q.level] - share((slot) => slot.question.level === q.level));
      if (unit !== undefined && q.unit === unit) score += 0.6;
      if (score <= most) continue;
      if (this.twin(q.text, texts)) score -= 1;
      if (this.twin(q.text, choice.old)) score -= 2;
      if (score > most) [best, most] = [q, score];
    }
    return best;
  }
}

/** The right option is not always the first one. */
function shuffled(question: Question, random: () => number): Question {
  if (!question.options) return question;
  const order = question.options.map((text, i) => ({ text, i, at: random() })).sort((a, b) => a.at - b.at);
  return { ...question, options: order.map((one) => one.text), right: order.findIndex((one) => one.i === question.right) };
}

export interface Check {
  ok: boolean;
  text: string;
  /** The place in the paper it is about. */
  part?: number;
  slot?: number;
}
export interface Review {
  total: number;
  units: { unit: number; marks: number }[];
  levels: { level: Level; marks: number }[];
  checks: Check[];
}

/** Counts what a moderator would count. */
export function review(paper: Paper, setter: Setter, choice: Choice): Review {
  const slots = paper.parts.flatMap(({ slots }, p) => slots.map((slot, s) => ({ ...slot, p, s })));
  const sum = (test: (slot: Slot) => boolean): number => slots.filter(test).reduce((total, slot) => total + slot.marks, 0);
  const units = setter.bank.units.map((_, unit) => ({ unit, marks: sum((slot) => slot.question.unit === unit) }));
  const levels = LEVELS.map((level) => ({ level, marks: slots.flatMap(levelsOf).reduce((total, [one, marks]) => total + (one === level ? marks : 0), 0) }));
  const checks: Check[] = [];
  for (const [p, { part, slots: own }] of paper.parts.entries()) {
    if (own.length < part.count) checks.push({ ok: false, part: p, text: `${part.title}: ${part.count - own.length} of ${part.count} questions could not be made from these notes. Add more notes, choose fewer, or write them yourself.` });
  }
  const left = units.filter(({ unit, marks }) => !marks && choice.weights[unit]);
  checks.push(left.length ? { ok: false, text: `Nothing is asked from ${left.map(({ unit }) => setter.bank.units[unit]!.title).join(", ")}.` } : { ok: true, text: "Every chosen unit is in the paper." });
  let twice = 0, old = 0;
  slots.forEach((slot, i) => {
    const twin = setter.twin(slot.question.text, slots.slice(0, i).map((other) => other.question.text));
    if (twin) twice++;
    if (twin) checks.push({ ok: false, part: slot.p, slot: slot.s, text: `"${slot.question.text}" is close to "${twin}".` });
    const before = setter.twin(slot.question.text, choice.old);
    if (before) old++;
    if (before) checks.push({ ok: false, part: slot.p, slot: slot.s, text: `"${slot.question.text}" was asked before: "${before}"` });
  });
  if (!twice) checks.push({ ok: true, text: "No two questions ask the same thing." });
  if (choice.old.length && !old) checks.push({ ok: true, text: "Nothing repeats the old paper." });
  const recall = (levels[0]!.marks / (sum(() => true) || 1)) * 100;
  if (recall > 50) checks.push({ ok: false, text: `${Math.round(recall)}% of the marks are for remembering. Swap some questions for ones that ask to compare or apply.` });
  return { total: totalOf(paper.parts.map((entry) => entry.part)), units, levels, checks };
}

export interface Marking {
  text: string;
  page: number;
  section: number;
  marks: number;
}
/** The points of an answer with the marks for each, in whole marks. */
export function markingOf({ question, marks }: Pick<Slot, "question" | "marks">): Marking[] {
  if (question.halves) {
    const first = Math.floor(marks / 2);
    return [...markingOf({ question: question.halves[0], marks: first }), ...markingOf({ question: question.halves[1], marks: marks - first })];
  }
  const points = question.points.slice(0, Math.max(1, marks));
  const each = Math.floor(marks / points.length), rest = marks - each * points.length;
  return points.map((p, i) => ({ ...p, marks: each + (i < rest ? 1 : 0) }));
}
/** A question in halves counts for both of its levels. */
export const levelsOf = ({ question, marks }: Slot): [Level, number][] =>
  question.halves ? [[question.halves[0].level, Math.floor(marks / 2)], [question.halves[1].level, marks - Math.floor(marks / 2)]] : [[question.level, marks]];
