export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="mb-6 flex flex-col gap-1">
      <h1 className="font-heading text-xl text-starlight md:text-2xl">{title}</h1>
      {subtitle && <p className="text-sm text-dust">{subtitle}</p>}
    </header>
  );
}

export function ComingInPhase({ phase, what }: { phase: number; what: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/40 p-6 text-sm text-dust">
      <span className="font-mono text-plasma">Phase {phase}</span> · {what}
    </div>
  );
}

export function ViewSkeleton() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4" aria-busy="true">
      <div className="h-6 w-32 animate-pulse rounded bg-card/60" />
      <div className="h-40 animate-pulse rounded-2xl bg-card/50" />
      <div className="h-16 animate-pulse rounded-xl bg-card/40" />
    </div>
  );
}
