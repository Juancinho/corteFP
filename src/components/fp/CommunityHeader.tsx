import Link from "next/link";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";

import { CommunitySilhouette } from "@/components/map/CommunitySilhouette";
import { EscalaBadge, SampleBadge } from "@/components/fp/Badges";
import type { CcaaMetadata } from "@/data/ccaa-metadata";
import { formatFecha } from "@/lib/format";
import type { ResumenComunidad } from "@/types/fp";

export function BreadcrumbComunidad({ nombre }: { nombre: string }) {
  return (
    <nav
      aria-label="Migas de pan"
      className="flex flex-wrap items-center gap-1 text-[12.5px] text-muted-foreground"
    >
      <Link href="/" className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground">
        Inicio
      </Link>
      <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
      <Link
        href="/comunidades"
        className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
      >
        Comunidades
      </Link>
      <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
      <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
        {nombre}
      </span>
    </nav>
  );
}

export function CommunityHeader({
  meta,
  resumen,
}: {
  meta: CcaaMetadata;
  resumen: ResumenComunidad;
}) {
  return (
    <section className="shell pt-24 sm:pt-32 lg:pt-36">
      <BreadcrumbComunidad nombre={meta.nombre} />

      <div className="mt-3.5 grid items-center gap-6 sm:mt-5 sm:gap-7 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-12">
        <div className="min-w-0">
          <h1 className="display-title text-[clamp(2.65rem,11.5vw,5.4rem)] text-foreground">
            {meta.nombre}
          </h1>

          <p className="mt-2.5 max-w-[620px] text-[15px] leading-[1.55] text-muted-foreground sm:mt-4 sm:text-[16px] sm:leading-[1.6]">
            <span className="sm:hidden">
              Notas de corte de FP en {meta.nombre}. Filtra por grado, familia o centro y compara
              con tu nota.
            </span>
            <span className="hidden sm:inline">
              Notas de corte de Formación Profesional en {meta.nombre}. Filtra por grado, familia,
              centro o vía de acceso y compara cada corte con tu nota.
            </span>
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-muted-foreground sm:mt-5 sm:gap-x-4 sm:gap-y-2 sm:text-[12.5px]">
            {resumen.isSampleData && <SampleBadge />}
            {meta.escalaHabitual !== 10 && <EscalaBadge escalaMaxima={meta.escalaHabitual} />}
            <span>
              {resumen.curso?.includes("·") ? "Cursos" : "Curso"} {resumen.curso ?? "-"}
              {resumen.fechaActualizacion ? ` · actualizado el ${formatFecha(resumen.fechaActualizacion)}` : ""}
            </span>
            <a
              href={meta.portalOficial.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-8 items-center gap-1.5 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
            >
              Portal oficial
              <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>

        {/* Silueta vectorial de la comunidad */}
        <div
          className="relative hidden aspect-[256/170] items-center justify-center overflow-hidden rounded-[24px] lg:flex"
          style={{
            background: `linear-gradient(145deg, color-mix(in srgb, ${meta.color} 11%, var(--surface-solid)) 0%, var(--surface-soft) 78%)`,
          }}
          aria-hidden="true"
        >
          <CommunitySilhouette
            meta={meta}
            className="relative w-[62%] drop-shadow-[0_14px_18px_rgba(11,19,36,0.14)]"
          />
          <span className="absolute bottom-3.5 left-4 text-[11.5px] font-medium text-[var(--ink-soft)]">
            {meta.codigoIso}
            <span className="mx-1.5 text-muted-foreground">·</span>
            {meta.capital}
          </span>
        </div>
      </div>

      {/* Nota informativa del baremo autonómico: desplegable en móvil, visible en escritorio */}
      <details className="group mt-5 rounded-2xl border border-border bg-[color-mix(in_srgb,var(--surface-solid)_62%,transparent)] px-3.5 py-2.5 lg:hidden">
        <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-3 text-[12.5px] font-semibold text-foreground [&::-webkit-details-marker]:hidden">
          <span>
            Cómo funciona la escala
            <span className="ml-1.5 font-normal text-muted-foreground">
              · {meta.escalaHabitual === 10 ? "sobre 10" : `sobre ${meta.escalaHabitual}`}
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <p className="mt-2 border-t border-border pt-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
          {meta.sistemaBaremo}
        </p>
      </details>

      <div className="mt-8 hidden border-y border-border py-4 lg:flex lg:items-start lg:gap-8">
        <p className="shrink-0 text-[13px] font-semibold text-foreground">
          Cómo funciona la escala
        </p>
        <p className="mt-1.5 max-w-[900px] text-[13px] leading-relaxed text-muted-foreground sm:mt-0">
          {meta.sistemaBaremo}
        </p>
      </div>
    </section>
  );
}
