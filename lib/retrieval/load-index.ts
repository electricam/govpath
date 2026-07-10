import { readFile } from "node:fs/promises";
import path from "node:path";

import type { SearchIndex } from "@/types/govpath";

let cachedIndexPromise: Promise<SearchIndex> | null = null;

async function readSearchIndex() {
  const filePath = path.join(process.cwd(), "data", "index", "source-index.json");
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as SearchIndex;
}

export function loadSearchIndex() {
  cachedIndexPromise ??= readSearchIndex();
  return cachedIndexPromise;
}
