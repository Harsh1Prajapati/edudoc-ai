/** Makes questions that the notes can answer, each with its Bloom level, its source and the points of a good answer. */
import { comparedIn, definitionOf, factsIn, isGoodPoint, isProsAndCons, listsIn, type Definition } from "./facts.ts";
import { EXERCISES, sectionsOf } from "./outline.ts";
import { findTerms, type Term } from "./terms.ts";
import { keyOf, sentencesOf } from "./text.ts";
import type { Level, Section, Sentence, Unit } from "./types.ts";
import { likeness, vectorOf, type Words } from "./words.ts";

export type Kind = "choice" | "define" | "fact" | "list" | "note" | "explain" | "steps" | "compare" | "discuss" | "illustrate" | "ready" | "own";
export const LEVELS: Level[] = ["Remember", "Understand", "Apply", "Analyse", "Evaluate", "Create"];

export interface Point {
  text: string;
  page: number;
  section: number;
}
export interface Question {
  id: string;
  kind: Kind;
  text: string;
  level: Level;
  unit: number;
  /** The section it comes from, or -1 for a question that the teacher wrote. */
  section: number;
  /** Two questions with one of these in common ask about the same thing. */
  topics: string[];
  /** Marks for which it makes sense. */
  least: number;
  most: number;
  /** How good it is, from 0 to 1. */
  worth: number;
  options?: string[];
  right?: number;
  points: Point[];
  /** A long question in two halves, a) and b). */
  halves?: [Question, Question];
}

const VERBS: [Level, RegExp][] = [
  ["Create", /^(?:design|develop|construct|create|compose|propose|formulate|plan|write (?:a |an )?(?:program|algorithm|code|query|function))\b/i],
  ["Evaluate", /^(?:evaluate|justify|discuss|assess|criticise|critically|argue|recommend|judge|comment)\b|\bjustify\b/i],
  ["Analyse", /^(?:differentiate|distinguish|compare|contrast|analy[sz]e|examine|classify|derive|prove)\b/i],
  ["Apply", /^(?:calculate|compute|solve|find|draw|apply|show|illustrate|demonstrate|determine|convert|use|sketch|implement|trace|simulate|evaluate the)\b|\bcalculate\b|\bdraw\b/i],
  ["Understand", /^(?:explain|describe|summari[sz]e|write (?:a )?short note|outline|interpret|why|how)\b/i],
  ["Remember", /^(?:define|list|state|name|what|which|who|when|where|mention|give|enlist|write|label)\b/i],
];
/** The Bloom level of a question, by its verb. With several tasks the highest level counts. */
export function levelOf(text: string): Level {
  const found = sentencesOf(text).flatMap((one) => {
    const start = one.replace(/^(?:with (?:a )?(?:neat |suitable )?\w+,? |using [^,]+, )/i, "").trim();
    return VERBS.find(([, verb]) => verb.test(start))?.[0] ?? [];
  });
  return LEVELS.findLast((level) => found.includes(level)) ?? "Understand";
}

const sentence = (text: string): string => text[0]!.toUpperCase() + text.slice(1);
const lowerFirst = (text: string): string => (/^[A-Z][a-z]/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text);
const point = (s: Sentence): Point => ({ text: s.text, page: s.page, section: s.section });

export interface Bank {
  units: Unit[];
  terms: Term[];
  questions: Question[];
}

