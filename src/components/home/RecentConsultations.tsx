"use client";

import Link from "next/link";
import { ArrowUpRight, GraduationCap, History, School } from "lucide-react";

import { useRecentHistory } from "@/hooks/use-recent-history";
import { construirHrefEntrada, subtituloEntrada } from "@/lib/recent-history";

const MAX_EN_INICIO = 4;

/**
 * Franja compacta de consultas recientes en Inicio. No se renderiza en SSR ni
 * antes de hidratar: así el HTML estático no depende de `localStorage` y no hay
 * parpadeo; si no hay historial, no ocupa espacio.
 */
export function RecentConsultations() {
  const { hidratado, activo, items } = useRecentHistory();

  if (!hidratado || !activo || items.length === 0) return null;
  const visibles = items.slice(0, MAX_EN_INICIO);

  return (
    <section aria-labelledby="inicio-consultas-recientes" className="shell mt-4 sm:mt-6">
      <div className="flex flex-col gap-2 rounded-[16px] border border-border bg-[var(--surface-soft)] px-3.5 py-2.5 sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-3">
        <div className="flex shrink-0 items-center gap-2">
          <History className="size-3.5 text-[var(--accent-strong)]" aria-hidden="true" />
          <h2
            id="inicio-consultas-recientes"
            className="text-[12px] leading-none font-medium text-muted-foreground"
          >
            Consultas recientes
          </h2>
        </div>

        <ul className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1 sm:flex-wrap">
          {visibles.map((entrada) => {
            const Icono = entrada.tipo === "ciclo" ? GraduationCap : School;
            return (
              <li key={entrada.id} className="min-w-0 shrink-0">
                <Link
                  href={construirHrefEntrada(entrada)}
                  prefetch={false}
                  className="group flex min-h-10 max-w-[250px] items-center gap-2 rounded-lg px-2 py-1.5 transition-colors outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50 sm:max-w-[290px]"
                >
                  <Icono
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] leading-snug font-medium text-foreground transition-colors group-hover:text-[var(--accent-strong)]">
                      {entrada.titulo}
                    </span>
                    <span className="block truncate text-[11px] leading-snug text-muted-foreground">
                      {subtituloEntrada(entrada)}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <Link
          href="/recientes"
          prefetch={false}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 self-start rounded-lg px-1.5 text-[12px] font-medium text-[var(--accent-strong)] underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 sm:self-auto"
        >
          Ver todo
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
