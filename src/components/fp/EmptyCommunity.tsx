import Link from "next/link";
import { ArrowUpRight, ExternalLink } from "lucide-react";

import { BreadcrumbComunidad } from "@/components/fp/CommunityHeader";
import { CommunitySilhouette } from "@/components/map/CommunitySilhouette";
import { getResumenesComunidades } from "@/data/repository";
import type { CcaaMetadata } from "@/data/ccaa-metadata";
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
    <section className="shell pt-28 sm:pt-32 lg:pt-36">
      <BreadcrumbComunidad nombre={meta.nombre} />

      <div className="mt-5 grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12">
        <div className="min-w-0">
          <h1 className="display-title text-[clamp(3rem,8vw,5.4rem)] text-foreground">
            {meta.nombre}
          </h1>
          <p className="mt-4 max-w-[600px] text-[16px] leading-[1.6] text-muted-foreground">
            Todavía no hay notas de corte públicas cargadas de Formación Profesional de{" "}
            {meta.nombre}. No vamos a rellenar el hueco con cifras inventadas: te explicamos por
            qué y te llevamos al canal oficial.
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
              Admisión y notas en la web oficial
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
          className="relative hidden aspect-[256/170] items-center justify-center overflow-hidden rounded-[24px] lg:flex"
          style={{
            background: `linear-gradient(145deg, color-mix(in srgb, ${meta.color} 12%, var(--surface-solid)) 0%, var(--surface-soft) 78%)`,
          }}
          aria-hidden="true"
        >
          <CommunitySilhouette
            meta={meta}
            className="relative w-[64%] opacity-90 drop-shadow-[0_14px_18px_rgba(11,19,36,0.14)]"
          />
          <span className="absolute bottom-3.5 left-4 text-[11.5px] font-medium text-[var(--ink-soft)]">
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
          {meta.sistemaBaremo}
        </p>
      </div>

      <div className="mt-6 flex flex-col justify-between gap-4 text-[12.5px] leading-relaxed text-muted-foreground sm:flex-row sm:gap-10">
        <p className="max-w-[440px]">
          Mientras tanto, puedes explorar las {conDatos} comunidades que ya tienen notas
          cargadas.{" "}
          <Link
            href="/"
            className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
          >
            Volver al mapa
          </Link>
          .
        </p>
        <p className="max-w-[470px]">
          ¿Tienes el archivo oficial? Descarga el CSV o JSON de {meta.nombre}, valídalo con{" "}
          <code className="rounded bg-[var(--surface-solid)] px-1.5 py-0.5 text-[11.5px] text-foreground">
            npm run data:validate
          </code>{" "}
          y guárdalo como{" "}
          <code className="rounded bg-[var(--surface-solid)] px-1.5 py-0.5 text-[11.5px] text-foreground">
            data/ccaa/{meta.id}.json
          </code>
          .
        </p>
      </div>

      <p className="sr-only">
        {resumen.nombreOficial}. Esta comunidad no tiene registros de notas de corte cargados.
      </p>
    </section>
  );
}
