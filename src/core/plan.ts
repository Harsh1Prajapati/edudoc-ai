/** Spreads the notes over the lectures of a term. Longer sections get more time. */
import { EXERCISES } from "./outline.ts";
import type { Unit } from "./types.ts";

export interface Lecture {
  number: number;
  /** Year-month-day, or empty without a start date. */
  date: string;
  unit: number;
  topics: string[];
  pages: [number, number];
  file: number;
}
export interface Calendar {
  /** Number of lectures. */
  lectures: number;
  /** First day, as year-month-day. */
  start: string;
  /** Days of the week with a lecture, 0 for Sunday. */
  days: number[];
  /** Days without lectures, as year-month-day. */
  holidays: string[];
}

export function datesOf({ lectures, start, days, holidays }: Calendar): string[] {
  const dates: string[] = [];
  if (!start || !days.length) return dates;
  const day = new Date(`${start}T00:00:00Z`);
  for (let i = 0; i < 1500 && dates.length < lectures && !Number.isNaN(day.getTime()); i++) {
    const iso = day.toISOString().slice(0, 10);
    if (days.includes(day.getUTCDay()) && !holidays.includes(iso)) dates.push(iso);
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return dates;
}

export function planLectures(units: Unit[], weights: number[], calendar: Calendar): Lecture[] {
  const parts = units.flatMap((unit, u) => (weights[u] === 0 ? [] : unit.sections.filter((section) => !EXERCISES.test(section.title)).map((section) => (
    { unit: u, file: unit.file, title: section.title, size: 200 + section.sentences.reduce((sum, s) => sum + s.text.length, 0), from: section.page, to: section.sentences.at(-1)?.page ?? section.page }))));
  const count = Math.max(0, Math.min(calendar.lectures, 200));
  if (!parts.length || !count) return [];
  const dates = datesOf(calendar), whole = parts.reduce((sum, part) => sum + part.size, 0);
  const lectures: Lecture[] = Array.from({ length: count }, (_, i) => ({ number: i + 1, date: dates[i] ?? "", unit: 0, topics: [], pages: [0, 0], file: 0 }));
  const put = (lecture: Lecture, part: (typeof parts)[number], title: string): void => {
    if (!lecture.topics.length) Object.assign(lecture, { unit: part.unit, file: part.file, pages: [part.from, part.to] });
    else if (lecture.file === part.file) lecture.pages = [Math.min(lecture.pages[0], part.from), Math.max(lecture.pages[1], part.to)];
    lecture.topics.push(title);
  };
  let done = 0;
  for (const part of parts) {
    // A section belongs to the lecture in which its middle falls, and a long one to all lectures it covers.
    const begin = (done / whole) * count, end = ((done + part.size) / whole) * count;
    const covered = lectures.filter((_, i) => Math.min(end, i + 1) - Math.max(begin, i) > 0.5);
    if (covered.length) covered.forEach((lecture, i) => put(lecture, part, i ? `${part.title} (continued)` : part.title));
    else put(lectures[Math.min(count - 1, Math.floor((begin + end) / 2))]!, part, part.title);
    done += part.size;
  }
  // No lecture stays empty: it goes on with the one before.
  lectures.forEach((lecture, i) => {
    if (!lecture.topics.length && lectures[i - 1]) Object.assign(lecture, { ...lectures[i - 1]!, number: lecture.number, date: lecture.date, topics: [`${lectures[i - 1]!.topics.at(-1)!.replace(/ \(continued\)$/, "")} (continued)`] });
  });
  return lectures;
}
