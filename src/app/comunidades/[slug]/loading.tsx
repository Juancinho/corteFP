export default function LoadingComunidad() {
  return (
    <div className="page-top shell pt-28 sm:pt-32 lg:pt-36" aria-busy="true" aria-label="Cargando comunidad">
      <div className="h-3.5 w-48 animate-pulse rounded-md bg-secondary" />
      <div className="mt-5 grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-12">
        <div>
          <div className="h-14 w-[min(58vw,340px)] animate-pulse rounded-2xl bg-secondary sm:h-20" />
          <div className="mt-4 h-4 w-[min(84vw,520px)] animate-pulse rounded-md bg-secondary" />
          <div className="mt-2.5 h-4 w-[min(62vw,340px)] animate-pulse rounded-md bg-secondary" />
          <div className="mt-5 h-4 w-56 animate-pulse rounded-md bg-secondary" />
        </div>
        <div className="hidden h-[172px] animate-pulse rounded-[24px] bg-secondary/70 lg:block" />
      </div>
      <div className="mt-8 h-12 w-full animate-pulse rounded-2xl bg-secondary" />
      <div className="mt-5 h-12 w-full animate-pulse rounded-full bg-secondary lg:h-14 lg:rounded-[22px]" />
      <div className="mt-6 space-y-3">
        <div className="h-20 animate-pulse rounded-2xl bg-secondary/70" />
        <div className="h-20 animate-pulse rounded-2xl bg-secondary/70" />
        <div className="h-20 animate-pulse rounded-2xl bg-secondary/70" />
      </div>
    </div>
  );
}
