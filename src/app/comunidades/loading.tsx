export default function LoadingComunidades() {
  return (
    <div className="page-top shell pt-28 sm:pt-32 lg:pt-36" aria-busy="true" aria-label="Cargando comunidades">
      <div className="h-3.5 w-44 animate-pulse rounded-md bg-secondary" />
      <div className="mt-5 h-12 w-[min(64vw,360px)] animate-pulse rounded-2xl bg-secondary sm:h-16" />
      <div className="mt-4 h-4 w-[min(86vw,560px)] animate-pulse rounded-md bg-secondary" />
      <div className="mt-8 h-20 animate-pulse rounded-2xl bg-secondary/70" />
      <div className="mt-5 space-y-2">
        <div className="h-16 animate-pulse rounded-xl bg-secondary/70" />
        <div className="h-16 animate-pulse rounded-xl bg-secondary/70" />
        <div className="h-16 animate-pulse rounded-xl bg-secondary/70" />
        <div className="h-16 animate-pulse rounded-xl bg-secondary/70" />
        <div className="hidden h-16 animate-pulse rounded-xl bg-secondary/70 sm:block" />
      </div>
    </div>
  );
}
