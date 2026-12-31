import { useRef } from "react";
import { PATTERNS, totalOf, type Part } from "../core/paper.ts";
import type { Notes, Unit } from "../core/types.ts";
import { timeOf } from "../core/word.ts";
import type { Work } from "./store.ts";

interface Props {
  work: Work;
  units: Unit[];
  busy: string;
  change: (next: Partial<Work>) => void;
  onFiles: (files: File[]) => void;
  onOld: (files: File[]) => void;
  onScan: (index: number) => void;
}
const WEIGHTS = ["Leave out", "Normal", "More"];

export function Side({ work, units, busy, change, onFiles, onOld, onScan }: Props) {
  const more = useRef<HTMLInputElement>(null), old = useRef<HTMLInputElement>(null);
  const setPart = (index: number, next: Partial<Part>): void => change({ pattern: "", parts: work.parts.map((part, i) => (i === index ? fit({ ...part, ...next }) : part)) });
  return (
    <aside className="side" aria-label="Notes and pattern">
      <section>
        <h2>Units</h2>
        <ol className="units">
          {units.map((unit, i) => (
            <li key={i} className={weightOf(work, i) ? "" : "is-out"}>
              <input aria-label={`Name of unit ${i + 1}`} value={work.titles[i] ?? unit.title} onChange={(event) => change({ titles: { ...work.titles, [i]: event.target.value } })} />
              <select aria-label={`Weight of unit ${i + 1}`} value={weightOf(work, i)} onChange={(event) => change({ weights: { ...work.weights, [i]: Number(event.target.value) } })}>
                {WEIGHTS.map((name, value) => <option key={name} value={value}>{name}</option>)}
              </select>
            </li>
          ))}
        </ol>
        {work.files.map((notes, i) => <Scanned key={notes.name + i} notes={notes} busy={busy} onScan={() => onScan(i)} />)}
        <p className="row">
          <button type="button" className="quiet" disabled={Boolean(busy)} onClick={() => more.current?.click()}>Add notes</button>
          <button type="button" className="quiet" disabled={Boolean(busy)} onClick={() => old.current?.click()}>Add an old paper</button>
        </p>
        <input ref={more} type="file" hidden multiple accept=".pdf,.docx,.pptx,.txt,.md" aria-label="Add notes" onChange={(event) => { onFiles([...(event.target.files ?? [])]); event.target.value = ""; }} />
        <input ref={old} type="file" hidden multiple accept=".pdf,.docx,.txt,.md" aria-label="Add an old paper" onChange={(event) => { onOld([...(event.target.files ?? [])]); event.target.value = ""; }} />
        {work.old.map((paper, i) => (
          <p key={paper.name + i} className="old">{paper.name}: {paper.questions.length} old questions to avoid <button type="button" className="link" onClick={() => change({ old: work.old.filter((_, o) => o !== i) })}>Remove</button></p>
        ))}
        {busy && <p role="status">{busy}</p>}
      </section>

      <section>
        <h2>Pattern</h2>
        <select aria-label="Pattern" value={work.pattern} onChange={(event) => {
          const pattern = PATTERNS.find((one) => one.name === event.target.value);
          if (pattern) change({ pattern: pattern.name, parts: pattern.parts, head: { ...work.head, minutes: pattern.minutes, exam: pattern.name.split(",")[0]! } });
        }}>
          {PATTERNS.map((one) => <option key={one.name}>{one.name}</option>)}
          {!work.pattern && <option value="">Your own, {totalOf(work.parts)} marks</option>}
        </select>
        <details>
          <summary>Change the sections</summary>
          {work.parts.map((part, i) => (
            <fieldset key={i} className="part">
              <legend>Section {String.fromCharCode(65 + i)}</legend>
              <input aria-label="Title" value={part.title} onChange={(event) => setPart(i, { title: event.target.value })} />
              <div className="part-numbers">
                <Amount label="Print" value={part.count} most={30} onChange={(count) => setPart(i, { count, attempt: part.attempt === part.count ? count : part.attempt })} />
                <Amount label="Answer" value={part.attempt} most={part.count} onChange={(attempt) => setPart(i, { attempt })} />
                <Amount label="Marks" value={part.marks} most={20} onChange={(marks) => setPart(i, { marks })} />
              </div>
              <label className="tick"><input type="checkbox" checked={Boolean(part.choice)} onChange={(event) => setPart(i, { choice: event.target.checked })} /> Multiple choice</label>
              {work.parts.length > 1 && <button type="button" className="link" onClick={() => change({ pattern: "", parts: work.parts.filter((_, p) => p !== i) })}>Remove section</button>}
            </fieldset>
          ))}
          <p><button type="button" className="quiet" onClick={() => change({ pattern: "", parts: [...work.parts, { title: "Short answers", count: 4, attempt: 4, marks: 5 }] })}>Add a section</button></p>
        </details>
        <Amount label="Minutes" value={work.head.minutes} most={300} step={15} onChange={(minutes) => change({ head: { ...work.head, minutes } })} />
        <p className="small">{totalOf(work.parts)} marks in {timeOf(work.head.minutes)}</p>
        <label className="tick"><input type="checkbox" checked={work.showLevels} onChange={(event) => change({ showLevels: event.target.checked })} /> Print unit and Bloom level beside each question</label>
      </section>
    </aside>
  );
}

export const weightOf = (work: Pick<Work, "weights">, unit: number): number => work.weights[unit] ?? 1;
const fit = (part: Part): Part => ({ ...part, attempt: Math.max(1, Math.min(part.attempt, part.count)), marks: part.choice ? Math.min(part.marks, 2) : part.marks });

function Amount({ label, value, most, step = 1, onChange }: { label: string; value: number; most: number; step?: number; onChange: (value: number) => void }) {
  return <label className="amount">{label}<input type="number" min={1} max={most} step={step} value={value} onChange={(event) => { const next = Math.round(Number(event.target.value)); if (next >= 1) onChange(Math.min(most, next)); }} /></label>;
}

function Scanned({ notes, busy, onScan }: { notes: Notes; busy: string; onScan: () => void }) {
  if (!notes.scanned.length) return null;
  return (
    <p className="scan">{notes.scanned.length} {notes.scanned.length === 1 ? "page" : "pages"} of {notes.name} {notes.scanned.length === 1 ? "is a picture" : "are pictures"}. <button type="button" className="link" disabled={Boolean(busy)} onClick={onScan}>Read them</button> (downloads a text reader once)</p>
  );
}
