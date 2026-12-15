import Link from "next/link";
import { ArrowUpRight, ExternalLink } from "lucide-react";

import { BreadcrumbComunidad } from "@/components/fp/CommunityHeader";
import { CommunitySilhouette } from "@/components/map/CommunitySilhouette";
import { getResumenesComunidades } from "@/data/repository";
import type { CcaaMetadata } from "@/data/ccaa-metadata";
import { AVISO_BAREMO } from "@/lib/copy";
import type { ResumenComunidad } from "@/types/fp";

export function EmptyCommunity({
  meta,
  resumen,
}: {
  meta: CcaaMetadata;
  resumen: ResumenComunidad;
}) {
  const conDatos = getResumenesComunidades().filter((r) => r.tieneDatos).length;

  return (
    <section className="page-top shell pt-28 sm:pt-32 lg:pt-36">
      <BreadcrumbComunidad nombre={meta.nombre} />

      <div className="mt-5 grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12">
        <div className="min-w-0">
          <h1 className="display-title text-[clamp(3rem,8vw,5.4rem)] text-foreground">
            {meta.nombre}
          </h1>
          <p className="mt-4 max-w-[600px] text-[16px] leading-[1.6] text-muted-foreground">
            Todavía no hay datos públicos de cortes cargados de Formación Profesional de{" "}
            {meta.nombre}. No rellenamos el hueco con cifras sin fuente: te explicamos por qué y te
            llevamos al canal oficial.
          </p>
          {meta.motivoSinNotas && (
            <p className="mt-3 max-w-[600px] text-[14px] leading-[1.65] text-foreground">
              {meta.motivoSinNotas}
            </p>
          )}

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            <a
              href={meta.portalAdmision.url}
              target="_blank"
              rel="noopener noreferrer"
              className="cta-button cta-primary"
            >
              Consultar la admisión oficial
              <ExternalLink className="size-4" />
            </a>
            <a
              href={meta.portalOficial.url}
              target="_blank"
              rel="noopener noreferrer"
              className="cta-button cta-ghost"
            >
              Portal oficial de FP
              <ArrowUpRight className="size-4" />
            </a>
          </div>
          <p className="mt-3.5 text-[12.5px] text-muted-foreground">
            Fuente oficial: {meta.portalAdmision.nombre}.
          </p>
        </div>

        <div
          className="relative hidden aspect-[256/170] items-center justify-center overflow-hidden rounded-[18px] border border-black/[0.06] bg-[var(--surface-soft)] lg:flex dark:border-white/[0.06]"
          aria-hidden="true"
        >
          <CommunitySilhouette
            meta={meta}
            variant="mono"
            className="relative w-[60%] text-foreground/20"
          />
          <span className="absolute bottom-3 left-3.5 text-[11px] font-medium text-[var(--ink-soft)]">
            {meta.codigoIso}
            <span className="mx-1.5 text-muted-foreground">·</span>
            {meta.capital}
          </span>
        </div>
      </div>

      <div className="mt-8 border-y border-border py-4 sm:flex sm:items-start sm:gap-8">
        <p className="shrink-0 text-[13px] font-semibold text-foreground">
          Escala habitual · sobre {meta.escalaHabitual}
        </p>
        <p className="mt-1.5 max-w-[900px] text-[13px] leading-relaxed text-muted-foreground sm:mt-0">
          {meta.sistemaBaremo} <span className="block text-[11.5px]">{AVISO_BAREMO}</span>
        </p>
      </div>

      <div className="mt-6 flex flex-col justify-between gap-4 text-[12.5px] leading-relaxed text-muted-foreground sm:flex-row sm:gap-10">
        <p className="max-w-[440px]">
          Mientras tanto, puedes explorar las {conDatos} comunidades que ya tienen datos cargados.{" "}
          <Link
            href="/"
            className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
          >
            Volver al mapa
          </Link>
          .
        </p>
        <p className="max-w-[470px]">
          Los cortes publicados son orientativos y pueden cambiar cada curso. Consulta siempre la
          convocatoria oficial; la metodología y las fuentes están en{" "}
          <Link
            href="/fuentes"
            className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
          >
            fuentes oficiales
          </Link>
          .
        </p>
      </div>

      <p className="sr-only">
        {resumen.nombreOficial}. Esta comunidad no tiene registros de últimos cortes publicados
        cargados.
      </p>
    </section>
  );
}
