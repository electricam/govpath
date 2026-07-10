import { analyzeCompanyText } from "@/lib/analysis/company";
import { loadSearchIndex } from "@/lib/retrieval/load-index";
import { searchIndex } from "@/lib/retrieval/search";
import { tokenize } from "@/lib/retrieval/tokenize";
import { buildSourceDocumentHref } from "@/lib/source-links";
import type {
  CompanyAnalysis,
  EvidenceLevel,
  GovernmentAdoptionReport,
  Recommendation,
  ReportInputMode,
  SearchResult,
  SourceBackedTheme,
  SourcePassage,
  StakeholderCategory,
  StakeholderMapEntry,
} from "@/types/govpath";

export const NOT_FOUND_MESSAGE = "Not found in the provided source documents.";

const rolePatterns = [
  /portfolio acquisition executive[^.;\n]*/i,
  /office of [^.;\n]*/i,
  /program executive office[^.;\n]*/i,
  /capability program executive[^.;\n]*/i,
  /[A-Z][A-Za-z0-9/&(), -]{4,90} Directorate/i,
  /[A-Z][A-Za-z0-9/&(), -]{4,90} Program Office/i,
  /[A-Z][A-Za-z0-9/&(), -]{4,90} Command/i,
  /[A-Z][A-Za-z0-9/&(), -]{4,90} Center/i,
  /PEO [A-Z0-9/&(), -]{2,90}/i,
];

const lowSignalLabels = new Set([
  "director",
  "directorate",
  "processing",
  "office",
  "command",
  "directory update 7",
  "directory 2026 dow directory rev 7",
]);

const lowSignalUrls = [
  "amzn.to",
  "researchgate.net",
  "sites.google.com/lookleft.com",
];

const contactStopWords = new Set([
  "office",
  "program",
  "systems",
  "system",
  "command",
  "directorate",
  "department",
  "navy",
  "army",
  "force",
  "air",
  "defense",
  "joint",
  "executive",
]);

const genericCompanyTokens = new Set([
  "platform",
  "program",
  "systems",
  "system",
  "technology",
  "technologies",
  "mission",
  "defense",
  "department",
  "office",
  "capability",
  "capabilities",
  "advanced",
  "service",
  "services",
  "solution",
  "solutions",
  "operations",
  "operational",
]);

const personNoiseTokens = new Set([
  "aircraft",
  "all",
  "appendix",
  "office",
  "directorate",
  "command",
  "program",
  "director",
  "management",
  "portfolio",
  "university",
  "task",
  "force",
  "funded",
  "here",
  "joint",
  "non",
  "page",
  "ranges",
  "electronic",
  "warfare",
  "capability",
  "processing",
  "report",
  "small",
  "systems",
  "test",
  "transition",
  "unmanned",
  "wide",
  "mission",
]);

const stakeholderCategoryOrder: StakeholderCategory[] = [
  "buyer",
  "technical_validator",
  "transition_sponsor",
  "operator_end_user",
];

const categoryKeywordMap: Record<StakeholderCategory, string[]> = {
  buyer: [
    "acquisition",
    "portfolio",
    "program manager",
    "program executive",
    "peo",
    "drpm",
    "program office",
    "portfolio management",
    "small business programs",
    "director of small business programs",
    "golden dome",
    "mda",
  ],
  technical_validator: [
    "test",
    "evaluation",
    "chief engineer",
    "chief architect",
    "chief digital",
    "research",
    "analysis",
    "electronic warfare",
    "directed energy",
    "scaled directed energy",
    "integrator",
    "lab",
  ],
  transition_sponsor: [
    "sbir",
    "sttr",
    "transition",
    "commercial partnership",
    "technology transfer",
    "industry engagement",
    "prototyping",
    "experimentation",
    "mission capabilities",
    "innovation",
    "diu",
    "otst",
    "osbp",
  ],
  operator_end_user: [
    "warfighter",
    "operator",
    "task force",
    "response team",
    "command",
    "jcu",
    "counter-small",
    "drone dominance",
    "mission force",
    "joint interagency",
  ],
};

