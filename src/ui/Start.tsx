import { useEffect, useRef, useState, type DragEvent } from "react";
import report from "../../model/report.json";

/** One sentence of the notes becomes one question, over and over. The pairs are what the program makes of the example. */
const TURNS = [
  { before: "A program is only a file on the disk. ", mark: "A thread is the smallest unit of execution inside a process.", after: " Threads of one process share its code, data and open files.", question: "Differentiate between a process and a thread.", marks: 5, level: "Analyse" },
  { before: "First come first serve scheduling is simple and uses a queue. ", mark: "The convoy effect is a situation in which many short processes wait behind one long process.", after: " The average waiting time is therefore often high.", question: "Define the convoy effect.", marks: 2, level: "Remember" },
  { before: "Prevention is safe, but it often leads to low use of the resources. ", mark: "A deadlock can happen only when these four conditions hold at the same time:", after: " mutual exclusion, hold and wait, no preemption, circular wait.", question: "Explain the necessary conditions for deadlock.", marks: 5, level: "Understand" },
];

interface Props {
  busy: string;
  onFiles: (files: File[]) => void;
  onExample: () => void;
}

export function Start({ busy, onFiles, onExample }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setTurn((now) => (now + 1) % TURNS.length), 5200);
    return () => clearInterval(timer);
  }, []);
  const shown = TURNS[turn]!;
  const scores = Object.values(report) as Record<string, number>[];
  const mean = (key: string): number => Math.round(scores.reduce((sum, one) => sum + one[key]!, 0) / scores.length);
  const drop = (event: DragEvent): void => {
    event.preventDefault();
    setOver(false);
    onFiles([...event.dataTransfer.files]);
  };
  return (
    <main className="start">
      <div className="start-top">
        <div>
          <h1>Your notes, turned into a question paper</h1>
          <p className="lead">Give the notes you teach from. EduDoc finds the topics, sets a balanced paper, and writes the answer key and the lecture plan. Every question shows the lines it came from.</p>
          <div className={`drop${over ? " is-over" : ""}`} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
            <button type="button" className="main" disabled={Boolean(busy)} onClick={() => input.current?.click()}>Choose your notes</button>
            <button type="button" className="quiet" disabled={Boolean(busy)} onClick={onExample}>Try example notes</button>
            <p>{busy || "PDF, Word, PowerPoint or text. Several files are fine."}</p>
            <input ref={input} type="file" hidden multiple accept=".pdf,.docx,.pptx,.txt,.md" aria-label="Choose your notes" onChange={(event) => { onFiles([...(event.target.files ?? [])]); event.target.value = ""; }} />
          </div>
        </div>
        <div className="turn" aria-hidden="true">
          <div className="turn-notes" key={turn}>
            <p>{shown.before}<mark>{shown.mark}</mark>{shown.after}</p>
          </div>
          <div className="turn-paper" key={`q${turn}`}>
            <p className="turn-question"><span>{turn + 1}.</span> {shown.question} <b>({shown.marks})</b></p>
            <p className="turn-level">{shown.level}</p>
          </div>
        </div>
      </div>
      <div className="start-more">
        <section>
          <h2>It checks like a moderator</h2>
          <p>Marks add up, every unit is asked, and recall does not outweigh understanding. Add last year's paper, and it marks questions that were asked before, even in other words.</p>
        </section>
        <section>
          <h2>You have the last word</h2>
          <p>Swap a question, reword it, or write your own. Make a set B that shares nothing with set A. Then save the paper, the key and the plan as Word files.</p>
        </section>
        <section>
          <h2>What the AI is</h2>
          <p>A small model finds the topics. It learned from the glossaries of three open textbooks. On a subject it had never seen, {mean("model")}% of its top picks were in the book's own glossary, against {mean("most frequent")}% for counting words.</p>
          <p>It does not write facts. Answers are lines from your notes, and the notes stay on this device.</p>
        </section>
      </div>
    </main>
  );
}
