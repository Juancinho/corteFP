"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Search } from "lucide-react";
import { Glass } from "glisse";

import { BrandMark, BrandWordmark } from "@/components/layout/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { useCompare } from "@/components/providers/CompareProvider";
import { useSearch } from "@/components/search/GlobalSearch";
import { cn } from "@/lib/utils";

const ENLACES = [
  { href: "/", label: "Inicio", match: (path: string) => path === "/" },
  {
    href: "/comunidades",
    label: "Comunidades",
    match: (path: string) => path.startsWith("/comunidades"),
  },
  {
    href: "/comparar",
    label: "Comparar",
    match: (path: string) => path.startsWith("/comparar"),
  },
] as const;

export function FloatingNavbar() {
  const pathname = usePathname();
  const { openSearch, prefetchSearch } = useSearch();
  const { items: compareItems, hydrated } = useCompare();

  const rutaActiva =
    ENLACES.find((enlace) => enlace.match(pathname))?.href ?? (pathname === "/" ? "/" : null);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 sm:pt-4">
      <Glass
        variant="regular"
        className="pointer-events-auto flex w-full max-w-[1060px] items-center gap-1 rounded-full p-1.5 pr-2 pl-1.5 sm:gap-2 sm:p-2"
        style={{ borderRadius: 999 }}
      >
        <Link
          href="/"
          prefetch={pathname !== "/"}
          aria-label="CorteFP · Inicio"
          className="flex shrink-0 items-center gap-1.5 rounded-full p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:gap-2 sm:p-1"
        >
          <BrandMark className="size-8" />
          <BrandWordmark className="hidden text-[16.5px] sm:inline" />
        </Link>

        <nav aria-label="Navegación principal" className="mx-auto flex min-w-0 items-center gap-0.5 sm:gap-1">
          {ENLACES.map((enlace) => {
            const activo = rutaActiva === enlace.href;
            return (
              <Link
                key={enlace.href}
                href={enlace.href}
                prefetch={!activo}
                aria-current={activo ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-1 rounded-full px-1.5 py-2 text-[11.5px] font-medium tracking-[-0.01em] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 min-[380px]:px-2 min-[380px]:text-[12px] sm:gap-1.5 sm:px-3.5 sm:text-[13px]",
                  activo ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {activo && (
                  <motion.span
                    layoutId="nav-active-pill"
                    className="absolute inset-0 -z-10 rounded-full border border-border bg-[color-mix(in_srgb,var(--surface-solid)_62%,transparent)] shadow-[0_1px_2px_rgba(11,19,36,0.06)]"
                    transition={{ type: "spring", stiffness: 320, damping: 30 }}
                  />
                )}
                <span>{enlace.label}</span>
                {enlace.href === "/comparar" && hydrated && compareItems.length > 0 && (
                  <span
                    className="tnum absolute -top-0.5 -right-0.5 z-10 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-strong)] px-0.5 text-[9.5px] font-bold text-white sm:static sm:h-[18px] sm:min-w-[18px] sm:px-1 sm:text-[10px] dark:text-neutral-950"
                    aria-label={`${compareItems.length} elementos en el comparador`}
                  >
                    {compareItems.length}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            aria-label="Abrir búsqueda global (Cmd o Ctrl + K)"
            title="Buscar · ⌘K / Ctrl K"
            onClick={() => openSearch()}
            onPointerEnter={prefetchSearch}
            onPointerDown={prefetchSearch}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors outline-none hover:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95"
          >
            <Search className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
          </button>
          <span className="hidden min-[360px]:block">
            <ThemeToggle />
          </span>
        </div>
      </Glass>
    </header>
  );
}
