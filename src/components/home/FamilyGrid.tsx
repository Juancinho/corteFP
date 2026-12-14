"use client";

import type { CSSProperties } from "react";
import { motion } from "motion/react";
import { Check } from "lucide-react";

import { FAMILIAS_META } from "@/data/familias";
import type { ResumenFamilia } from "@/types/fp";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 30 };

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.015, delayChildren: 0.02 } },
};

const item = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: SPRING },
};

export function FamilyGrid({
  resumenes,
  catalogoPorFamilia = {},
  selectedSlug,
  onSelect,
}: {
  resumenes: ResumenFamilia[];
  catalogoPorFamilia?: Record<string, number>;
  selectedSlug: string | null;
  onSelect: (slug: string | null) => void;
}) {
  const conteoPorNombre = new Map(resumenes.map((r) => [r.nombre, r]));

  return (
    <motion.div
      variants={container}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.05 }}
      className="grid gap-0.5 sm:grid-cols-2 xl:grid-cols-3"
    >
      {FAMILIAS_META.map((familia) => {
        const conteo = conteoPorNombre.get(familia.nombre);
        const ciclos = conteo?.ciclos ?? 0;
        const oficiales = catalogoPorFamilia[familia.nombre] ?? 0;
        const sinNotasPeroEnCatalogo = ciclos === 0 && oficiales > 0;
        const seleccionada = selectedSlug === familia.id;
        const Icono = familia.icono;

        return (
          <motion.div key={familia.id} variants={item}>
            <button
              type="button"
              aria-pressed={seleccionada}
              onClick={() => onSelect(seleccionada ? null : familia.id)}
              data-selected={seleccionada ? "true" : "false"}
              className="family-row"
              style={{ "--family-color": familia.color } as CSSProperties}
            >
              <span className="family-tile">
                <Icono className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
              </span>

              <span className="min-w-0 text-[13px] leading-[1.3] font-medium tracking-[-0.005em] text-foreground">
                {familia.nombre}
              </span>

              <span className="flex shrink-0 items-center gap-2">
                {!familia.consolidada && (
                  <span className="rounded-md bg-[color-mix(in_srgb,var(--family-color)_11%,transparent)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--family-color)]">
                    Nueva
                  </span>
                )}
                {seleccionada && (
                  <Check className="size-3.5 text-[var(--accent-strong)]" aria-hidden="true" />
                )}
                {sinNotasPeroEnCatalogo ? (
                  <>
                    <span className="tnum inline-flex items-baseline justify-end gap-1 text-[12px] text-muted-foreground">
                      <span className="font-medium text-[var(--ink-soft)]">Sin notas</span>·{" "}
                      {oficiales} {oficiales === 1 ? "oficial" : "oficiales"}
                    </span>
                    <span className="sr-only"> ciclos oficiales sin notas cargadas</span>
                  </>
                ) : (
                  <>
                    <span className="tnum inline-flex min-w-[62px] items-baseline justify-end gap-1 text-[12px] text-muted-foreground">
                      <span className="font-semibold text-[var(--ink-soft)]">{ciclos}</span>
                      {ciclos === 1 ? "ciclo" : "ciclos"}
                    </span>
                    <span className="sr-only"> con datos cargados</span>
                  </>
                )}
              </span>
            </button>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