export function makeBank(units: Unit[], words: Words): Bank {
  const sections = sectionsOf(units);
  const teaching = sections.map((section) => (EXERCISES.test(section.title) ? { ...section, sentences: [] } : section));
  const every = findTerms(teaching, words, Math.min(140, 12 + units.length * 14));
  const questions: Question[] = [];
  const add = (one: Omit<Question, "id" | "unit"> & { unit?: number }): void => void questions.push({ id: `q${questions.length}`, unit: sections[one.section]!.unit, ...one });
  const vectors = new Map<Sentence, Float32Array>();
  const vector = (s: Sentence): Float32Array => vectors.get(s) ?? vectors.set(s, vectorOf(words, s.text)).get(s)!;

  /** The sentences that answer best: they name the term, stand in its section, and mean something close to the question. */
  const pointsOn = (about: string, inside: number[], most = 8): Point[] => {
    const target = vectorOf(words, about), key = keyOf(about);
    return inside.flatMap((index, order) => teaching[index]!.sentences.map((s, place) => ({ s, place, order })))
      .filter(({ s }) => isGoodPoint(s) || (s.item && s.text.length > 8))
      .map(({ s, place, order }) => ({ s, place, order, score: likeness(target, vector(s)) + (keyOf(s.text).includes(key) ? 0.5 : 0) - order * 0.25 - place * 0.02 }))
      .filter(({ score }) => score > 0.2).sort((a, b) => b.score - a.score).slice(0, most)
      .sort((a, b) => a.order - b.order || a.place - b.place).map(({ s }) => point(s));
  };

  const definitions = new Map<string, Definition>();
  for (const term of every) {
    const found = definitionOf(term, teaching);
    if (found) definitions.set(term.key, found);
  }
  // A word such as "prevention" means nothing alone when the notes only explain "deadlock prevention".
  const terms = every.filter((term) => definitions.has(term.key) || !every.some((other) => other !== term && ` ${other.key} `.includes(` ${term.key} `)));
  const defined = terms.filter((term) => definitions.has(term.key));
  const meanings = new Set([...definitions.values()].map(({ sentence: { text } }) => text));
  const meaning = new Map(terms.map((term) => [term.key, vectorOf(words, `${term.text} ${definitions.get(term.key)?.meaning ?? ""}`)]));

  /** With the article the notes use: a process, the time quantum, paging. */
  const named = (term: Term): string => {
    const article = /^(an?|the)\s/i.exec(definitions.get(term.key)?.sentence.text ?? "")?.[1]?.toLowerCase();
    const starts = new RegExp(`^(?:an?|the)\\s+${term.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(definitions.get(term.key)?.sentence.text ?? "");
    return article && starts ? `${article} ${term.text}` : term.text;
  };
  const ideaOf = (term: Term): string => (/^an? /.test(named(term)) ? `the concept of ${named(term)}` : named(term));

  for (const term of terms) {
    const home = term.sections.filter((i) => teaching[i]!.sentences.length);
    if (!home.length) continue;
    const main = home[0]!, definition = definitions.get(term.key), base = { section: definition?.sentence.section ?? main, topics: [term.key] };
    if (definition) {
      const beside = teaching[definition.sentence.section]!.sentences, after = beside[beside.indexOf(definition.sentence) + 1]?.text;
      // More about the term itself, not the definition of a term that contains it.
      const others = pointsOn(term.text, [definition.sentence.section], 4).filter((p) => p.text !== definition.sentence.text && !meanings.has(p.text) && (!/^(?:it|they|this|these|that|those)\b/i.test(p.text) || p.text === after)).slice(0, 2);
      add({ ...base, kind: "define", text: `Define ${named(term)}.`, level: "Remember", least: 1, most: 3, worth: 0.5 + term.weight / 2, points: [point(definition.sentence), ...others] });
      const near = defined.filter((other) => other !== term && !other.key.includes(term.key) && !term.key.includes(other.key))
        .map((other) => ({ other, like: likeness(meaning.get(term.key)!, meaning.get(other.key)!) })).sort((a, b) => b.like - a.like).slice(0, 3);
      const told = new RegExp(`\\b${term.key.split(" ").at(-1)!.replace(/[^\p{L}\p{N}]/gu, "")}`, "i").test(definition.meaning);
      if (near.length === 3 && !told && definition.meaning.length < 200)
        add({ ...base, kind: "choice", text: `Which term means "${definition.meaning}"?`, level: "Remember", least: 1, most: 2, worth: 0.55 + term.weight / 2, options: [term.text, ...near.map(({ other }) => other.text)].map(sentence), right: 0, points: [point(definition.sentence)] });
    }
    const points = pointsOn(term.text, home.slice(0, 3));
    const about = teaching[main]!.sentences.filter((s) => keyOf(s.text).includes(term.key)).length;
    const titled = keyOf(teaching[main]!.title).includes(term.key);
    // A long answer needs a section on the subject, not only a word in passing.
    if (points.length >= 3 && (titled || (definition && about > 1))) {
      add({ ...base, kind: "note", text: `Write a short note on ${named(term)}.`, level: "Understand", least: 4, most: 6, worth: 0.3 + term.weight / 2, points });
      add({ ...base, kind: "explain", text: points.some((p) => /\b(?:for example|for instance|such as|e\.g\.)/i.test(p.text)) ? `Explain ${ideaOf(term)} with a suitable example.` : `Explain ${ideaOf(term)}.`, level: "Understand", least: 3, most: points.length >= 5 ? 15 : 7, worth: 0.4 + term.weight / 2 + (titled ? 0.1 : 0), points });
      if (points.some((p) => /\b(?:for example|for instance)\b/i.test(p.text)))
        add({ ...base, kind: "illustrate", text: `Illustrate ${named(term)} with an example of your own.`, level: "Apply", least: 3, most: 6, worth: 0.35 + term.weight / 2, points });
      if (/\b(?:algorithm|process of|procedure|cycle|scheduling|protocol|method)\b/i.test(`${term.text} ${definition?.meaning ?? ""}`))
        add({ ...base, kind: "steps", text: `Describe how ${named(term)} works.`, level: "Understand", least: 4, most: points.length >= 5 ? 12 : 7, worth: 0.38 + term.weight / 2, points });
    }
  }

  for (const list of listsIn(teaching)) {
    const title = lowerFirst(list.title.replace(/^(?:the|its|these|following|different|various|main)\s+/i, "")), topics = [keyOf(list.title), ...terms.filter((term) => keyOf(list.title).includes(term.key)).map((term) => `${term.key}:list`)];
    const points = list.items.map(point), explained = list.items.filter((s) => s.text.length > 35).length > 2;
    const base = { section: list.section, topics, points };
    if (isProsAndCons(list.title)) {
      add({ ...base, kind: "discuss", text: `Discuss the ${title}.`, level: "Evaluate", least: 4, most: 10, worth: 0.8 });
      continue;
    }
    add({ ...base, kind: "list", text: `List the ${title}.`, level: "Remember", least: 2, most: 4, worth: 0.75 });
    if (explained) add({ ...base, kind: "explain", text: `Explain the ${title}.`, level: "Understand", least: 4, most: Math.min(12, 2 * list.items.length), worth: 0.85 });
    if (/^(?:advantages|benefits|merits|disadvantages|limitations|drawbacks)/i.test(title)) add({ ...base, kind: "discuss", text: `Discuss the ${title} and give your opinion on when they matter most.`, level: "Evaluate", least: 4, most: 8, worth: 0.6 });
  }

  for (const { question, key, why, sentences } of factsIn(teaching, terms))
    add({ kind: "fact", section: sentences[0]!.section, topics: [`fact:${key}`], text: question, level: why ? "Understand" : "Remember", least: why ? 2 : 1, most: why ? 3 : 2, worth: why ? 0.72 : 0.6, points: sentences.map(point) });

  const pairs = comparedIn(teaching, defined);
  defined.forEach((a, i) => defined.slice(i + 1).forEach((b) => {
    const [first, second] = [definitions.get(a.key)!, definitions.get(b.key)!];
    if (a.key.split(" ").length < 3 && b.key.split(" ").length < 3 && (a.key.endsWith(` ${b.key}`) || b.key.endsWith(` ${a.key}`))) return;
    if (sections[first.sentence.section]!.unit !== sections[second.sentence.section]!.unit) return;
    const said = pairs.has(`${a.key}|${b.key}`), like = likeness(meaning.get(a.key)!, meaning.get(b.key)!);
    const sameHead = a.key.split(" ").length > 1 && a.key.split(" ").at(-1) === b.key.split(" ").at(-1);
    const sameKind = first.meaning.split(" ").slice(0, 4).join(" ").toLowerCase() === second.meaning.split(" ").slice(0, 4).join(" ").toLowerCase();
    if (!((sameHead && like > 0.5) || sameKind || (said && like > 0.45)) || like > 0.97) return;
    const extra = [a, b].flatMap((term) => pointsOn(term.text, term.sections.slice(0, 2), 4)).filter((p, k, all) => all.findIndex((q) => q.text === p.text) === k);
    const points = [point(first.sentence), point(second.sentence), ...extra.filter((p) => p.text !== first.sentence.text && p.text !== second.sentence.text)].slice(0, 8);
    add({ kind: "compare", section: second.sentence.section, topics: [a.key, b.key], text: `Differentiate between ${named(a)} and ${named(b)}.`, level: "Analyse", least: 3, most: points.length > 5 ? 10 : 6, worth: Math.min(1, 0.35 + (a.weight + b.weight) / 4 + (said ? 0.25 : 0) + (sameHead ? 0.05 : 0) + (sameKind ? 0.15 : 0)), points });
  }));

  sections.forEach((section, index) => {
    if (!EXERCISES.test(section.title)) return;
    for (const { text, marks, page } of readQuestions(section)) {
      const target = vectorOf(words, text);
      const nearest = teaching.flatMap((other, i) => other.sentences.map((s) => ({ s, i, like: likeness(target, vector(s)) }))).filter(({ s }) => isGoodPoint(s)).sort((a, b) => b.like - a.like).slice(0, 3);
      // Questions for all units often stand together at the end, so each goes to the unit it is about.
      add({ kind: "ready", section: index, unit: nearest[0] ? sections[nearest[0].i]!.unit : section.unit, topics: [keyOf(text).slice(0, 60)], text, level: levelOf(text), least: marks ?? 2, most: marks ?? 10, worth: 0.9, points: nearest.filter(({ like }) => like > 0.45).map(({ s }) => ({ ...point(s), page: s.page || page })) });
    }
  });
  return { units, terms, questions: [...questions, ...halvesOf(questions)] };
}

/** Joins two questions of one unit to a long one, the way most papers do. */
function halvesOf(questions: Question[]): Question[] {
  const joined: Question[] = [];
  for (const unit of new Set(questions.map((q) => q.unit))) {
    const good = questions.filter((q) => q.unit === unit && q.least <= 5 && q.most >= 5 && q.kind !== "note").sort((a, b) => b.worth - a.worth).slice(0, 14);
    good.forEach((a, i) => good.slice(i + 1).forEach((b) => {
      if (a.level === b.level || a.topics.some((topic) => b.topics.includes(topic))) return;
      const [first, second] = LEVELS.indexOf(a.level) <= LEVELS.indexOf(b.level) ? [a, b] : [b, a];
      joined.push({ id: `${first.id}+${second.id}`, kind: "explain", text: `${first.text}\n${second.text}`, level: second.level, unit, section: first.section, topics: [...first.topics, ...second.topics],
        least: 8, most: 12, worth: (a.worth + b.worth) / 2 - 0.05, points: [...first.points.slice(0, 5), ...second.points.slice(0, 5)], halves: [first, second] });
    }));
  }
  return joined;
}

const ASKS = /^(?:define|explain|describe|state|list|write|what|why|how|which|who|when|where|discuss|differentiate|distinguish|compare|calculate|compute|solve|find|draw|derive|prove|show|give|name|mention|illustrate|justify|evaluate|analy[sz]e|design|develop|construct|classify|enlist|outline|determine|convert|is|are|can|does|do)\b/i;
const TASK = /^(?:calculate|compute|find|draw|determine|solve|show|prove|derive|explain|justify|write|design)\b/i;
const NUMBER = /^\s*(?:q(?:uestion)?\s*\.?\s*\d{1,2}\b|(?:q(?:uestion)?|\(?\d{1,2}|\(?[a-h]|\(?[ivx]{1,4})\s*[.):-])\s*[.):-]?\s*/i;

/** Questions that are written out in a text, one per paragraph, with their marks if they are given. */
export function readQuestions(section: Pick<Section, "sentences">): { text: string; marks?: number; page: number }[] {
  const paragraphs: { text: string; page: number }[] = [];
  for (const { text, page, first } of section.sentences) {
    if (first || !paragraphs.length) paragraphs.push({ text, page });
    else paragraphs.at(-1)!.text += " " + text;
  }
  return paragraphs.flatMap(({ text: raw, page }) => {
    let text = raw;
    while (NUMBER.test(text)) text = text.replace(NUMBER, "");
    const marks = /[[(]\s*(?:marks?\s*:?\s*)?(\d{1,2})\s*(?:marks?|m)?\s*[\])]\s*$/i.exec(text);
    text = (marks ? text.slice(0, marks.index) : text).trim();
    const asks = ASKS.test(text) || sentencesOf(text).some((one) => /\?$/.test(one) || TASK.test(one));
    return asks && text.length > 12 && text.length < 600 ? [{ text: sentence(text), page, ...(marks && { marks: Number(marks[1]) }) }] : [];
  });
}

/** Questions of an old paper, so that they are not asked again. */
export const questionsOfPaper = (blocks: { text: string; page: number }[]): string[] =>
  readQuestions({ sentences: blocks.flatMap((block) => sentencesOf(block.text).map((text, i) => ({ text, page: block.page, section: 0, item: true, first: i === 0 }))) }).map((q) => q.text).filter((text) => !/^(?:attempt|answer|solve) (?:all|any|the following)/i.test(text));
