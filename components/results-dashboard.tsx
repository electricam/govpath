import {
  ArrowUpRight,
  Building2,
  Compass,
  FileSearch,
  FolderKanban,
  ShieldCheck,
} from "lucide-react";

import { EvidenceBadge } from "@/components/evidence-badge";
import { SourceCitation } from "@/components/source-citation";
import type {
  GovernmentAdoptionReport,
  StakeholderCategory,
  StakeholderMapEntry,
} from "@/types/govpath";

function TagList({ items }: { items: string[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-400">Not found in the provided source documents.</p>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span
          key={item}
          className="rounded-full border border-white/10 bg-white/8 px-3 py-1.5 text-sm text-slate-100"
        >
          {item}
        </span>
      ))}
    </div>
  );
}

function buildStakeholderBadge(entry: StakeholderMapEntry) {
  const acronymMatch = entry.organization.match(/\(([A-Z0-9/& -]{2,})\)/);

  if (acronymMatch) {
    return acronymMatch[1].replace(/\s+/g, "");
  }

  const words = entry.organization
    .split(/\s+/)
    .filter((word) => word.length > 2 && !["of", "and", "for", "the"].includes(word.toLowerCase()));
  const initials = words.map((word) => word[0]).join("").slice(0, 10).toUpperCase();

  return initials || entry.organization.slice(0, 12).toUpperCase();
}

const stakeholderCategoryMeta: Record<
  StakeholderCategory,
  { label: string; description: string }
> = {
  buyer: {
    label: "Buyer",
    description: "Acquisition owners and portfolio leaders who can decide where the funding path lives.",
  },
  technical_validator: {
    label: "Technical Validator",
    description: "People who can pressure-test technical fit, mission relevance, and credibility.",
  },
  transition_sponsor: {
    label: "Transition Sponsor",
    description: "Sponsors who can help move a prototype into pilots, SBIR/STTR follow-on, or transition lanes.",
  },
  operator_end_user: {
    label: "Operator End-User",
    description: "Operational stakeholders who validate field pull and whether the problem is real for users.",
  },
};

function stakeholderCategoryOrder(category: StakeholderCategory) {
  if (category === "buyer") {
    return 0;
  }

  if (category === "technical_validator") {
    return 1;
  }

  if (category === "transition_sponsor") {
    return 2;
  }

  return 3;
}

function groupStakeholders(entries: StakeholderMapEntry[]) {
  const groups = new Map<StakeholderCategory, StakeholderMapEntry[]>();

  for (const entry of [...entries].sort((left, right) => stakeholderCategoryOrder(left.category) - stakeholderCategoryOrder(right.category))) {
    const current = groups.get(entry.category) ?? [];
    current.push(entry);
    groups.set(entry.category, current);
  }

  return groups;
}

