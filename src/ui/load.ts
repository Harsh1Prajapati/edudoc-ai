/** Everything that is fetched only when it is needed: the word vectors, pdf.js, and the reader for scanned pages. */
import type { OpenPdf, PdfPiece } from "../core/read.ts";
import { makeWords, type Words } from "../core/words.ts";

let words: Promise<Words> | undefined;
/** `base` is the address of the page. A worker has to be told, since its own address is another one. */
export function loadWords(base: string): Promise<Words> {
  const get = async (name: string): Promise<Response> => {
    const response = await fetch(new URL(`words/${name}`, base));
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response;
  };
  words ??= Promise.all([get("words.txt").then((r) => r.text()), get("vectors.bin").then((r) => r.arrayBuffer())]).then(([list, vectors]) => makeWords(list, vectors));
  words.catch(() => (words = undefined));
  return words;
}

async function pdfjs() {
  const [library, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  library.GlobalWorkerOptions.workerSrc = worker.default;
  return library;
}

export const openPdf: OpenPdf = async (data) => {
  const library = await pdfjs();
  const pdf = await library.getDocument({ data: data.slice(0) }).promise;
  return {
    numPages: pdf.numPages,
    page: async (n) => {
      const page = await pdf.getPage(n);
      // The names of the fonts are known only after the page was prepared for drawing.
      const [{ items }] = await Promise.all([page.getTextContent(), page.getOperatorList()]);
      const bold = (font: string): boolean => {
        try {
          return /bold|black|heavy|semibold|demi/i.test((page.commonObjs.get(font) as { name?: string }).name ?? "");
        } catch {
          return false;
        }
      };
      return { items: items as PdfPiece[], bold };
    },
  };
};

/** Reads pages that are pictures. The reader is downloaded once; the pages stay on the device. */
export async function readScanned(data: ArrayBuffer, pages: number[], onPage: (done: number) => void): Promise<{ page: number; text: string }[]> {
  const [library, { createWorker }] = await Promise.all([pdfjs(), import("tesseract.js")]);
  const pdf = await library.getDocument({ data: data.slice(0) }).promise;
  const reader = await createWorker("eng");
  const found: { page: number; text: string }[] = [];
  try {
    for (const [i, n] of pages.entries()) {
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = Object.assign(document.createElement("canvas"), { width: viewport.width, height: viewport.height });
      await page.render({ canvas, viewport }).promise;
      found.push({ page: n, text: (await reader.recognize(canvas)).data.text });
      canvas.width = 0;
      onPage(i + 1);
    }
  } finally {
    await reader.terminate();
  }
  return found;
}
