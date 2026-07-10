import type { EvidenceLevel } from "@/types/govpath";

const labels: Record<EvidenceLevel, string> = {
  direct_source_match: "Direct source match",
  inferred_from_source: "Inferred from source",
  not_found: "Not found",
};

const tones: Record<EvidenceLevel, string> = {
  direct_source_match: "border-emerald-300/25 bg-emerald-300/12 text-emerald-100",
  inferred_from_source: "border-amber-300/25 bg-amber-300/12 text-amber-100",
  not_found: "border-rose-300/20 bg-rose-300/10 text-rose-100",
};

export function EvidenceBadge({ level }: { level: EvidenceLevel }) {
  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-[11px] font-medium tracking-[0.18em] uppercase ${tones[level]}`}
    >
      {labels[level]}
    </span>
  );
}
