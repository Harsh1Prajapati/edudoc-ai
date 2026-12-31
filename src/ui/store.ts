/** Keeps the work on this device, so that a closed tab loses nothing. */
import type { Paper, Part } from "../core/paper.ts";
import type { Calendar } from "../core/plan.ts";
import type { Notes } from "../core/types.ts";
import type { Heading } from "../core/word.ts";

export interface Work {
  files: Notes[];
  old: { name: string; questions: string[] }[];
  /** Names and weights that were changed by hand, by unit. */
  titles: Record<number, string>;
  weights: Record<number, number>;
  parts: Part[];
  pattern: string;
  head: Heading;
  showLevels: boolean;
  papers: Paper[];
  /** The settings that the papers were made with. */
  made: string;
  /** A question was swapped, changed or written by hand. */
  touched: boolean;
  seed: number;
  calendar: Calendar;
  example: boolean;
}

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open("edudoc", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("work");
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const request = action(open.result.transaction("work", mode).objectStore("work"));
      request.onsuccess = () => {
        done(request.result);
        open.result.close();
      };
      request.onerror = () => fail(request.error);
    };
  });
}
export const loadWork = (): Promise<Work | undefined> => run<Work | undefined>("readonly", (store) => store.get("now")).catch(() => undefined);
export const saveWork = (work: Work): Promise<boolean> => run("readwrite", (store) => store.put(work, "now")).then(() => true, () => false);
export const clearWork = (): Promise<unknown> => run("readwrite", (store) => store.delete("now")).catch(() => undefined);
