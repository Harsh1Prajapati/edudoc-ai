/** Word vectors: texts with a like meaning get vectors that point the same way. Runs on any device without a library. */
export const SIZE = 128;

export interface Words {
  index: Map<string, number>;
  vectors: Int8Array;
}

export const makeWords = (list: string, vectors: ArrayBuffer): Words =>
  ({ index: new Map(list.split("\n").map((word, i) => [word, i])), vectors: new Int8Array(vectors) });

/** Splits a text into the pieces that the vectors know: "deadlocks" is "deadlock" and "##s". */
export function pieces(words: Words, text: string): number[] {
  const found: number[] = [];
  const plain = text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  for (const word of plain.match(/[\p{L}\p{N}]+/gu) ?? []) {
    const own: number[] = [];
    let start = 0;
    while (start < word.length) {
      let end = word.length, id: number | undefined;
      while (end > start && (id = words.index.get((start ? "##" : "") + word.slice(start, end))) === undefined) end--;
      if (id === undefined) break;
      own.push(id);
      start = end;
    }
    if (start >= word.length) found.push(...own);
  }
  return found;
}

export function vectorOf(words: Words, text: string): Float32Array {
  const sum = new Float32Array(SIZE);
  for (const id of pieces(words, text)) for (let i = 0; i < SIZE; i++) sum[i]! += words.vectors[id * SIZE + i]!;
  const length = Math.hypot(...sum) || 1;
  return sum.map((x) => x / length);
}

export function likeness(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < SIZE; i++) sum += a[i]! * b[i]!;
  return sum;
}

/** 0 for the most common words, near 1 for rare ones. The word list is sorted by how common a word is. */
export function rarity(words: Words, word: string): number {
  const ids = pieces(words, word);
  if (!ids.length) return 1;
  const first = words.index.get("the") ?? 0;
  const rank = Math.max(...ids.map((id) => Math.max(1, id - first)), ids.length > 1 ? 20_000 : 1);
  return Math.log(rank) / Math.log(28_500);
}