const capabilitySearchHints: Record<string, string[]> = {
  "Directed energy": ["directed", "energy", "microwave", "hpm", "leonidas"],
  "Counter-UAS": ["counter", "uas", "drone", "swarm", "cuas"],
  "Electronic warfare": ["electronic", "warfare", "ew", "spectrum"],
  Cybersecurity: ["cyber", "security", "network", "malware"],
  "Missile defense": ["missile", "defense", "interceptor"],
};

const stakeholderCategoryQueries: Record<StakeholderCategory, string> = {
  buyer:
    "acquisition portfolio program executive program manager program office pmo peo cpe drpm budget",
  technical_validator:
    "directed energy electronic warfare test evaluation chief engineer chief architect research lab r&e",
  transition_sponsor:
    "sbir sttr transition commercial partnerships t3cp otst osbp prototyping experimentation mission capabilities",
  operator_end_user:
    "operator warfighter command task force jcu jiatf counter uas drone dominance field user",
};

const emailPattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const urlPattern = /(https?:\/\/[^\s)]+|\/\/www\.[^\s)]+|www\.[^\s)]+)/i;

type ContactDetails = {
  name: string;
  title?: string;
  email: string;
};

type StakeholderCandidate = {
  id: string;
  name: string;
  title: string;
  organization: string;
  category: StakeholderCategory;
  score: number;
  email?: string;
  resourceUrl?: string;
  result: SearchResult;
};

function toSourcePassage(result: SearchResult): SourcePassage {
  return {
    id: result.id,
    documentId: result.documentId,
    documentTitle: result.documentTitle,
    pageNumber: result.pageNumber,
    lead: result.lead,
    text: result.text,
    score: Number(result.score.toFixed(2)),
    matchedTerms: result.matchedTerms,
  };
}

function normalizeLabel(label: string) {
  return label.replace(/\s+/g, " ").trim();
}

function normalizeKey(value: string) {
  return normalizeLabel(value).toLowerCase();
}

function isLowSignalLabel(label: string) {
  return lowSignalLabels.has(label.toLowerCase());
}

function isBoilerplateResult(result: SearchResult) {
  const loweredLead = result.lead.toLowerCase();
  const loweredTitle = result.documentTitle.toLowerCase();

  return (
    loweredLead === loweredTitle ||
    loweredLead.startsWith("2026 dow directory update") ||
    result.text.includes("................................")
  );
}

function extractEntityLabel(result: SearchResult) {
  for (const pattern of rolePatterns) {
    const roleMatch = result.text.match(pattern) ?? result.lead.match(pattern);

    if (roleMatch && !isLowSignalLabel(roleMatch[0])) {
      return normalizeLabel(roleMatch[0]);
    }
  }

  if (result.lead.length > 8 && result.lead.length < 90 && !isBoilerplateResult(result)) {
    return normalizeLabel(result.lead);
  }

  return normalizeLabel(result.documentTitle);
}

function determineEvidenceLevel(result: SearchResult): EvidenceLevel {
  if (result.documentCategory === "directory" && result.matchedTerms.length >= 2) {
    return "direct_source_match";
  }

  if (result.score >= 3) {
    return "direct_source_match";
  }

  return "inferred_from_source";
}

function normalizeUrl(rawUrl: string) {
  const trimmed = rawUrl.trim().replace(/[),.;]+$/g, "");

  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }

  if (trimmed.startsWith("www.")) {
    return `https://${trimmed}`;
  }

  return trimmed;
}

function extractResourceUrl(text: string) {
  const match = text.match(urlPattern);

  if (!match) {
    return undefined;
  }

  const normalizedUrl = normalizeUrl(match[0]);

  if (lowSignalUrls.some((fragment) => normalizedUrl.includes(fragment))) {
    return undefined;
  }

  return normalizedUrl;
}

