import { LEVELS } from "../core/questions.ts";
import type { Review, Slot } from "../core/paper.ts";
import type { Level, Section, Unit } from "../core/types.ts";
import type { Place } from "../core/word.ts";

/** What a moderator would write about the whole paper. */
export function Balance({ review, units, asked }: { review: Review; units: Unit[]; asked: number }) {
  const row = (name: string, marks: number) => (
    <li key={name}><span>{name}</span><i style={{ width: `${(marks / Math.max(1, asked)) * 100}%` }} /><b>{marks}</b></li>
  );
  return (
    <>
      <h2>Check</h2>
      <ul className="checks">
        {review.checks.map((check, i) => <li key={i} className={check.ok ? "is-ok" : "is-wrong"}>{check.text}</li>)}
      </ul>
      <h2>Marks by unit</h2>
      <ul className="balance">{review.units.map(({ unit, marks }) => row(units[unit]!.title, marks))}</ul>
      <h2>Marks by Bloom level</h2>
      <ul className="balance">{review.levels.filter(({ level, marks }) => marks || level !== "Create").map(({ level, marks }) => row(level, marks))}</ul>
      <p className="small">Counted over all printed questions, {asked} marks.</p>
    </>
  );
}

interface Props {
  slot: Slot;
  sections: Section[];
  place: Place;
  canSwap: boolean;
  onSwap: () => void;
  onText: (text: string) => void;
  onLevel: (level: Level) => void;
  onMove: (by: number) => void;
  onRemove: () => void;
  onClose: () => void;
}

/** The chosen question, and the lines of the notes behind it, marked as with a highlighter. */
export function Source({ slot, sections, place, canSwap, onSwap, onText, onLevel, onMove, onRemove, onClose }: Props) {
  const { question } = slot;
  const used = new Set(question.points.map((point) => point.text));
  const shown = [...new Set(question.points.map((point) => point.section))].slice(0, 4);
  return (
    <>
      <div className="panel-head"><h2>This question</h2><button type="button" className="link" onClick={onClose}>Close</button></div>
      <textarea aria-label="Text of the question" rows={question.halves ? 5 : 3} value={question.text} onChange={(event) => onText(event.target.value)} />
      <p className="row">
        <button type="button" className="main" disabled={!canSwap} onClick={onSwap}>Swap question</button>
        <button type="button" className="quiet" aria-label="Move up" onClick={() => onMove(-1)}>↑</button>
        <button type="button" className="quiet" aria-label="Move down" onClick={() => onMove(1)}>↓</button>
        <button type="button" className="quiet" onClick={onRemove}>Remove</button>
      </p>
      {!question.halves && (
        <label className="level">Bloom level
          <select value={question.level} onChange={(event) => onLevel(event.target.value as Level)}>{LEVELS.map((level) => <option key={level}>{level}</option>)}</select>
        </label>
      )}
      {shown.length > 0 ? <h2>From your notes</h2> : <p className="small">You wrote this question, so the notes have no lines for it.</p>}
      {shown.map((index) => {
        const section = sections[index]!;
        const list = section.sentences, first = Math.max(0, list.findIndex((s) => used.has(s.text)) - 1), last = list.findLastIndex((s) => used.has(s.text)) + 2;
        return (
          <blockquote key={index}>
            <p className="quote-title">{section.title}{place(index, section.page) !== section.title && <small>{place(index, section.page)}</small>}</p>
            <p>{first > 0 && "… "}{list.slice(first, last).map((s, i) => <span key={i}>{used.has(s.text) ? <mark>{s.text}</mark> : s.text} </span>)}{last < list.length && "…"}</p>
          </blockquote>
        );
      })}
    </>
  );
}
