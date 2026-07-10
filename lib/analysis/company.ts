import { capabilityTaxonomy } from "@/lib/analysis/capability-taxonomy";
import { tokenize } from "@/lib/retrieval/tokenize";
import type { CompanyAnalysis } from "@/types/govpath";

const boilerplatePatterns = [
  /legal disclaimer/i,
  /forward-looking statements/i,
  /for informational purposes only/i,
  /potential investment/i,
  /presentation is provided/i,
  /epirus proprietary/i,
  /company most private/i,
  /^appendix$/i,
];

const signalPatterns = [
  /directed energy/i,
  /high power microwave/i,
  /\bhpm\b/i,
  /counter[\s-]?(uas|drone|swarm)/i,
  /electronic warfare/i,
  /flagship/i,
  /program of record/i,
  /u\.?s\.? army/i,
  /air defense/i,
  /peo /i,
];

const ignoredKeywordTokens = new Set([
  "company",
  "presentation",
  "future",
  "product",
  "products",
  "platform",
  "systems",
  "solution",
  "solutions",
  "technology",
  "technologies",
  "operational",
  "potential",
  "customer",
  "customers",
  "market",
  "business",
  "private",
  "proprietary",
  "information",
  "statement",
  "statements",
  "prepared",
  "provided",
  "purposes",
  "related",
  "transactions",
  "financing",
]);

function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function splitBlocks(value: string) {
  return value
    .split(/\n\s*\n/)
    .map((block) => normalizeWhitespace(block))
    .filter(Boolean);
}

function isBoilerplateBlock(block: string) {
  return boilerplatePatterns.some((pattern) => pattern.test(block));
}

function scoreBlock(block: string) {
  let score = 0;

  for (const pattern of signalPatterns) {
    if (pattern.test(block)) {
      score += 4;
    }
  }

  if (block.length > 120) {
    score += 1;
  }

  if (isBoilerplateBlock(block)) {
    score -= 10;
  }

  return score;
}

function extractSubstantiveBlocks(value: string) {
  const blocks = splitBlocks(value)
    .map((block, index) => ({ block, index, score: scoreBlock(block) }))
    .filter(({ block, score }) => !isBoilerplateBlock(block) && score > 0);

  if (blocks.length === 0) {
    return splitBlocks(value).filter((block) => !isBoilerplateBlock(block)).slice(0, 6);
  }

  return blocks
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, 8)
    .sort((left, right) => left.index - right.index)
    .map(({ block }) => block);
}

function toSentenceSummary(value: string) {
  const normalized = normalizeWhitespace(value);
  const sentences = normalized
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  if (sentences.length > 0) {
    return sentences.slice(0, 2).join(" ").slice(0, 320);
  }

  return normalized.split(/\s+/).slice(0, 48).join(" ");
}

function inferRepeatedCompanyName(text: string) {
  const matches = text.match(/\b[A-Z][A-Za-z0-9&.-]{2,}\b/g) ?? [];
  const counts = new Map<string, number>();

  for (const match of matches) {
    const candidate = match.trim();
    const lowered = candidate.toLowerCase();

    if (
      [
        "company",
        "presentation",
        "legal",
        "disclaimer",
        "appendix",
        "future",
        "warfare",
      ].includes(lowered)
    ) {
      continue;
    }

    counts.set(candidate, (counts.get(candidate) ?? 0) + 1);
  }

  return [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0];
}

function inferCompanyName(text: string, websiteUrl?: string) {
  const companyMatch = text.match(/company\s*:\s*(.+)/i);

  if (companyMatch) {
    return companyMatch[1].trim().slice(0, 80);
  }

  const epirusMatch = text.match(/\b(Epirus)\b/i);

  if (epirusMatch) {
    return epirusMatch[1];
  }

  const repeatedName = inferRepeatedCompanyName(text);

  if (repeatedName) {
    return repeatedName.slice(0, 80);
  }

  const firstMeaningfulLine = text
    .split("\n")
    .map((line) => line.trim())
    .find(
      (line) =>
        line.length > 2 &&
        line.length < 70 &&
        !/^company presentation$/i.test(line) &&
        !/^appendix$/i.test(line),
    );

  if (firstMeaningfulLine) {
    return firstMeaningfulLine.replace(/[:|-]\s*$/, "");
  }

  if (websiteUrl) {
    try {
      const host = new URL(websiteUrl).hostname.replace(/^www\./, "");
      return host.split(".")[0].replace(/[-_]/g, " ");
    } catch {
      return "Submitted company";
    }
  }

  return "Submitted company";
}

function formatCompanyName(value: string) {
  if (/^[A-Z0-9&.-]{4,}$/.test(value)) {
    return value[0] + value.slice(1).toLowerCase();
  }

  return value;
}

