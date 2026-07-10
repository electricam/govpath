export function ConfidenceScore({ value }: { value: number }) {
  return (
    <div className="flex min-w-24 items-center gap-3">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,#6bd6a7,#8bc8ff)]"
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
      <span className="font-mono text-sm text-slate-100">{value}%</span>
    </div>
  );
}
