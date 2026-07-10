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

export function tokenize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+/.-]+/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 2 && !stopWords.has(token));
}

export function countTokens(tokens: string[]) {
  const frequencies: Record<string, number> = {};

  for (const token of tokens) {
    frequencies[token] = (frequencies[token] ?? 0) + 1;
  }

  return frequencies;
}
