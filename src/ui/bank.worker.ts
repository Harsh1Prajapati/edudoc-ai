/** Finds terms and questions away from the page, so that a whole book does not freeze it. */
import { makeBank } from "../core/questions.ts";
import type { Unit } from "../core/types.ts";
import { loadWords } from "./load.ts";

self.onmessage = async ({ data }: MessageEvent<{ units: Unit[]; base: string }>) => {
  try {
    self.postMessage({ bank: makeBank(data.units, await loadWords(data.base)) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
