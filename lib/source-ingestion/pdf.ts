import path from "node:path";
import { pathToFileURL } from "node:url";

import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

type PdfTextItem = {
  str?: string;
  transform?: number[];
};

export type ParsedPdfPage = {
  pageNumber: number;
  text: string;
};

const standardFontDataUrl = `${pathToFileURL(
  path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts"),
).href}/`;
const workerSrc = pathToFileURL(
  path.join(process.cwd(), "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.mjs"),
).href;

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

function normalizeWhitespace(value: string) {
  return value.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").trim();
}

function groupItemsIntoLines(items: PdfTextItem[]) {
  const buckets = new Map<string, { x: number; text: string }[]>();

  for (const item of items) {
    const text = normalizeWhitespace(item.str ?? "");
    const transform = item.transform ?? [];

    if (!text || transform.length < 6) {
      continue;
    }

    const y = transform[5].toFixed(1);
    const x = transform[4] ?? 0;
    const line = buckets.get(y) ?? [];
    line.push({ x, text });
    buckets.set(y, line);
  }

  return [...buckets.entries()]
    .sort((left, right) => Number(right[0]) - Number(left[0]))
    .map(([, itemsForLine]) =>
      itemsForLine
        .sort((left, right) => left.x - right.x)
        .map((item) => item.text)
        .join(" ")
        .replace(/\s+([,.;:)\]])/g, "$1")
        .replace(/([([])\s+/g, "$1")
        .trim(),
    )
    .filter(Boolean);
}

export async function extractPdfPagesFromBuffer(data: Uint8Array) {
  const loadingTask = pdfjs.getDocument({
    data,
    disableFontFace: true,
    useSystemFonts: true,
    standardFontDataUrl,
    useWorkerFetch: false,
  });

  const pdf = await loadingTask.promise;
  const pages: ParsedPdfPage[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const lines = groupItemsIntoLines(textContent.items as PdfTextItem[]);
    const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

    if (text) {
      pages.push({ pageNumber, text });
    }
  }

  return pages;
}
