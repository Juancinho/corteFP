"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowRight, GitCompareArrows, Trash2, X } from "lucide-react";
import { Glass } from "glisse";

import { MAX_COMPARE, useCompare } from "@/components/providers/CompareProvider";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import { ESTADO_LABEL, GRADO_CORTO } from "@/lib/constants";
import { formatNota } from "@/lib/format";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 30 };

export function CompareDock() {
  const pathname = usePathname();
  const { items, removeItem, clear, undo, notice, hydrated } = useCompare();

  const visible =
    hydrated &&
    !pathname.startsWith("/comparar") &&
    !pathname.startsWith("/mi-lista") &&
    (items.length > 0 || notice?.tipo === "cleared");

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
      {visible && items.length === 0 && notice?.tipo === "cleared" && (
        <motion.div
          key="compare-undo"
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          transition={SPRING}
          className="compare-dock pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))]"
        >
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto flex max-w-full items-center gap-3 rounded-full bg-neutral-950 py-2 pr-1.5 pl-4 text-xs font-medium text-white shadow-xl dark:bg-white dark:text-neutral-950"
          >
            <span className="truncate">Comparador vaciado</span>
            <button
              type="button"
              onClick={undo}
              className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-[11.5px] font-semibold transition-colors hover:bg-white/25 dark:bg-neutral-950/10 dark:hover:bg-neutral-950/20"
            >
              Deshacer
            </button>
          </div>
        </motion.div>
      )}
      {visible && items.length > 0 && (
        <motion.div
          key="compare-dock"
          initial={{ opacity: 0, y: 70, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 70, scale: 0.97 }}
          transition={SPRING}
          className="compare-dock pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-4"
        >
          <div className="pointer-events-auto relative w-full max-w-[880px]">
            <AnimatePresence>
              {notice && (
                <motion.div
                  key={`${notice.tipo}-${notice.mensaje}`}
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={SPRING}
                  className="pointer-events-auto absolute -top-12 left-1/2 z-10 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2.5 rounded-full bg-neutral-950 py-1.5 pr-1.5 pl-4 text-xs font-medium text-white shadow-xl dark:bg-white dark:text-neutral-950"
                >
                  <span className="truncate">{notice.mensaje}</span>
                  {(notice.tipo === "removed" || notice.tipo === "cleared") && (
                    <button
                      type="button"
                      onClick={undo}
                      className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-white/25 dark:bg-neutral-950/10 dark:hover:bg-neutral-950/20"
                    >
                      Deshacer
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <Glass
              variant="regular"
              aria-label="Comparador de ciclos y centros"
              className="flex flex-col gap-2 rounded-[28px] p-2.5 sm:flex-row sm:items-center sm:gap-2.5 sm:p-3"
              style={{ borderRadius: 28 }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--surface-solid)_70%,transparent)] px-3 py-2 text-[11.5px] font-bold text-foreground lg:inline-flex">
                  <GitCompareArrows className="size-3.5 text-[var(--accent-strong)]" />
                  Comparador
                  <span className="tnum text-muted-foreground">
                    {items.length}/{MAX_COMPARE}
                  </span>
                </span>

                <ul className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
                  {items.map((item) => {
                    const meta = getCcaaMeta(item.comunidadId);
                    return (
                      <motion.li
                        key={item.id}
                        layout
                        initial={{ opacity: 0, scale: 0.94 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={SPRING}
                        className="min-w-[172px] flex-1 shrink-0 sm:min-w-0"
                      >
                        <div className="flex min-h-11 items-center gap-2 rounded-[18px] border border-border/75 bg-[color-mix(in_srgb,var(--surface-solid)_72%,transparent)] py-1.5 pr-1.5 pl-2.5">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ background: meta?.color ?? "var(--accent-strong)" }}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11.5px] leading-tight font-semibold text-foreground">
                              {item.registro.ciclo.nombre}
                            </span>
                            <span
                              className="tnum mt-0.5 block truncate text-[10px] leading-tight text-muted-foreground"
                              title={
                                item.registro.admision.notaCorte !== null
                                  ? `Último corte publicado: ${formatNota(item.registro.admision.notaCorte)} sobre ${item.registro.admision.escalaMaxima} · curso ${item.registro.admision.curso}`
                                  : `${ESTADO_LABEL[item.registro.admision.estado]} · curso ${item.registro.admision.curso}`
                              }
                            >
                              {GRADO_CORTO[item.registro.ciclo.grado]} · {item.registro.centro.nombre} ·{" "}
                              {item.registro.admision.notaCorte !== null
                                ? formatNota(item.registro.admision.notaCorte)
                                : ESTADO_LABEL[item.registro.admision.estado]}
                              {item.registro.admision.notaCorte !== null &&
                              item.registro.admision.escalaMaxima !== 10
                                ? `/${item.registro.admision.escalaMaxima}`
                                : ""}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label={`Quitar ${item.registro.ciclo.nombre} de ${item.registro.centro.nombre} del comparador`}
                            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      </motion.li>
                    );
                  })}
                </ul>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={clear}
                  aria-label="Vaciar comparador"
                  title="Vaciar comparador"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[color-mix(in_srgb,var(--surface-solid)_70%,transparent)] hover:text-foreground"
                >
                  <Trash2 className="size-4" />
                </button>
                <Link
                  href="/comparar"
                  prefetch={false}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent-strong)] px-5 text-[13px] font-semibold text-white shadow-[0_8px_18px_-12px_color-mix(in_srgb,var(--accent-strong)_80%,transparent)] transition-transform active:scale-[0.97] sm:flex-none dark:text-neutral-950"
                >
                  Comparar
                  <span className="tnum inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-black/15 px-1 text-[11px] dark:bg-black/15">
                    {items.length}
                  </span>
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </Glass>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </MotionConfig>
  );
}