function StakeholderCard({ entry }: { entry: StakeholderMapEntry }) {
  return (
    <article className="rounded-[1.75rem] border border-white/10 bg-[rgba(255,255,255,0.04)] p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-full border border-white/10 bg-white px-3 py-1 text-[11px] font-medium tracking-[0.2em] text-slate-900 uppercase">
          {buildStakeholderBadge(entry)}
        </span>
        <EvidenceBadge level={entry.evidenceLevel} />
      </div>
      <div className="mt-4">
        <p className="text-2xl font-semibold text-white">{entry.name}</p>
        <p className="mt-2 text-sm leading-6 text-slate-200">{entry.title}</p>
        <p className="mt-2 text-xs uppercase tracking-[0.18em] text-slate-400">
          {entry.organization}
        </p>
      </div>
      <div className="mt-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-white">Why this person matters:</p>
          <p className="mt-2 text-sm leading-6 text-slate-300">{entry.whyThisPersonMatters}</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">How to use them:</p>
          <p className="mt-2 text-sm leading-6 text-slate-300">{entry.howToUseThem}</p>
        </div>
      </div>
      <div className="mt-5 space-y-3 text-sm">
        {entry.evidenceHref ? (
          <a
            href={entry.evidenceHref}
            target="_blank"
            rel="noreferrer"
            className="block font-medium text-[var(--accent)] transition hover:text-[#b6ddff]"
          >
            {entry.evidenceLabel}
          </a>
        ) : (
          <p className="text-slate-300">{entry.evidenceLabel}</p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          {entry.contactEmail ? (
            <a
              href={`mailto:${entry.contactEmail}`}
              className="font-medium text-[var(--accent)] transition hover:text-[#b6ddff]"
            >
              {entry.contactEmail}
            </a>
          ) : null}
          {entry.resourceHref ? (
            <a
              href={entry.resourceHref}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[var(--accent)] transition hover:text-[#b6ddff]"
            >
              {entry.resourceLabel || "Open cited page"}
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function ResultsDashboard({ report }: { report: GovernmentAdoptionReport }) {
  const stakeholderGroups = groupStakeholders(report.stakeholderMap);

  return (
    <section className="space-y-8">
      <div className="surface-card rounded-[2rem] p-6">
        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <p className="section-title">Government Adoption Pathway Report</p>
            <h2 className="mt-3 text-3xl font-semibold text-white">{report.companyName}</h2>
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-200">
              {report.companySummary}
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                ["Technology category", report.technologyCategory],
                ["Deployment environment", report.deploymentEnvironment],
                ["Target customer", report.targetCustomer],
                ["Defense relevance", report.defenseRelevance],
              ].map(([label, value]) => (
                <div key={label} className="rounded-3xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">{label}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-100">{value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[1.75rem] border border-[var(--line-strong)] bg-[rgba(17,39,67,0.78)] p-5">
            <div className="flex items-center gap-3 text-white">
              <ShieldCheck className="h-5 w-5 text-[var(--success)]" />
              <p className="text-lg font-semibold">Source-grounded posture</p>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-200">
              This report only recommends agencies, offices, budget themes, and stakeholders that were
              supported by retrieved passages from the provided source set.
            </p>
            <div className="mt-5 space-y-4">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Capability tags</p>
                <div className="mt-3">
                  <TagList items={report.capabilityTags} />
                </div>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Mission areas</p>
                <div className="mt-3">
                  <TagList items={report.missionAreas} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <section className="surface-card rounded-[2rem] p-6">
        <div className="flex items-center gap-3">
          <Building2 className="h-5 w-5 text-[var(--accent)]" />
          <div>
            <p className="section-title">Ranked Recommendations</p>
            <h3 className="mt-2 text-2xl font-semibold text-white">Best-fit agencies and offices</h3>
          </div>
        </div>
        <div className="mt-6 overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="border-b border-white/10 text-xs uppercase tracking-[0.18em] text-slate-400">
              <tr>
                {["Rank", "Agency / Office", "Evidence", "Why it fits"].map(
                  (heading) => (
                    <th key={heading} className="px-3 py-3 font-medium">
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {report.recommendations.map((recommendation) => (
                <tr key={`${recommendation.rank}-${recommendation.agencyOrOffice}`} className="align-top">
                  <td className="px-3 py-4 font-mono text-sm text-slate-300">{recommendation.rank}</td>
                  <td className="px-3 py-4 text-sm font-semibold text-white">
                    {recommendation.agencyOrOffice}
                  </td>
                  <td className="px-3 py-4">
                    <div className="space-y-3">
                      <EvidenceBadge level={recommendation.evidenceLevel} />
                      {recommendation.evidenceHref ? (
                        <a
                          href={recommendation.evidenceHref}
                          target="_blank"
                          rel="noreferrer"
                          className="block text-sm text-[var(--accent)] transition hover:text-[#b6ddff]"
                        >
                          {recommendation.evidenceLabel}
                        </a>
                      ) : (
                        <p className="text-sm text-slate-300">{recommendation.evidenceLabel}</p>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-4 text-sm leading-6 text-slate-200">
                    {recommendation.whyItFits}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface-card rounded-[2rem] p-6">
        <div className="flex items-center gap-3">
          <FolderKanban className="h-5 w-5 text-[var(--accent)]" />
          <div>
            <p className="section-title">Stakeholder Map</p>
            <h3 className="mt-2 text-2xl font-semibold text-white">
              Buyer, validator, transition, and operator lanes
            </h3>
          </div>
        </div>
        {report.stakeholderMap.length > 0 ? (
          <div className="mt-6 space-y-8">
            {Object.entries(stakeholderCategoryMeta)
              .filter(([category]) => stakeholderGroups.get(category as StakeholderCategory)?.length)
              .map(([category, meta]) => (
                <div key={category} className="space-y-4">
                  <div className="max-w-3xl">
                    <p className="text-xs uppercase tracking-[0.2em] text-[var(--accent)]">
                      {meta.label}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{meta.description}</p>
                  </div>
                  <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
                    {(stakeholderGroups.get(category as StakeholderCategory) ?? []).map((entry) => (
                      <StakeholderCard key={entry.id} entry={entry} />
                    ))}
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <p className="mt-5 text-sm text-slate-400">Not found in the provided source documents.</p>
        )}
      </section>

      <div className="grid gap-8 xl:grid-cols-2">
        <section className="surface-card rounded-[2rem] p-6">
          <div className="flex items-center gap-3">
            <ArrowUpRight className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <p className="section-title">Budget Link</p>
              <h3 className="mt-2 text-2xl font-semibold text-white">Relevant budget themes</h3>
            </div>
          </div>
          <div className="mt-5 space-y-4">
            {report.budgetThemes.map((theme) => (
              <div
                key={`${theme.title}-${theme.sources[0]?.id ?? "none"}`}
                className="rounded-3xl border border-white/10 bg-white/5 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-white">{theme.title}</p>
                  <EvidenceBadge level={theme.evidenceLevel} />
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-300">{theme.explanation}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="surface-card rounded-[2rem] p-6">
          <div className="flex items-center gap-3">
            <Compass className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <p className="section-title">Strategic Alignment</p>
              <h3 className="mt-2 text-2xl font-semibold text-white">Mission-priority support</h3>
            </div>
          </div>
          <div className="mt-5 space-y-4">
            {report.strategicAlignment.map((theme) => (
              <div
                key={`${theme.title}-${theme.sources[0]?.id ?? "none"}`}
                className="rounded-3xl border border-white/10 bg-white/5 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-white">{theme.title}</p>
                  <EvidenceBadge level={theme.evidenceLevel} />
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-300">{theme.explanation}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="surface-card rounded-[2rem] p-6">
        <div className="flex items-center gap-3">
          <FileSearch className="h-5 w-5 text-[var(--accent)]" />
          <div>
            <p className="section-title">Source Citations</p>
            <h3 className="mt-2 text-2xl font-semibold text-white">
              Retrieved passages behind the report
            </h3>
          </div>
        </div>
        <div className="mt-5 grid gap-4">
          {report.sourceCitations.map((source) => (
            <SourceCitation key={source.id} source={source} />
          ))}
        </div>
      </section>
    </section>
  );
}
