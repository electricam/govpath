import { buildSourceDocumentHref } from "@/lib/source-links";
import type { SourcePassage } from "@/types/govpath";

export function SourceCitation({ source }: { source: SourcePassage }) {
  const sourceHref = buildSourceDocumentHref(source.documentId, source.pageNumber);

  return (
    <article className="rounded-3xl border border-white/10 bg-white/5 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-semibold text-white">{source.documentTitle}</p>
        {source.pageNumber ? (
          <span className="rounded-full border border-white/10 px-2 py-1 text-xs text-slate-300">
            Page {source.pageNumber}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-slate-200">{source.lead}</p>
      <p className="mt-3 text-sm leading-6 text-slate-400">{source.text.slice(0, 280)}...</p>
      <a
        href={sourceHref}
        target="_blank"
        rel="noreferrer"
        className="mt-4 inline-flex text-sm font-medium text-[var(--accent)] transition hover:text-[#b6ddff]"
      >
        Open cited page
      </a>
    </article>
  );
}
