export type SourceDocumentCategory = "directory" | "procurement" | "strategy" | "budget";

export type ReportInputMode =
  | "pasted_text"
  | "uploaded_pdf"
  | "website_url_stub";

export type EvidenceLevel =
  | "direct_source_match"
  | "inferred_from_source"
  | "not_found";

export type SourceDocument = {
  id: string;
  title: string;
  filename: string;
  date?: string;
  category: SourceDocumentCategory;
  usedFor: string[];
  knownLimitation: string;
};

export type SourcePassage = {
  id: string;
  documentId: string;
  documentTitle: string;
  pageNumber?: number;
  lead: string;
  text: string;
  score?: number;
  matchedTerms?: string[];
};

export type Recommendation = {
  rank: number;
  agencyOrOffice: string;
  evidenceLevel: EvidenceLevel;
  evidenceLabel: string;
  evidenceHref?: string;
  whyItFits: string;
  outreachContactName?: string;
  outreachContactTitle?: string;
  outreachContactEmail?: string;
  stakeholderLinkLabel?: string;
  stakeholderLinkHref?: string;
  sources: SourcePassage[];
};

export type StakeholderCategory =
  | "buyer"
  | "technical_validator"
  | "transition_sponsor"
  | "operator_end_user";

export type StakeholderMapEntry = {
  id: string;
  category: StakeholderCategory;
  organization: string;
  name: string;
  title: string;
  whyThisPersonMatters: string;
  howToUseThem: string;
  evidenceLevel: EvidenceLevel;
  evidenceLabel: string;
  evidenceHref?: string;
  contactEmail?: string;
  resourceLabel?: string;
  resourceHref?: string;
  sources: SourcePassage[];
};

export type SourceBackedTheme = {
  title: string;
  explanation: string;
  evidenceLevel: EvidenceLevel;
  confidence: number;
  sources: SourcePassage[];
};

export type CompanyAnalysis = {
  companyName: string;
  companySummary: string;
  technologyCategory: string;
  deploymentEnvironment: string;
  targetCustomer: string;
  defenseRelevance: string;
  capabilityTags: string[];
  missionAreas: string[];
  keywords: string[];
};

export type GovernmentAdoptionReport = {
  inputMode: ReportInputMode;
  companyName: string;
  companySummary: string;
  technologyCategory: string;
  deploymentEnvironment: string;
  targetCustomer: string;
  defenseRelevance: string;
  capabilityTags: string[];
  missionAreas: string[];
  recommendations: Recommendation[];
  stakeholderMap: StakeholderMapEntry[];
  budgetThemes: SourceBackedTheme[];
  strategicAlignment: SourceBackedTheme[];
  sourceCitations: SourcePassage[];
  methodologyNotes: string[];
};

export type IndexedChunk = {
  id: string;
  documentId: string;
  documentTitle: string;
  documentCategory: SourceDocumentCategory;
  pageNumber?: number;
  lead: string;
  text: string;
  tokenCount: number;
  frequencies: Record<string, number>;
};

export type SearchIndex = {
  generatedAt: string;
  averageChunkLength: number;
  chunkCount: number;
  documentFrequencies: Record<string, number>;
  chunks: IndexedChunk[];
};

export type SearchResult = IndexedChunk & {
  score: number;
  matchedTerms: string[];
};
