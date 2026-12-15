export default function Loading() {
  return (
    <div className="page-top shell pt-28 sm:pt-32 lg:pt-36" aria-busy="true" aria-label="Cargando página">
      <div className="h-4 w-36 animate-pulse rounded-md bg-secondary" />
      <div className="mt-6 h-12 w-[min(70vw,420px)] animate-pulse rounded-2xl bg-secondary sm:h-16" />
      <div className="mt-4 h-4 w-[min(88vw,560px)] animate-pulse rounded-md bg-secondary" />
      <div className="mt-3 h-4 w-[min(72vw,420px)] animate-pulse rounded-md bg-secondary" />
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-28 animate-pulse rounded-2xl bg-secondary/70" />
        <div className="h-28 animate-pulse rounded-2xl bg-secondary/70" />
        <div className="h-28 animate-pulse rounded-2xl bg-secondary/70" />
      </div>
    </div>
  );
}
