import type { SourceDocument } from "@/types/govpath";

export function SourceLibrary({ documents }: { documents: SourceDocument[] }) {
  return (
    <section className="surface-card rounded-[2rem] p-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="section-title">Source Library</p>
          <h3 className="mt-3 text-2xl font-semibold text-white">Authoritative PDF set used by the MVP</h3>
        </div>
        <p className="max-w-xl text-sm leading-6 text-slate-300">
          Each recommendation must tie back to one of these documents. If support is missing, the
          app explicitly returns a not-found result instead of inventing a pathway.
        </p>
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {documents.map((document) => (
          <article
            key={document.id}
            className="rounded-3xl border border-white/10 bg-white/5 p-5"
          >
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-lg font-semibold text-white">{document.title}</p>
              {document.date ? (
                <span className="rounded-full border border-white/10 px-2 py-1 text-xs text-slate-300">
                  {document.date}
                </span>
              ) : null}
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Used for {document.usedFor.join(", ")}.
            </p>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              Known limitation: {document.knownLimitation}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
