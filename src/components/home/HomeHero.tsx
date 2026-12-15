"use client";

import Link from "next/link";
import { MotionConfig, motion } from "motion/react";
import { ArrowDown, MapPin } from "lucide-react";

import { HeroSearchTrigger } from "@/components/search/GlobalSearch";
import { formatEntero } from "@/lib/format";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 30 };

export interface CoberturaHome {
  comunidadesConDatos: number;
  totalComunidades: number;
  registros: number;
  ciclos: number;
  centros: number;
  hayDatosEjemplo: boolean;
  hayDatosReales: boolean;
  catalogoTotal: number;
}

const INDICE = [
  { href: "#explorador", numero: "01", label: "Comunidades" },
  { href: "#familias", numero: "02", label: "Familias profesionales" },
  { href: "#ciclos", numero: "03", label: "Ciclos con más oferta" },
  { href: "/ciclos", numero: "04", label: "Catálogo de ciclos" },
] as const;

export function HomeHero({ cobertura }: { cobertura: CoberturaHome }) {
  return (
    <MotionConfig reducedMotion="user">
      <section className="page-top relative pt-28 pb-2 sm:pt-32 lg:pt-36">
      <div className="shell grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-12">
        <div className="min-w-0">
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING}
            className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--ink-soft)] sm:gap-2.5 sm:text-[13px]"
          >
            <span className="size-1.5 rounded-full bg-[var(--accent-strong)]" aria-hidden="true" />
            Últimos cortes publicados de Formación Profesional en España
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING, delay: 0.03 }}
            className="display-title mt-3 text-[clamp(2.75rem,13.5vw,6.1rem)] text-foreground sm:mt-5"
          >
            ¿Te acercas al último corte?
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING, delay: 0.08 }}
            className="mt-3 max-w-[560px] text-[15px] leading-[1.55] text-muted-foreground sm:mt-5 sm:text-[17px] sm:leading-[1.6]"
          >
            <span className="sm:hidden">
              Los {cobertura.catalogoTotal} ciclos oficiales de FP, con cortes publicados donde hay
              datos. Elige comunidad y compara tu nota con el último corte.
            </span>
            <span className="hidden sm:inline">
              Los {cobertura.catalogoTotal} ciclos oficiales de FP, con últimos cortes publicados
              donde hay datos disponibles. Elige una comunidad, encuentra tu ciclo y compara tu
              nota con el corte de referencia.
            </span>
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING, delay: 0.13 }}
            className="mt-5 flex max-w-[720px] flex-col gap-2.5 sm:mt-7 sm:flex-row sm:flex-wrap sm:items-center"
          >
            <div className="min-w-0 flex-1 sm:min-w-[240px]">
              <HeroSearchTrigger />
            </div>
            <Link
              href="/donde-me-da-la-nota"
              prefetch={false}
              className="cta-button cta-primary shrink-0 self-start sm:self-auto"
            >
              ¿Dónde me da la nota?
            </Link>
            <a href="#explorador" className="cta-button cta-ghost shrink-0 self-start sm:self-auto">
              Ver el mapa
              <ArrowDown className="size-4" />
            </a>
            <a href="/cerca" className="cta-button cta-ghost shrink-0 self-start sm:self-auto">
              <MapPin className="size-4" aria-hidden="true" />
              Centros cerca de mí
            </a>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ ...SPRING, delay: 0.2 }}
            className="mt-3 text-[12px] leading-relaxed text-muted-foreground sm:mt-3.5 sm:text-[12.5px]"
          >
            {cobertura.comunidadesConDatos} comunidades con datos ·{" "}
            <span className="tnum">{formatEntero(cobertura.registros)}</span> registros
            <span className="hidden sm:inline">
              {" "}
              ·{" "}
              <kbd className="rounded border border-border bg-transparent px-1.5 py-0.5 font-sans text-[10.5px] font-medium whitespace-nowrap text-[var(--ink-soft)]">
                ⌘K
              </kbd>{" "}
              /{" "}
              <kbd className="rounded border border-border bg-transparent px-1.5 py-0.5 font-sans text-[10.5px] font-medium whitespace-nowrap text-[var(--ink-soft)]">
                Ctrl K
              </kbd>{" "}
              para buscar
            </span>
          </motion.p>
        </div>

        <motion.nav
          aria-label="En esta página"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ ...SPRING, delay: 0.22 }}
          className="hidden flex-col items-end gap-1 lg:flex"
        >
          {INDICE.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="group flex items-baseline gap-3 rounded-lg px-2 py-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
            >
              <span className="tnum text-[11px] font-medium text-[var(--ink-faint)]">{item.numero}</span>
              <span className="font-medium">{item.label}</span>
            </a>
          ))}
        </motion.nav>
      </div>
      </section>
    </MotionConfig>
  );
}
