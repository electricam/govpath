import type { SearchIndex, SearchResult } from "@/types/govpath";
import { tokenize } from "@/lib/retrieval/tokenize";

export function searchIndex(query: string, index: SearchIndex, limit = 18) {
  const queryTokens = [...new Set(tokenize(query))];

  if (queryTokens.length === 0) {
    return [] satisfies SearchResult[];
  }

  const averageLength = index.averageChunkLength || 1;
  const totalChunks = index.chunkCount || 1;
  const k1 = 1.35;
  const b = 0.75;

  const results = index.chunks
    .map((chunk) => {
      let score = 0;
      const matchedTerms: string[] = [];

      for (const token of queryTokens) {
        const tf = chunk.frequencies[token] ?? 0;

        if (!tf) {
          continue;
        }

        const df = index.documentFrequencies[token] ?? 0.5;
        const idf = Math.log(1 + (totalChunks - df + 0.5) / (df + 0.5));
        const denominator =
          tf + k1 * (1 - b + b * (chunk.tokenCount / averageLength));

        score += idf * ((tf * (k1 + 1)) / denominator);
        matchedTerms.push(token);
      }

      const loweredLead = chunk.lead.toLowerCase();
      const loweredText = chunk.text.toLowerCase();

      for (const token of queryTokens) {
        if (loweredLead.includes(token)) {
          score += 0.55;
        } else if (loweredText.includes(token)) {
          score += 0.1;
        }
      }

      return {
        ...chunk,
        matchedTerms,
        score,
      };
    })
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);

  return results;
}
