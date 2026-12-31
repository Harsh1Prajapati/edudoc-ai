import { useEffect, useMemo, useRef, useState } from "react";
import { outlineOf, sectionsOf } from "../core/outline.ts";
import { PATTERNS, review, Setter, type Choice, type Paper, type Slot } from "../core/paper.ts";
import { planLectures, type Lecture } from "../core/plan.ts";
import { levelOf, questionsOfPaper, type Bank, type Question } from "../core/questions.ts";
import { readNotes, readPlain } from "../core/read.ts";
import { FileError, type Notes, type Unit } from "../core/types.ts";
import type { Words } from "../core/words.ts";
import { keyFile, paperFile, planFile, type Place } from "../core/word.ts";
import sampleNotes from "../sample/operating-systems.md?raw";
import samplePaper from "../sample/last-year-paper.md?raw";
import { loadWords, openPdf, readScanned } from "./load.ts";
import { Balance, Source } from "./Panel.tsx";
import { KeySheet, PaperSheet, PlanSheet } from "./Sheets.tsx";
import { Side, weightOf } from "./Side.tsx";
import { Start } from "./Start.tsx";
import { clearWork, loadWork, saveWork, type Work } from "./store.ts";

const FRESH: Work = {
  files: [], old: [], titles: {}, weights: {}, parts: PATTERNS[1]!.parts, pattern: PATTERNS[1]!.name, showLevels: false, papers: [], made: "", touched: false, seed: 1, example: false,
  head: { college: "", course: "", code: "", exam: "Mid semester", date: "", minutes: 90 },
  calendar: { lectures: 12, start: "", days: [1, 2, 3, 4, 5], holidays: [] },
};
type View = "paper" | "key" | "plan";
const VIEWS: Record<View, string> = { paper: "Question paper", key: "Answer key", plan: "Lecture plan" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Files stay in memory only as long as scanned pages may still have to be read. */
const originals = new Map<string, ArrayBuffer>();

export function App() {
  const [work, setWork] = useState<Work>(FRESH);
  const [bank, setBank] = useState<{ bank: Bank; units: Unit[] }>();
  const [words, setWords] = useState<Words>();
  const [view, setView] = useState<View>("paper");
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState("");
  const [busy, setBusy] = useState("Opening…");
  const [note, setNote] = useState("");
  const seen = useRef(new Map<string, string[]>());

  const change = (next: Partial<Work>): void => setWork((now) => ({ ...now, ...next }));

  useEffect(() => {
    void loadWork().then((saved) => {
      if (saved?.files.length) setWork({ ...FRESH, ...saved });
      setBusy("");
    });
  }, []);
  useEffect(() => {
    if (!work.files.length) return;
    const timer = setTimeout(() => void saveWork(work), 400);
    return () => clearTimeout(timer);
  }, [work]);

  const plain = useMemo(() => outlineOf(work.files), [work.files]);
  const units = useMemo(() => plain.map((unit, i) => ({ ...unit, title: work.titles[i]?.trim() || unit.title })), [plain, work.titles]);
  const sections = useMemo(() => sectionsOf(units), [units]);

  useEffect(() => {
    if (!plain.length) return;
    let current = true;
    const worker = new Worker(new URL("./bank.worker.ts", import.meta.url), { type: "module" });
    const fail = (): void => {
      if (!current) return;
      setBusy("");
      setNote("The word list could not be loaded. Check the connection and open the page again.");
    };
    worker.onmessage = ({ data }: MessageEvent<{ bank?: Bank }>) => {
      if (!data.bank) return fail();
      const found = data.bank;
      loadWords(document.baseURI).then((list) => {
        if (!current) return;
        setWords(list);
        setBank({ bank: found, units: plain });
        setBusy("");
      }, fail);
    };
    worker.onerror = fail;
    worker.postMessage({ units: plain, base: document.baseURI });
    return () => {
      current = false;
      worker.terminate();
    };
  }, [plain]);

  const ready = bank?.units === plain && words ? bank.bank : undefined;
  const setter = useMemo(() => ready && words && new Setter({ ...ready, units }, words), [ready, units, words]);
  const choice = useMemo((): Choice => ({ weights: units.map((_, i) => weightOf(work, i)), old: work.old.flatMap((paper) => paper.questions), seed: work.seed }), [units, work]);
  const settings = JSON.stringify([work.parts, choice.weights, choice.old, work.files.map((file) => [file.name, file.blocks.length])]);

  const make = (seed = work.seed): void => {
    if (!setter) return;
    seen.current.clear();
    setPicked("");
    setAt(0);
    change({ papers: [setter.make(work.parts, { ...choice, seed })], made: settings, touched: false, seed });
  };
  // A paper that nobody has worked on follows the settings. One with changes by hand waits for a click.
  const stale = work.made !== settings;
  if (setter && stale && !work.touched && work.files.length) make();

  const paper = work.papers[at] ?? work.papers[0];
  const checked = useMemo(() => (setter && paper ? review(paper, setter, choice) : undefined), [setter, paper, choice]);
  const plan = useMemo(() => planLectures(units, choice.weights, work.calendar), [units, choice.weights, work.calendar]);
  const where = ({ file, pages: [from, to] }: Lecture): string => {
    const notes = work.files[file];
    return !notes || notes.pages < 2 ? "" : `${notes.pageWord} ${from}${to > from ? `–${to}` : ""}`;
  };
  const place: Place = (section, page) => {
    const one = sections[section], notes = one && work.files[units[one.unit]!.file];
    return !one || !notes ? "" : notes.pages > 1 ? `${work.files.length > 1 ? `${notes.name}, ` : ""}${notes.pageWord} ${page}` : one.title;
  };

  async function takeNotes(list: File[]): Promise<void> {
    if (!list.length) return;
    setNote("");
    const found: Notes[] = [], problems: string[] = [];
    for (const file of list) {
      setBusy(`Reading ${file.name}…`);
      try {
        const data = await file.arrayBuffer(), notes = await readNotes(file.name, data, openPdf);
        if (notes.scanned.length) originals.set(file.name, data);
        found.push(notes);
      } catch (error) {
        problems.push(error instanceof FileError ? error.message : `${file.name} could not be read.`);
      }
    }
    setNote(problems.join(" "));
    if (!found.length) return setBusy("");
    const before = work.example ? [] : work.files;
    const files = [...before.filter((old) => !found.some((notes) => notes.name === old.name)), ...found];
    if (!hasSentences(files)) {
      setBusy("");
      const scan = found.find((notes) => notes.scanned.length);
      if (scan) return scanned(files, files.indexOf(scan));
      return setNote("No sentences were found in these notes. EduDoc needs notes with full sentences, not only pictures or headings.");
    }
    setBusy("Finding topics…");
    setWork((now) => ({ ...(now.example ? FRESH : now), files, example: false, head: now.example || !now.head.course ? { ...FRESH.head } : now.head }));
  }

  async function takeOld(list: File[]): Promise<void> {
    const found: Work["old"] = [], problems: string[] = [];
    for (const file of list) {
      try {
        const questions = questionsOfPaper((await readNotes(file.name, await file.arrayBuffer(), openPdf)).blocks);
        if (questions.length) found.push({ name: file.name, questions });
        else problems.push(`No questions were found in ${file.name}.`);
      } catch (error) {
        problems.push(error instanceof FileError ? error.message : `${file.name} could not be read.`);
      }
    }
    setNote(problems.join(" "));
    if (found.length) change({ old: [...work.old, ...found] });
  }

  /** Reads the pages of a file that are only pictures. */
  async function scanned(files: Notes[], index: number): Promise<void> {
    const notes = files[index]!, data = originals.get(notes.name);
    if (!data) return setNote(`Choose ${notes.name} again to read its scanned pages.`);
    const total = notes.scanned.length;
    setBusy(`Reading page 1 of ${total} from the pictures…`);
    try {
      const pages = await readScanned(data, notes.scanned, (done) => setBusy(done < total ? `Reading page ${done + 1} of ${total} from the pictures…` : "Finding topics…"));
      const blocks = [...notes.blocks, ...pages.flatMap(({ page, text }) => readPlain(text).map((block) => ({ ...block, page })))].sort((a, b) => a.page - b.page);
      const next = files.map((one, i) => (i === index ? { ...notes, blocks, scanned: [] } : one));
      if (!hasSentences(next)) throw new FileError(`No readable text was found on the pictures in ${notes.name}.`);
      originals.delete(notes.name);
      change({ files: next, example: false });
    } catch (error) {
      setBusy("");
      setNote(error instanceof FileError ? error.message : "The text reader could not be loaded. Check the connection and try again.");
    }
  }

  function example(): void {
    setBusy("Finding topics…");
    setWork({ ...FRESH, example: true, files: [{ name: "operating-systems.md", pages: 1, pageWord: "page", scanned: [], blocks: readPlain(sampleNotes) }],
      old: [{ name: "Last year's paper", questions: questionsOfPaper(readPlain(samplePaper)) }], head: { ...FRESH.head, course: "Operating Systems" } });
  }
  function startAgain(): void {
    void clearWork();
    originals.clear();
    setWork(FRESH);
    setPicked("");
    setView("paper");
    setNote("");
  }

  // On a phone the panel covers the lower part of the page, so the chosen question moves to the top.
  useEffect(() => {
    if (picked && matchMedia("(max-width: 56rem)").matches) document.querySelector(".is-picked")?.scrollIntoView({ block: "start" });
  }, [picked]);

  const [p, s] = picked.split(".").map(Number) as [number, number];
  const slot = picked ? paper?.parts[p]?.slots[s] : undefined;
  const setSlots = (part: number, edit: (slots: Slot[]) => Slot[]): void => {
    if (!paper) return;
    const next: Paper = { parts: paper.parts.map((entry, i) => (i === part ? { ...entry, slots: edit(entry.slots) } : entry)) };
    change({ papers: work.papers.map((one) => (one === paper ? next : one)), touched: true });
  };
  const edit = (question: Partial<Question>): void => setSlots(p, (slots) => slots.map((one, i) => (i === s ? { ...one, edited: true, question: { ...one.question, ...question } } : one)));
  const without = work.papers.filter((one) => one !== paper).flatMap(idsOf);

  function swap(): void {
    if (!setter || !paper || !slot) return;
    const past = [...(seen.current.get(picked) ?? []), slot.question.id];
    const question = setter.swap(paper, p, s, { ...choice, without }, past) ?? setter.swap(paper, p, s, { ...choice, without }, []);
    seen.current.set(picked, past);
    if (question) setSlots(p, (slots) => slots.map((one, i) => (i === s ? { question, marks: one.marks } : one)));
  }
  function move(by: number): void {
    const to = s + by;
    if (!paper || to < 0 || to >= paper.parts[p]!.slots.length) return;
    setSlots(p, (slots) => slots.map((one, i) => (i === s ? slots[to]! : i === to ? slots[s]! : one)));
    setPicked(`${p}.${to}`);
  }
  function write(part: number): void {
    const { marks } = paper!.parts[part]!.part;
    const question: Question = { id: `own-${work.seed}-${part}-${paper!.parts[part]!.slots.length}`, kind: "own", text: "", level: "Understand", unit: -1, section: -1, topics: [], least: marks, most: marks, worth: 0, points: [] };
    setPicked(`${part}.${paper!.parts[part]!.slots.length}`);
    setSlots(part, (slots) => [...slots, { question, marks, edited: true }]);
  }
  function addSet(): void {
    if (!setter) return;
    const seed = work.seed + work.papers.length * 1000;
    change({ papers: [...work.papers, setter.make(work.parts, { ...choice, seed, without: work.papers.flatMap(idsOf) })] });
    setAt(work.papers.length);
    setPicked("");
  }

  async function save(): Promise<void> {
    if (!paper) return;
    const docx = await import("docx");
    const set = work.papers.length > 1 && view !== "plan" ? String.fromCharCode(65 + at) : "";
    const file = view === "paper" ? paperFile(docx, paper, work.head, set, work.showLevels, units) : view === "key" ? keyFile(docx, paper, work.head, set, place) : planFile(docx, plan, work.head, units, where);
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(await docx.Packer.toBlob(file)), download: `${[work.head.course || "EduDoc", VIEWS[view], set && `set ${set}`].filter(Boolean).join(" ")}.docx` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }

  const top = (
    <header className="top">
      <p className="logo"><svg viewBox="0 0 30 30" aria-hidden="true"><path d="M5 3h15l5 5v19H5z" /><path className="stroke" d="M9 17h12" /><path className="line" d="M9 11h7M9 23h9" /></svg>EduDoc AI</p>
      {paper && (
        <p className="row">
          <button type="button" className="main" onClick={() => void save()}>Save as Word</button>
          <button type="button" className="quiet" onClick={() => print()}>Print</button>
          <button type="button" className="quiet" onClick={startAgain}>Start again</button>
        </p>
      )}
    </header>
  );
  const foot = <footer><p>Made by <a href="https://harsh-prajapati-hp.vercel.app">Harsh Prajapati</a></p><p><a href="https://github.com/Harsh1Prajapati/edudoc-ai">Source code</a></p></footer>;

  if (!paper || !checked) return <>{top}{note && <p className="note" role="alert">{note}</p>}<Start busy={busy} onFiles={(list) => void takeNotes(list)} onExample={example} />{foot}</>;

  return (
    <>
      {top}
      {work.example && <p className="note">These are example notes on operating systems, with an old paper to avoid. <button type="button" className="link" onClick={startAgain}>Use your own notes</button></p>}
      {note && <p className="note" role="alert">{note}</p>}
      <div className="desk">
        <Side work={work} units={plain} busy={busy} change={change} onFiles={(list) => void takeNotes(list)} onOld={(list) => void takeOld(list)} onScan={(index) => void scanned(work.files, index)} />
        <main>
          <div className="bar">
            <nav aria-label="Documents">{(Object.keys(VIEWS) as View[]).map((one) => <button key={one} type="button" aria-pressed={view === one} onClick={() => { setView(one); setPicked(""); }}>{VIEWS[one]}</button>)}</nav>
            {view !== "plan" && (
              <p className="row sets">
                {work.papers.length > 1 && work.papers.map((_, i) => <button key={i} type="button" className="quiet" aria-pressed={i === at} onClick={() => { setAt(i); setPicked(""); }}>Set {String.fromCharCode(65 + i)}</button>)}
                {work.papers.length < 4 && <button type="button" className="quiet" onClick={addSet}>Add set {String.fromCharCode(65 + work.papers.length)}</button>}
                <button type="button" className="quiet" onClick={() => make(work.seed + 1)}>New paper</button>
              </p>
            )}
          </div>
          {stale && work.touched && <p className="note">The notes or the pattern changed after you worked on this paper. <button type="button" className="link" onClick={() => make()}>Make it again</button> (your changes are lost)</p>}
          {view === "paper" && <PaperSheet paper={paper} head={work.head} units={units} sets={work.papers.length} at={at} checks={checked.checks} picked={picked} showLevels={work.showLevels} onPick={setPicked} onHead={(head) => change({ head: { ...work.head, ...head } })} onWrite={write} />}
          {view === "key" && <KeySheet paper={paper} head={work.head} sets={work.papers.length} at={at} place={place} />}
          {view === "plan" && (
            <>
              <div className="calendar">
                <label>Lectures<input type="number" min={1} max={200} value={work.calendar.lectures} onChange={(event) => { const lectures = Math.round(Number(event.target.value)); if (lectures >= 1) change({ calendar: { ...work.calendar, lectures: Math.min(200, lectures) } }); }} /></label>
                <label>First day<input type="date" value={work.calendar.start} onChange={(event) => change({ calendar: { ...work.calendar, start: event.target.value } })} /></label>
                <div role="group" aria-label="Days with a lecture">{DAYS.map((day, d) => <button key={day} type="button" aria-pressed={work.calendar.days.includes(d)} onClick={() => change({ calendar: { ...work.calendar, days: work.calendar.days.includes(d) ? work.calendar.days.filter((x) => x !== d) : [...work.calendar.days, d] } })}>{day}</button>)}</div>
                <label>Add a holiday<input type="date" value="" onChange={(event) => { if (event.target.value) change({ calendar: { ...work.calendar, holidays: [...new Set([...work.calendar.holidays, event.target.value])].sort() } }); }} /></label>
                {work.calendar.holidays.map((day) => <button key={day} type="button" className="link" onClick={() => change({ calendar: { ...work.calendar, holidays: work.calendar.holidays.filter((x) => x !== day) } })}>Remove {day.split("-").reverse().join("/")}</button>)}
              </div>
              <PlanSheet plan={plan} head={work.head} units={units} where={where} />
            </>
          )}
        </main>
        <aside className={`panel${slot ? " is-open" : ""}`} aria-label={slot ? "Chosen question" : "Check"}>
          {slot && view === "paper"
            ? <Source slot={slot} sections={sections} place={place} canSwap={Boolean(setter)} onSwap={swap} onText={(text) => edit(slot.question.kind === "own" ? { text, level: levelOf(text) } : { text })} onLevel={(level) => edit({ level })} onMove={move} onRemove={() => { setSlots(p, (slots) => slots.filter((_, i) => i !== s)); setPicked(""); }} onClose={() => setPicked("")} />
            : <Balance review={checked} units={units} asked={paper.parts.flatMap((one) => one.slots).reduce((sum, one) => sum + one.marks, 0)} />}
        </aside>
      </div>
      {foot}
    </>
  );
}

const hasSentences = (files: Notes[]): boolean => sectionsOf(outlineOf(files)).flatMap((section) => section.sentences).filter((s) => s.text.split(" ").length > 4).length > 2;
const idsOf = (paper: Paper): string[] => paper.parts.flatMap(({ slots }) => slots.flatMap(({ question }) => [question.id, ...(question.halves?.map((half) => half.id) ?? [])]));
