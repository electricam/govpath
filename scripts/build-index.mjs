import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const root = process.cwd();
const manifestPath = path.join(root, "data", "source-manifest.json");
const outputPath = path.join(root, "data", "index", "source-index.json");
const standardFontDataUrl = `${pathToFileURL(
  path.join(root, "node_modules", "pdfjs-dist", "standard_fonts"),
).href}/`;
const workerSrc = pathToFileURL(
  path.join(root, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.mjs"),
).href;

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

function tokenize(value) {
  const stopWords = new Set([
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "by",
    "for",
    "from",
    "in",
    "into",
    "is",
    "it",
    "of",
    "on",
    "or",
    "that",
    "the",
    "their",
    "this",
    "to",
    "with",
  ]);

  return value
    .toLowerCase()
    .replace(/[^a-z0-9+/.-]+/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 2 && !stopWords.has(token));
}

function countTokens(tokens) {
  const frequencies = {};

  for (const token of tokens) {
    frequencies[token] = (frequencies[token] ?? 0) + 1;
  }

  return frequencies;
}

function normalizeWhitespace(value) {
  return value.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").trim();
}

function groupItemsIntoLines(items) {
  const buckets = new Map();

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
    .map(([, values]) =>
      values
        .sort((left, right) => left.x - right.x)
        .map((item) => item.text)
        .join(" ")
        .replace(/\s+([,.;:)\]])/g, "$1")
        .replace(/([([])\s+/g, "$1")
        .trim(),
    )
    .filter(Boolean);
}

async function extractPdfPages(filePath) {
  const buffer = await readFile(filePath);
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableFontFace: true,
    useSystemFonts: true,
    standardFontDataUrl,
    useWorkerFetch: false,
  });
  const pdf = await loadingTask.promise;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const lines = groupItemsIntoLines(textContent.items);
    const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

    if (text) {
      pages.push({ pageNumber, text });
    }
  }

  return pages;
}

function chunkPageText(document, page) {
  const lines = page.text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const chunks = [];
  let current = [];
  let currentLength = 0;

  for (const line of lines) {
    const projectedLength = currentLength + line.length + 1;

    if (projectedLength > 1200 && currentLength > 300) {
      const text = current.join("\n");
      chunks.push({
        id: `${document.id}-p${page.pageNumber}-c${chunks.length + 1}`,
        documentId: document.id,
        documentTitle: document.title,
        documentCategory: document.category,
        pageNumber: page.pageNumber,
        lead:
          current.find(
            (value) =>
              value.length < 90 &&
              value.toLowerCase() !== document.title.toLowerCase() &&
              !value.includes("................................"),
          ) ?? document.title,
        text,
      });
      current = [line];
      currentLength = line.length;
    } else {
      current.push(line);
      currentLength = projectedLength;
    }
  }

  if (current.length > 0) {
    chunks.push({
      id: `${document.id}-p${page.pageNumber}-c${chunks.length + 1}`,
      documentId: document.id,
      documentTitle: document.title,
      documentCategory: document.category,
      pageNumber: page.pageNumber,
      lead:
        current.find(
          (value) =>
            value.length < 90 &&
            value.toLowerCase() !== document.title.toLowerCase() &&
            !value.includes("................................"),
        ) ?? document.title,
      text: current.join("\n"),
    });
  }

  return chunks;
}

const chunks = [];

for (const document of manifest) {
  const filePath = path.join(root, "data", "sources", document.filename);
  const pages = await extractPdfPages(filePath);

  for (const page of pages) {
    chunks.push(...chunkPageText(document, page));
  }
}

const documentFrequencies = {};
let totalLength = 0;

for (const chunk of chunks) {
  const tokens = tokenize(chunk.text);
  const frequencies = countTokens(tokens);
  chunk.tokenCount = tokens.length;
  chunk.frequencies = frequencies;
  totalLength += tokens.length;

  for (const token of new Set(tokens)) {
    documentFrequencies[token] = (documentFrequencies[token] ?? 0) + 1;
  }
}

const index = {
  generatedAt: new Date().toISOString(),
  averageChunkLength: chunks.length ? totalLength / chunks.length : 0,
  chunkCount: chunks.length,
  documentFrequencies,
  chunks,
};

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, JSON.stringify(index, null, 2));

console.log(`Wrote ${chunks.length} chunks to ${outputPath}`);
