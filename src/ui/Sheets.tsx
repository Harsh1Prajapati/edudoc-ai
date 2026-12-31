import type { ReactNode } from "react";
import { markingOf, totalOf, type Check, type Paper, type Slot } from "../core/paper.ts";
import type { Lecture } from "../core/plan.ts";
import type { Unit } from "../core/types.ts";
import { dayOf, instructionOf, letterOf, linesOf, timeOf, type Heading, type Place } from "../core/word.ts";

const setName = (sets: number, at: number): string => (sets > 1 ? `Set ${String.fromCharCode(65 + at)}` : "");

function Head({ head, marks, set, onChange, title }: { head: Heading; marks: number; set: string; title?: string; onChange?: (next: Partial<Heading>) => void }) {
  const field = (key: "college" | "exam" | "course" | "code", hint: string): ReactNode => onChange
    ? <input className={`head-${key}`} aria-label={hint} placeholder={hint} value={head[key]} size={Math.max(8, (head[key] || hint).length)} onChange={(event) => onChange({ [key]: event.target.value })} />
    : head[key] && <span className={`head-${key}`}>{head[key]}{key === "exam" && title}</span>;
  return (
    <header className="sheet-head">
      <p>{field("college", "Name of the college")}</p>
      <p>{field("exam", "Name of the exam")}{set && <b>{set}</b>}</p>
      <p>{field("course", "Subject")}{field("code", "Code")}</p>
      {marks > 0 && <p className="sheet-line"><span>Time: {timeOf(head.minutes)}</span><span>Maximum marks: {marks}</span></p>}
      {marks > 0 && !title && <p className="sheet-line"><label>Date: {onChange ? <input type="date" value={head.date} onChange={(event) => onChange({ date: event.target.value })} /> : dayOf(head.date)}</label><span>Roll no. ____________</span></p>}
    </header>
  );
}

interface PaperProps {
  paper: Paper;
  head: Heading;
  units: Unit[];
  sets: number;
  at: number;
  checks: Check[];
  picked: string;
  showLevels: boolean;
  onPick: (key: string) => void;
  onHead: (next: Partial<Heading>) => void;
  onWrite: (part: number) => void;
}

export function PaperSheet({ paper, head, units, sets, at, checks, picked, showLevels, onPick, onHead, onWrite }: PaperProps) {
  return (
    <article className="sheet">
      <Head head={head} marks={totalOf(paper.parts.map((p) => p.part))} set={setName(sets, at)} onChange={onHead} />
      {paper.parts.map(({ part, slots }, p) => (
        <section key={p}>
          <h3>Section {String.fromCharCode(65 + p)}: {part.title}. <i>{instructionOf(part)}</i></h3>
          <ol className="questions">
            {slots.map(({ question, marks }, s) => {
              const key = `${p}.${s}`, remark = checks.find((check) => !check.ok && check.part === p && check.slot === s);
              return (
                <li key={key} className={`${picked === key ? "is-picked" : ""}${remark ? " is-marked" : ""}`}>
                  <button type="button" aria-pressed={picked === key} onClick={() => onPick(picked === key ? "" : key)}>
                    <span className="q-text">
                      {linesOf(question.text || "Write your question in the panel.", marks, Boolean(question.halves)).map((line, i) => <span key={i} className="q-line">{line}</span>)}
                      {question.options && <span className="q-options">{question.options.map((option, o) => <span key={o}>{letterOf(o)}) {option}</span>)}</span>}
                    </span>
                    {showLevels && <span className="q-level">{units[question.unit] ? `Unit ${question.unit + 1}, ` : ""}{question.level}</span>}
                    <span className="q-marks">{marks}</span>
                  </button>
                  {remark && <span className="remark">{/asked before/.test(remark.text) ? "asked before" : "asked twice"}</span>}
                </li>
              );
            })}
          </ol>
          {slots.length < part.count && <p className="write"><button type="button" className="link" onClick={() => onWrite(p)}>Write a question here</button> ({part.count - slots.length} missing)</p>}
        </section>
      ))}
    </article>
  );
}

export function KeySheet({ paper, head, sets, at, place }: { paper: Paper; head: Heading; sets: number; at: number; place: Place }) {
  return (
    <article className="sheet">
      <Head head={head} marks={totalOf(paper.parts.map((p) => p.part))} set={setName(sets, at)} title=": answer key" />
      {paper.parts.map(({ part, slots }, p) => (
        <section key={p}>
          <h3>Section {String.fromCharCode(65 + p)}: {part.title}</h3>
          <ol className="answers">{slots.map((slot, s) => <li key={s}><Answer slot={slot} place={place} /></li>)}</ol>
        </section>
      ))}
    </article>
  );
}

function Answer({ slot, place }: { slot: Slot; place: Place }) {
  const { question, marks } = slot;
  if (question.options) return <><p className="a-question">{question.text} ({marks})</p><p>{letterOf(question.right!)}) {question.options[question.right!]}</p></>;
  return (
    <>
      <p className="a-question">{question.text.replace("\n", " ")} ({marks})</p>
      {question.points.length ? (
        <ul>{markingOf(slot).map((one, i, all) => {
          const from = place(one.section, one.page), next = all[i + 1];
          return <li key={i}><span>{one.text} {(!next || place(next.section, next.page) !== from) && <small>{from}</small>}</span><b>{one.marks}</b></li>;
        })}</ul>
      ) : <p><i>The notes hold no answer for this question.</i></p>}
    </>
  );
}

export function PlanSheet({ plan, head, units, where }: { plan: Lecture[]; head: Heading; units: Unit[]; where: (lecture: Lecture) => string }) {
  const paged = plan.some(where);
  return (
    <article className="sheet">
      <Head head={{ ...head, exam: "Lecture plan" }} marks={0} set="" />
      {!plan.length ? <p>Choose at least one unit and one lecture.</p> : (
        <div className="scroll"><table className="plan">
          <thead><tr><th scope="col">No.</th>{plan[0]!.date && <th scope="col">Date</th>}<th scope="col">Unit</th><th scope="col">Topics</th>{paged && <th scope="col">Notes</th>}</tr></thead>
          <tbody>
            {plan.map((one, i) => (
              <tr key={one.number}>
                <td>{one.number}</td>{plan[0]!.date && <td className="when">{dayOf(one.date)}</td>}
                <td>{one.unit === plan[i - 1]?.unit ? "" : units[one.unit]!.title}</td>
                <td>{one.topics.join("; ")}</td>
                {paged && <td className="when">{where(one)}</td>}
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </article>
  );
}