function looksLikePersonName(value: string) {
  const normalized = value
    .replace(/[“”"'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (
    !normalized ||
    normalized.length > 64 ||
    normalized.includes(":") ||
    /^vacant\b/i.test(normalized) ||
    /^page \d+/i.test(normalized)
  ) {
    return false;
  }

  const tokens = normalized
    .split(/\s+/)
    .map((token) => token.replace(/[^A-Za-z.&-]/g, ""))
    .filter(Boolean);

  if (tokens.length < 2 || tokens.length > 8) {
    return false;
  }

  if (tokens.some((token) => personNoiseTokens.has(token.toLowerCase()))) {
    return false;
  }

  const titleCaseTokens = tokens.filter((token) => /^[A-Z][a-z]+(?:['.-][A-Za-z]+)?$/.test(token));
  const rankTokens = tokens.filter((token) => /^[A-Z]{2,5}$/.test(token) || /^(Mr|Ms|Mrs|Dr|Capt|Maj|LTC|LTG|BG|Brig|Gen|Col|SES)\.?$/i.test(token));
  const lowercaseTokens = normalized.split(/\s+/).filter((token) => /^[a-z]/.test(token));

  return titleCaseTokens.length >= 1 && titleCaseTokens.length + rankTokens.length >= 2 && lowercaseTokens.length <= 1;
}

function extractOutreachContact(result: SearchResult): ContactDetails | undefined {
  const contactLine = result.text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => emailPattern.test(line));

  if (!contactLine) {
    return undefined;
  }

  return extractContactFromLine(contactLine);
}

function extractContactFromLine(line: string): ContactDetails | undefined {
  const email = line.match(emailPattern)?.[0];

  if (!email) {
    return undefined;
  }

  const withoutEmail = line
    .replace(email, "")
    .replace(/\b(E-?mail|Email)\s*:?\s*/i, " ")
    .replace(/\s+/g, " ")
    .trim();
  const match = withoutEmail.match(/^(.+?)\s*[-–]\s*(.+)$/);

  if (!match) {
    return undefined;
  }

  const name = normalizeLabel(match[1].replace(/[,-]+$/g, ""));
  const title = normalizeLabel(match[2]);

  if (!looksLikePersonName(name)) {
    return undefined;
  }

  return {
    name,
    title: title || undefined,
    email,
  };
}

function toMatchTokens(result: SearchResult) {
  return [
    ...extractEntityLabel(result)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 3 && !contactStopWords.has(token)),
    ...result.matchedTerms,
  ];
}

function scoreActionableCandidate(baseResult: SearchResult, candidate: SearchResult) {
  const searchableText = `${candidate.lead} ${candidate.text}`.toLowerCase();
  const overlapScore = toMatchTokens(baseResult).reduce(
    (score, token) => (searchableText.includes(token) ? score + 4 : score),
    0,
  );
  const emailScore = extractOutreachContact(candidate) ? 8 : 0;
  const urlScore = extractResourceUrl(candidate.text) ? 4 : 0;
  const proximityScore =
    baseResult.pageNumber && candidate.pageNumber
      ? Math.max(0, 3 - Math.min(3, Math.abs(baseResult.pageNumber - candidate.pageNumber)))
      : 0;

  return overlapScore + emailScore + urlScore + proximityScore + candidate.score;
}

function findBestActionableMatch(baseResult: SearchResult, actionableResults: SearchResult[]) {
  const rankedCandidates = actionableResults
    .map((candidate) => ({
      candidate,
      score: scoreActionableCandidate(baseResult, candidate),
    }))
    .sort((left, right) => right.score - left.score);

  return rankedCandidates[0]?.score > baseResult.score ? rankedCandidates[0]?.candidate : baseResult;
}

function buildEvidenceLabel(result: SearchResult) {
  return result.pageNumber
    ? `${result.documentTitle}, page ${result.pageNumber}`
    : result.documentTitle;
}

function buildStakeholderLink(result: SearchResult) {
  const resourceUrl = extractResourceUrl(result.text);

  if (resourceUrl) {
    return {
      label: "Visit referenced site",
      href: resourceUrl,
    };
  }

  return {
    label: "Open cited page",
    href: buildSourceDocumentHref(result.documentId, result.pageNumber),
  };
}

function buildThemes(results: SearchResult[], fallbackTitle: string) {
  return results.slice(0, 4).map((result) => {
    const title = extractEntityLabel(result) || fallbackTitle;
    const evidenceLevel = determineEvidenceLevel(result);

    return {
      title,
      explanation: `${result.documentTitle} page ${result.pageNumber ?? "n/a"} supports ${title.toLowerCase()} through a retrieved passage tied to ${result.matchedTerms
        .slice(0, 3)
        .join(", ") || "the analyzed company profile"}.`,
      evidenceLevel,
      confidence:
        evidenceLevel === "direct_source_match"
          ? Math.max(68, Math.min(94, Math.round(result.score * 14)))
          : Math.min(66, Math.max(35, Math.round(result.score * 14))),
      sources: [toSourcePassage(result)],
    } satisfies SourceBackedTheme;
  });
}

function uniquePassages(...collections: Array<Array<{ sources: SourcePassage[] }>>) {
  const seen = new Set<string>();
  const output: SourcePassage[] = [];

  for (const collection of collections) {
    for (const item of collection) {
      for (const source of item.sources) {
        if (seen.has(source.id)) {
          continue;
        }

        seen.add(source.id);
        output.push(source);
      }
    }
  }

  return output;
}

function buildCompanyConceptTokens(company: CompanyAnalysis) {
  return [
    ...new Set(
      tokenize(
        [
          company.companyName,
          company.companySummary,
          company.technologyCategory,
          ...company.capabilityTags,
          ...company.keywords,
        ].join(" "),
      ).filter((token) => !genericCompanyTokens.has(token)),
    ),
  ];
}

function buildCompanyFocusTokens(company: CompanyAnalysis) {
  const tokens = new Set<string>();

  for (const token of tokenize(
    [company.companyName, company.technologyCategory, ...company.capabilityTags].join(" "),
  )) {
    if (!genericCompanyTokens.has(token)) {
      tokens.add(token);
    }
  }

  for (const tag of company.capabilityTags) {
    for (const hint of capabilitySearchHints[tag] ?? []) {
      for (const token of tokenize(hint)) {
        if (!genericCompanyTokens.has(token)) {
          tokens.add(token);
        }
      }
    }
  }

  return [...tokens];
}

function buildSearchQuery(company: CompanyAnalysis, companyFocusTokens: string[]) {
  const searchTerms = [
    company.companyName,
    company.technologyCategory,
    ...company.capabilityTags,
    ...companyFocusTokens.slice(0, 10),
    ...company.keywords.slice(0, 4),
  ];

  return [...new Set(searchTerms.filter(Boolean))].join(" ");
}

function companyHasCyberSignal(company: CompanyAnalysis) {
  const profile = [
    company.companySummary,
    company.technologyCategory,
    company.defenseRelevance,
    ...company.capabilityTags,
    ...company.missionAreas,
    ...company.keywords,
  ]
    .join(" ")
    .toLowerCase();

  return /\bcyber|zero trust|malware|network defense|cisa|soc\b/.test(profile);
}

function companyResultPenalty(result: SearchResult, company: CompanyAnalysis) {
  let penalty = 0;
  const lowered = `${result.lead} ${result.text}`.toLowerCase();

  if (!companyHasCyberSignal(company) && /\bcyber(?:security)?\b|zero trust/.test(lowered)) {
    penalty += 8;
  }

  return penalty;
}

function scoreResultForCompany(
  result: SearchResult,
  company: CompanyAnalysis,
  companyTokens: string[],
) {
  const searchableText = `${result.lead} ${result.text}`.toLowerCase();
  const overlapBonus = companyTokens.reduce(
    (score, token) => (searchableText.includes(token) ? score + (token.length > 7 ? 0.8 : 0.45) : score),
    0,
  );

  return result.score + overlapBonus - companyResultPenalty(result, company);
}

function rankResultsForCompany(
  results: SearchResult[],
  company: CompanyAnalysis,
  companyTokens: string[],
) {
  return [...results]
    .map((result) => ({
      ...result,
      score: Number(scoreResultForCompany(result, company, companyTokens).toFixed(4)),
    }))
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score);
}

function sanitizeContextLine(line: string) {
  return line.replace(/^[•●○-]\s*/, "").replace(/\s+/g, " ").trim();
}

function isLocationLikeLine(line: string) {
  return /^[A-Z][A-Za-z.' -]+,\s*[A-Z][A-Za-z.' -]+$/.test(line);
}

function isContextLine(line: string) {
  const normalized = sanitizeContextLine(line);

  if (
    !normalized ||
    normalized.length > 120 ||
    /^page \d+/i.test(normalized) ||
    /^©/i.test(normalized) ||
    /^Likely participants in /i.test(normalized) ||
    isLocationLikeLine(normalized) ||
    emailPattern.test(normalized)
  ) {
    return false;
  }

  return !/^.+?\s*[-–]\s*.+$/.test(normalized);
}

function inferOrganization(
  title: string,
  currentContext: string | undefined,
  result: SearchResult,
) {
  const normalizedContext = currentContext ? normalizeLabel(currentContext) : undefined;

  if (normalizedContext && !isLowSignalLabel(normalizedContext)) {
    return normalizedContext;
  }

  const entityLabel = extractEntityLabel(result);

  if (entityLabel && !isLowSignalLabel(entityLabel)) {
    return entityLabel;
  }

  if (/director\s+(.+)/i.test(title)) {
    return normalizeLabel(title.replace(/^.*?director\s+/i, ""));
  }

  return normalizeLabel(result.documentTitle);
}

function extractNamedStakeholders(result: SearchResult) {
  const lines = result.text
    .split("\n")
    .map((line) => sanitizeContextLine(line))
    .filter(Boolean);
  const namedStakeholders: Array<{
    name: string;
    title: string;
    organization: string;
    email?: string;
    resourceUrl?: string;
    result: SearchResult;
  }> = [];
  let currentContext: string | undefined;

  for (const line of lines) {
    const contactMatch = extractContactFromLine(line);

    if (contactMatch) {
      namedStakeholders.push({
        ...contactMatch,
        title: contactMatch.title || "Named contact",
        organization: inferOrganization(contactMatch.title || "", currentContext, result),
        resourceUrl: extractResourceUrl(line) || extractResourceUrl(result.text),
        result,
      });
      continue;
    }

    const match = line.match(/^(.+?)\s*[-–]\s*(.+)$/);

    if (match) {
      const name = normalizeLabel(match[1].replace(/[,-]+$/g, ""));
      const title = normalizeLabel(match[2]);

      if (looksLikePersonName(name) && title) {
        namedStakeholders.push({
          name,
          title,
          organization: inferOrganization(title, currentContext, result),
          resourceUrl: extractResourceUrl(line) || extractResourceUrl(result.text),
          result,
        });
        continue;
      }
    }

    if (isContextLine(line)) {
      currentContext = normalizeLabel(line.replace(/^Likely participants in\s+/i, ""));
    }
  }

  return namedStakeholders;
}

function scoreCategoryText(text: string, keywords: string[]) {
  return keywords.reduce(
    (score, keyword) => (text.includes(keyword) ? score + (keyword.includes(" ") ? 3 : 2) : score),
    0,
  );
}

function scoreStakeholderCandidate(
  candidate: {
    name: string;
    title: string;
    organization: string;
    email?: string;
    resourceUrl?: string;
    result: SearchResult;
  },
  companyTokens: string[],
) {
  const titleAndOrganization = `${candidate.title} ${candidate.organization}`.toLowerCase();
  const searchableText = `${candidate.name} ${candidate.title} ${candidate.organization} ${candidate.result.text}`.toLowerCase();
  const titleBonus = companyTokens.reduce(
    (score, token) =>
      titleAndOrganization.includes(token) ? score + (token.length > 7 ? 3 : 1.8) : score,
    0,
  );
  const contextBonus = companyTokens.reduce(
    (score, token) =>
      searchableText.includes(token) ? score + (token.length > 7 ? 0.8 : 0.45) : score,
    0,
  );
  const emailBonus = candidate.email ? 5 : 0;
  const urlBonus = candidate.resourceUrl ? 0.8 : 0;
  const directTitleBonus =
    /(directed energy|counter-small|counter uas|counter-uas|drone|electronic warfare|golden dome)/i.test(
      `${candidate.organization} ${candidate.title}`,
    )
      ? 2.5
      : 0;
  const sbirContactBonus =
    candidate.email && /\bsbir|\bsttr/.test(`${candidate.organization} ${candidate.title}`) ? 3 : 0;
  const kristiPriorityBonus = /kristi depriest/i.test(candidate.name) ? 1.5 : 0;
  const weakRelevancePenalty = titleBonus === 0 && directTitleBonus === 0 ? 6 : 0;

  return (
    candidate.result.score * 2.8 +
    titleBonus +
    contextBonus +
    emailBonus +
    urlBonus +
    directTitleBonus +
    sbirContactBonus +
    kristiPriorityBonus -
    weakRelevancePenalty
  );
}

function stakeholderReasonPrefix(category: StakeholderCategory) {
  if (category === "buyer") {
    return "acquisition ownership";
  }

  if (category === "technical_validator") {
    return "technical evaluation";
  }

  if (category === "transition_sponsor") {
    return "transition and commercialization";
  }

  return "operator pull";
}

function buildStakeholderWhy(
  candidate: StakeholderCandidate,
  company: CompanyAnalysis,
) {
  const matchedTerms =
    candidate.result.matchedTerms.slice(0, 3).join(", ") ||
    company.capabilityTags.slice(0, 2).join(", ") ||
    company.missionAreas.slice(0, 2).join(", ");
  const roleAnchor = stakeholderReasonPrefix(candidate.category);

  return `${candidate.name} is a named ${candidate.title.toLowerCase()} connected to ${candidate.organization}. The cited material makes this a relevant ${roleAnchor} lane for ${company.companyName} because it lines up with ${matchedTerms}.`;
}

function buildStakeholderHowToUse(
  candidate: StakeholderCandidate,
  company: CompanyAnalysis,
) {
  const evidenceReference = buildEvidenceLabel(candidate.result).toLowerCase();
  const missionAnchor =
    company.missionAreas[0]?.toLowerCase() || company.technologyCategory.toLowerCase();

  if (candidate.category === "buyer") {
    return `Use this card to test whether ${company.companyName} belongs inside an active budget or program lane, starting from ${evidenceReference} and validating who owns the procurement path.`;
  }

  if (candidate.category === "technical_validator") {
    return `Use this card to pressure-test whether ${company.companyName} is technically credible for ${missionAnchor}, and anchor that conversation in ${evidenceReference}.`;
  }

  if (candidate.category === "transition_sponsor") {
    return `Use this card when the conversation is about pilot funding, SBIR/STTR follow-on support, or moving ${company.companyName} from prototype interest into a transition path tied to ${evidenceReference}.`;
  }

  return `Use this card to validate field pull for ${company.companyName}, reference ${evidenceReference}, and see whether this operational lane maps to a real end-user need.`;
}

function buildRecommendations(
  results: SearchResult[],
  actionableResults: SearchResult[],
  company: CompanyAnalysis,
  companyTokens: string[],
) {
  const deduped = new Map<string, SearchResult>();

  for (const result of rankResultsForCompany(results, company, companyTokens).filter(
    (item) => !isBoilerplateResult(item),
  )) {
    const label = extractEntityLabel(result).toLowerCase();

    if (isLowSignalLabel(label)) {
      continue;
    }

    if (!deduped.has(label)) {
      deduped.set(label, result);
    }
  }

  return [...deduped.values()].slice(0, 6).map((result, index) => {
    const evidenceLevel = determineEvidenceLevel(result);
    const label = extractEntityLabel(result);
    const actionableMatch = findBestActionableMatch(result, actionableResults);
    const outreachContact = extractOutreachContact(actionableMatch);
    const stakeholderLink = buildStakeholderLink(actionableMatch);

    return {
      rank: index + 1,
      agencyOrOffice: label,
      evidenceLevel,
      evidenceLabel: buildEvidenceLabel(result),
      evidenceHref: buildSourceDocumentHref(result.documentId, result.pageNumber),
      whyItFits: `${label} appears in ${result.documentTitle} and aligns with matched concepts: ${result.matchedTerms
        .slice(0, 4)
        .join(", ") || "source-supported mission terms"}.`,
      outreachContactName: outreachContact?.name,
      outreachContactTitle: outreachContact?.title,
      outreachContactEmail: outreachContact?.email,
      stakeholderLinkLabel: stakeholderLink.label,
      stakeholderLinkHref: stakeholderLink.href,
      sources: [toSourcePassage(result)],
    } satisfies Recommendation;
  });
}

function dedupeResultsById(results: SearchResult[]) {
  const deduped = new Map<string, SearchResult>();

  for (const result of results) {
    if (!deduped.has(result.id)) {
      deduped.set(result.id, result);
    }
  }

  return [...deduped.values()];
}

function buildStakeholderMap(
  resultsByCategory: Record<StakeholderCategory, SearchResult[]>,
  company: CompanyAnalysis,
  companyTokens: string[],
) {
  const perCategoryLimit: Record<StakeholderCategory, number> = {
    buyer: 3,
    technical_validator: 3,
    transition_sponsor: 3,
    operator_end_user: 3,
  };
  const organizationCounts = new Map<string, number>();
  const selected: StakeholderCandidate[] = [];

  for (const category of stakeholderCategoryOrder) {
    const candidates = new Map<string, StakeholderCandidate>();

    for (const result of rankResultsForCompany(
      dedupeResultsById(resultsByCategory[category] ?? []),
      company,
      companyTokens,
    )) {
      for (const extracted of extractNamedStakeholders(result)) {
        if (
          scoreCategoryText(
            `${extracted.title} ${extracted.organization}`.toLowerCase(),
            categoryKeywordMap[category],
          ) === 0
        ) {
          continue;
        }

        const scoredCandidate = {
          id: `${result.id}-${normalizeKey(extracted.name)}-${normalizeKey(extracted.organization)}`,
          ...extracted,
          category,
          score: scoreStakeholderCandidate(extracted, companyTokens),
        } satisfies StakeholderCandidate;
        const dedupeKey = normalizeKey(extracted.name);
        const existing = candidates.get(dedupeKey);

        if (!existing || scoredCandidate.score > existing.score) {
          candidates.set(dedupeKey, scoredCandidate);
        }
      }
    }

    const categoryMatches = [...candidates.values()]
      .filter((candidate) => candidate.score >= 9)
      .sort((left, right) => right.score - left.score);

    for (const candidate of categoryMatches) {
      if (selected.filter((entry) => entry.category === category).length >= perCategoryLimit[category]) {
        break;
      }

      const organizationKey = normalizeKey(candidate.organization);

      if ((organizationCounts.get(organizationKey) ?? 0) >= 2) {
        continue;
      }

      selected.push(candidate);
      organizationCounts.set(organizationKey, (organizationCounts.get(organizationKey) ?? 0) + 1);
    }
  }

  return selected.map((candidate) => ({
    id: candidate.id,
    category: candidate.category,
    organization: candidate.organization,
    name: candidate.name,
    title: candidate.title,
    whyThisPersonMatters: buildStakeholderWhy(candidate, company),
    howToUseThem: buildStakeholderHowToUse(candidate, company),
    evidenceLevel: determineEvidenceLevel(candidate.result),
    evidenceLabel: buildEvidenceLabel(candidate.result),
    evidenceHref: buildSourceDocumentHref(candidate.result.documentId, candidate.result.pageNumber),
    contactEmail: candidate.email,
    resourceLabel: candidate.resourceUrl ? "Visit referenced site" : "Open cited page",
    resourceHref: candidate.resourceUrl || buildSourceDocumentHref(candidate.result.documentId, candidate.result.pageNumber),
    sources: [toSourcePassage(candidate.result)],
  })) satisfies StakeholderMapEntry[];
}

export async function buildGovernmentAdoptionReport(args: {
  companyText: string;
  uploadedDeckText?: string;
  websiteUrl?: string;
  inputMode: ReportInputMode;
}) {
  const combinedText = [args.companyText, args.uploadedDeckText].filter(Boolean).join("\n\n");
  const company = analyzeCompanyText(combinedText, args.websiteUrl);
  const companyFocusTokens = buildCompanyFocusTokens(company);
  const searchQuery = buildSearchQuery(company, companyFocusTokens);
  const companyTokens = buildCompanyConceptTokens(company);

  const index = await loadSearchIndex();
  const rawResults = searchIndex(searchQuery, index, 40);
  const rankedResults = rankResultsForCompany(rawResults, company, companyTokens);
  const strongResults = rankedResults.filter((result) => result.score >= 2.2);
  const actionableDirectoryResults = rankResultsForCompany(
    searchIndex(
      `${searchQuery} email contact program manager director acquisition stakeholder transition operator validator sbir sttr directed energy counter uas drone electronic warfare`,
      index,
      90,
    ).filter((result) => result.documentCategory === "directory"),
    company,
    companyTokens,
  ).filter(
    (result) =>
      Boolean(extractOutreachContact(result)) ||
      extractNamedStakeholders(result).length > 0 ||
      Boolean(extractResourceUrl(result.text)),
  );
  const stakeholderCategoryResults = Object.fromEntries(
    stakeholderCategoryOrder.map((category) => [
      category,
      rankResultsForCompany(
        searchIndex(`${searchQuery} ${stakeholderCategoryQueries[category]}`, index, 42).filter(
          (result) =>
            result.documentCategory === "directory" &&
            extractNamedStakeholders(result).length > 0,
        ),
        company,
        companyTokens,
      ),
    ]),
  ) as Record<StakeholderCategory, SearchResult[]>;

  const directoryResults = strongResults.filter(
    (result) => result.documentCategory === "directory",
  );
  const budgetResults = strongResults.filter((result) =>
    ["budget", "procurement"].includes(result.documentCategory),
  );
  const strategyResults = strongResults.filter((result) =>
    ["strategy", "budget"].includes(result.documentCategory),
  );

  const recommendations =
    directoryResults.length > 0
      ? buildRecommendations(directoryResults, actionableDirectoryResults, company, companyTokens)
      : [
          {
            rank: 1,
            agencyOrOffice: NOT_FOUND_MESSAGE,
            evidenceLevel: "not_found",
            evidenceLabel: NOT_FOUND_MESSAGE,
            whyItFits: NOT_FOUND_MESSAGE,
            sources: [],
          } satisfies Recommendation,
        ];

  const stakeholderMap = buildStakeholderMap(stakeholderCategoryResults, company, companyTokens);
  const budgetThemes =
    budgetResults.length > 0
      ? buildThemes(budgetResults, "Budget theme")
      : [
          {
            title: NOT_FOUND_MESSAGE,
            explanation: NOT_FOUND_MESSAGE,
            evidenceLevel: "not_found",
            confidence: 0,
            sources: [],
          } satisfies SourceBackedTheme,
        ];
  const strategicAlignment =
    strategyResults.length > 0
      ? buildThemes(strategyResults, "Strategic alignment")
      : [
          {
            title: NOT_FOUND_MESSAGE,
            explanation: NOT_FOUND_MESSAGE,
            evidenceLevel: "not_found",
            confidence: 0,
            sources: [],
          } satisfies SourceBackedTheme,
        ];

  return {
    inputMode: args.inputMode,
    companyName: company.companyName,
    companySummary: company.companySummary,
    technologyCategory: company.technologyCategory,
    deploymentEnvironment: company.deploymentEnvironment,
    targetCustomer: company.targetCustomer,
    defenseRelevance: company.defenseRelevance,
    capabilityTags: company.capabilityTags,
    missionAreas: company.missionAreas,
    recommendations,
    stakeholderMap,
    budgetThemes,
    strategicAlignment,
    sourceCitations: uniquePassages(recommendations, stakeholderMap, budgetThemes, strategicAlignment),
    methodologyNotes: [
      "Recommendations are produced from local retrieval over the four provided PDFs.",
      "The app does not invent agencies, contacts, offices, budget lines, or outreach roles.",
      "Budget documents indicate alignment themes and procurement lines, not guaranteed funding availability.",
      "The DoW Directory is not an official U.S. government publication and may be outdated.",
    ],
  } satisfies GovernmentAdoptionReport;
}