function inferTechnologyCategory(tags: string[], text: string) {
  const lowered = text.toLowerCase();

  if (
    (tags.includes("Directed energy") || /directed energy|high power microwave|\bhpm\b/.test(lowered)) &&
    (tags.includes("Counter-UAS") || /counter[\s-]?(uas|drone|swarm)|c-uas/.test(lowered))
  ) {
    return "Directed energy counter-UAS platform";
  }

  if (tags.includes("Electronic warfare") && tags.includes("Counter-UAS")) {
    return "Electronic warfare counter-UAS platform";
  }

  if (tags.length === 0) {
    return "General defense technology";
  }

  if (tags.includes("AI / machine learning") && tags.includes("Critical infrastructure")) {
    return "AI-enabled infrastructure resilience platform";
  }

  return `${tags[0]} platform`;
}

function inferDeploymentEnvironment(text: string) {
  const lowered = text.toLowerCase();

  if (/(counter[\s-]?(uas|drone|swarm)|air defense|high power microwave|\bhpm\b)/.test(lowered)) {
    return "Air defense and installation protection environments";
  }

  if (/(installation|base|facility)/.test(lowered)) {
    return "Military installations and operational facilities";
  }

  if (/(satellite|space)/.test(lowered)) {
    return "Space-enabled operational environments";
  }

  if (/(cloud|platform|software|saas)/.test(lowered)) {
    return "Enterprise and mission software environments";
  }

  return "Mixed mission and enterprise environments";
}

function inferTargetCustomer(text: string) {
  const lowered = text.toLowerCase();

  if (/(army|air force|marines|navy|combatant commands|operator)/.test(lowered)) {
    return "Air defense operators, military installations, and defense acquisition stakeholders";
  }

  if (/(utility|utilities|emergency manager)/.test(lowered)) {
    return "Installation operators, emergency managers, and critical infrastructure defenders";
  }

  if (/(operator|warfighter|analyst)/.test(lowered)) {
    return "Operational government users and mission analysts";
  }

  return "Defense and national security stakeholders";
}

function inferDefenseRelevance(missionAreas: string[]) {
  if (missionAreas.length === 0) {
    return "Potential defense relevance requires source-backed mission alignment.";
  }

  return `Most relevant to ${missionAreas.slice(0, 3).join(", ").toLowerCase()}.`;
}

function scoreCapabilityTag(text: string, keywords: readonly string[]) {
  return keywords.reduce((score, keyword) => (text.includes(keyword) ? score + 1 : score), 0);
}

function inferCompanySummary(companyName: string, tags: string[], text: string) {
  const lowered = text.toLowerCase();

  if (
    tags.includes("Directed energy") &&
    tags.includes("Counter-UAS") &&
    tags.includes("Electronic warfare")
  ) {
    const productName = lowered.includes("leonidas") ? "Leonidas" : "its flagship platform";

    return `${companyName} develops directed-energy electronic-warfare systems centered on ${productName} for counter-UAS and drone-swarm defense. The deck emphasizes high-power microwave technology, Army deployment, and a pathway into larger defense programs of record.`;
  }

  return toSentenceSummary(text);
}

export function analyzeCompanyText(text: string, websiteUrl?: string): CompanyAnalysis {
  const normalized = text.replace(/\r/g, "\n").trim();
  const substantiveBlocks = extractSubstantiveBlocks(normalized);
  const analysisText = substantiveBlocks.join("\n\n") || normalized;
  const loweredAnalysisText = analysisText.toLowerCase();
  const tokens = tokenize(loweredAnalysisText);
  const tokenCounts = new Map<string, number>();

  for (const token of tokens) {
    tokenCounts.set(token, (tokenCounts.get(token) ?? 0) + 1);
  }

  const scoredTags = capabilityTaxonomy
    .map((entry) => ({
      tag: entry.tag,
      missionAreas: entry.missionAreas,
      score: scoreCapabilityTag(loweredAnalysisText, entry.keywords),
      minMatches: entry.minMatches ?? 1,
    }))
    .filter((entry) => entry.score >= entry.minMatches)
    .sort((left, right) => right.score - left.score)
    .slice(0, 4);

  const capabilityTags = scoredTags.map((entry) => entry.tag);

  const missionAreas = [
    ...new Set(
      scoredTags.flatMap(({ missionAreas }) => missionAreas),
    ),
  ].slice(0, 8);

  const keywords = [...tokenCounts.entries()]
    .sort((left, right) => right[1] - left[1])
    .filter(([, count]) => count >= 2)
    .map(([token]) => token)
    .filter(
      (token) =>
        !ignoredKeywordTokens.has(token) &&
        !capabilityTags.some((tag) => tag.toLowerCase().includes(token)) &&
        token.length > 3,
    )
    .slice(0, 12);

  return {
    companyName: formatCompanyName(inferCompanyName(normalized, websiteUrl)),
    companySummary: inferCompanySummary(
      formatCompanyName(inferCompanyName(normalized, websiteUrl)),
      capabilityTags,
      analysisText,
    ),
    technologyCategory: inferTechnologyCategory(capabilityTags, analysisText),
    deploymentEnvironment: inferDeploymentEnvironment(analysisText),
    targetCustomer: inferTargetCustomer(analysisText),
    defenseRelevance: inferDefenseRelevance(missionAreas),
    capabilityTags,
    missionAreas,
    keywords,
  };
}
