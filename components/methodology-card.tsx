export function MethodologyCard({ notes }: { notes: string[] }) {
  return (
    <section className="surface-card rounded-[2rem] p-6">
      <p className="section-title">Methodology</p>
      <h3 className="mt-3 text-2xl font-semibold text-white">How GovPath stays source-grounded</h3>
      <div className="mt-5 grid gap-3">
        {notes.map((note) => (
          <div key={note} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
            <p className="text-sm leading-6 text-slate-200">{note}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
