"use client";

import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { Button as GlassButton, Glass } from "glisse";

import { BrandMark, BrandWordmark } from "@/components/layout/Brand";
import { PrefetchLink } from "@/components/layout/PrefetchLink";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { useCompare } from "@/components/providers/CompareProvider";
import { useLista } from "@/components/providers/ListaProvider";
import { useSearch } from "@/components/search/GlobalSearch";
import { cn } from "@/lib/utils";

const ENLACES = [
  { href: "/", label: "Inicio", match: (path: string) => path === "/" },
  {
    href: "/comparar",
    label: "Comparar",
    match: (path: string) => path.startsWith("/comparar"),
  },
  {
    href: "/mi-lista",
    label: "Mi lista",
    match: (path: string) => path.startsWith("/mi-lista"),
  },
] as const;

export function FloatingNavbar() {
  const pathname = usePathname();
  const { openSearch, prefetchSearch } = useSearch();
  const { items: compareItems, hydrated } = useCompare();
  const { items: listaItems, hydrated: listaHydrated } = useLista();

  const rutaActiva =
    ENLACES.find((enlace) => enlace.match(pathname))?.href ?? (pathname === "/" ? "/" : null);

  return (
    <header className="site-navbar pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 sm:pt-4">
      <Glass
        variant="regular"
        className="pointer-events-auto flex w-full max-w-[1060px] items-center gap-1 rounded-full p-1.5 pr-2 pl-1.5 sm:gap-2 sm:p-2"
        style={{ borderRadius: 999 }}
      >
        <PrefetchLink
          href="/"
          aria-label="CorteFP · Inicio"
          className="flex shrink-0 items-center gap-1.5 rounded-full p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:gap-2 sm:p-1"
        >
          <BrandMark className="size-8" />
          <BrandWordmark className="hidden text-[16.5px] sm:inline" />
        </PrefetchLink>

        <nav aria-label="Navegación principal" className="mx-auto flex min-w-0 items-center gap-0.5 sm:gap-1">
          {ENLACES.map((enlace) => {
            const activo = rutaActiva === enlace.href;
            const contador =
              enlace.href === "/comparar"
                ? hydrated
                  ? compareItems.length
                  : 0
                : enlace.href === "/mi-lista"
                  ? listaHydrated
                    ? listaItems.length
                    : 0
                  : 0;
            const etiquetaContador =
              enlace.href === "/comparar" ? "elementos en el comparador" : "elementos en mi lista";
            return (
              <PrefetchLink
                key={enlace.href}
                href={enlace.href}
                aria-current={activo ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-1 rounded-full px-1.5 py-2 text-[11.5px] font-medium tracking-[-0.01em] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 min-[380px]:px-2 min-[380px]:text-[12px] sm:gap-1.5 sm:px-3.5 sm:text-[13px]",
                  activo ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {activo && (
                  <span className="absolute inset-0 -z-10 rounded-full border border-border bg-[color-mix(in_srgb,var(--surface-solid)_62%,transparent)] shadow-[0_1px_2px_rgba(11,19,36,0.06)] animate-in fade-in-0 duration-150" />
                )}
                <span>{enlace.label}</span>
                {contador > 0 && (
                  <span
                    className="tnum absolute -top-0.5 -right-0.5 z-10 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-strong)] px-0.5 text-[9.5px] font-bold text-white sm:static sm:h-[18px] sm:min-w-[18px] sm:px-1 sm:text-[10px] dark:text-neutral-950"
                    aria-label={`${contador} ${etiquetaContador}`}
                  >
                    {contador}
                  </span>
                )}
              </PrefetchLink>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <GlassButton
            icon={<Search />}
            size="lg"
            aria-label="Abrir búsqueda global (Cmd o Ctrl + K)"
            title="Buscar · ⌘K / Ctrl K"
            onClick={() => openSearch()}
            onPointerEnter={prefetchSearch}
            onPointerDown={prefetchSearch}
          />
          <span className="hidden min-[390px]:block">
            <ThemeToggle />
          </span>
        </div>
      </Glass>
    </header>
  );
}
