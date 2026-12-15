import Link from "next/link";
import { ArrowRight, ChevronDown, ChevronRight, ExternalLink } from "lucide-react";

import { CommunitySilhouette } from "@/components/map/CommunitySilhouette";
import { EscalaBadge, SampleBadge, VariasEscalasBadge } from "@/components/fp/Badges";
import { getReglaBaremo } from "@/data/baremo-repository";
import type { CcaaMetadata } from "@/data/ccaa-metadata";
import { GRADO_CORTO, GRADO_LABEL, GRADO_ORDEN } from "@/lib/constants";
import { AVISO_BAREMO } from "@/lib/copy";
import {
  etiquetaEscalaRango,
  formatEntero,
  formatFecha,
  formatNota,
} from "@/lib/format";
import type { ReglaBaremo } from "@/types/baremo-base";
import type { ResumenComunidad } from "@/types/fp";

function ExplicacionBaremo({
  meta,
  regla,
}: {
  meta: CcaaMetadata;
  regla: ReglaBaremo | null;
}) {
  const grados = regla
    ? GRADO_ORDEN.flatMap((grado) => {
        const resumen = regla.grados[grado]?.resumen;
        return resumen ? [{ grado, resumen }] : [];
      })
    : [];

  return (
    <div>
      <p className="text-[12.5px] leading-relaxed text-muted-foreground lg:text-[13px]">
        {meta.sistemaBaremo}{" "}
        <span className="block text-[11.5px] text-muted-foreground">{AVISO_BAREMO}</span>
      </p>
      {regla && grados.length > 0 && (
        <>
          <p className="mt-2 text-[11px] font-medium text-foreground">
            Detalle verificado · curso {regla.curso}
          </p>
          <ul className="mt-1 space-y-1 text-[11.5px] leading-relaxed text-muted-foreground lg:text-[12px]">
            {grados.map(({ grado, resumen }) => (
              <li key={grado}>
                <span className="font-medium text-foreground">{GRADO_LABEL[grado]}:</span>{" "}
                {resumen}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function BreadcrumbComunidad({ nombre }: { nombre: string }) {
  return (
    <nav
      aria-label="Migas de pan"
      className="flex flex-wrap items-center gap-1 text-[12.5px] text-muted-foreground"
    >
      <Link
        href="/"
        prefetch={false}
        className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
      >
        Inicio
      </Link>
      <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
      <Link
        href="/comunidades"
        prefetch={false}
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
  const rango = resumen.rangoGeneral;
  const maxCiclosGrado = Math.max(
    1,
    ...GRADO_ORDEN.map((grado) => resumen.porGrado[grado].ciclos),
  );
  const escalasUsadas = new Set<number>();
  for (const grado of GRADO_ORDEN) {
    const rangoGrado = resumen.porGrado[grado].rango;
    if (rangoGrado) {
      escalasUsadas.add(rangoGrado.normalizado ? 10 : rangoGrado.escalaMaxima);
    }
  }
  const escalaUnica = escalasUsadas.size === 1 ? [...escalasUsadas][0] : null;
  const variasEscalas = escalasUsadas.size > 1;
  const reglaBaremo = getReglaBaremo(meta.id);

  return (
    <section className="page-top shell pt-28 sm:pt-32 lg:pt-36">
      <BreadcrumbComunidad nombre={meta.nombre} />

      <div className="mt-3.5 grid items-center gap-6 sm:mt-5 sm:gap-7 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-12">
        <div className="min-w-0">
          <h1 className="display-title text-[clamp(2.65rem,11.5vw,5.4rem)] text-foreground">
            {meta.nombre}
          </h1>

          <p className="mt-2.5 max-w-[620px] text-[15px] leading-[1.55] text-muted-foreground sm:mt-4 sm:text-[16px] sm:leading-[1.6]">
            <span className="sm:hidden">
              Últimos cortes publicados de FP en {meta.nombre}. Filtra por grado, familia o centro y
              compara tu nota con el corte de cada curso.
            </span>
            <span className="hidden sm:inline">
              Últimos cortes publicados de Formación Profesional en {meta.nombre}: consulta cada
              oferta con su curso y escala y compara tu nota con el último corte publicado.
            </span>
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-muted-foreground sm:mt-5 sm:gap-x-4 sm:gap-y-2 sm:text-[12.5px]">
            {resumen.isSampleData && <SampleBadge />}
            {variasEscalas ? (
              <VariasEscalasBadge comunidadId={meta.id} />
            ) : (
              escalaUnica !== null &&
              escalaUnica !== 10 && (
                <EscalaBadge escalaMaxima={escalaUnica} comunidadId={meta.id} />
              )
            )}
            <span>
              {resumen.curso?.includes("·") ? "Cursos de referencia" : "Curso de referencia"}{" "}
              {resumen.curso ?? "-"}
              {resumen.fechaActualizacion
                ? ` · fecha de la referencia: ${formatFecha(resumen.fechaActualizacion)}`
                : ""}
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
            <Link
              href={`/calendario/${meta.id}`}
              prefetch={false}
              className="inline-flex min-h-8 items-center gap-1.5 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
            >
              Calendario de admisión
            </Link>
          </div>
        </div>

        {/* Silueta vectorial de la comunidad, en superficie neutra */}
        <div
          className="relative hidden aspect-[256/170] items-center justify-center overflow-hidden rounded-[18px] border border-black/[0.06] bg-[var(--surface-soft)] lg:flex dark:border-white/[0.06]"
          aria-hidden="true"
        >
          <CommunitySilhouette
            meta={meta}
            variant="mono"
            className="relative w-[58%] text-foreground/20"
          />
          <span className="absolute bottom-3 left-3.5 text-[11px] font-medium text-[var(--ink-soft)]">
            {meta.codigoIso}
            <span className="mx-1.5 text-muted-foreground">·</span>
            {meta.capital}
          </span>
        </div>
      </div>

      {/* Resumen de la comunidad: antes vivía en el panel del mapa; ahora se
          muestra aquí sin añadir un clic intermedio antes de los ciclos. */}
      <section aria-label="Resumen de la comunidad" className="mt-6 border-y border-border">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 py-4 sm:grid-cols-4">
          <div>
            <dt className="text-[11.5px] text-muted-foreground">Ciclos</dt>
            <dd className="tnum mt-0.5 text-[20px] leading-none font-semibold tracking-[-0.03em] text-foreground">
              {formatEntero(resumen.totalCiclos)}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-muted-foreground">Centros</dt>
            <dd className="tnum mt-0.5 text-[20px] leading-none font-semibold tracking-[-0.03em] text-foreground">
              {formatEntero(resumen.totalCentros)}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-muted-foreground">Registros</dt>
            <dd className="tnum mt-0.5 text-[20px] leading-none font-semibold tracking-[-0.03em] text-foreground">
              {formatEntero(resumen.totalRegistros)}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-muted-foreground">Rango de cortes publicados</dt>
            <dd className="tnum mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-[20px] leading-none font-semibold tracking-[-0.03em] text-foreground">
              {rango
                ? `${formatNota(rango.min)}–${formatNota(rango.max)}`
                : "Sin corte numérico publicado"}
              {rango && (
                <span className="text-[11.5px] font-medium tracking-normal text-muted-foreground">
                  {etiquetaEscalaRango(rango)}
                </span>
              )}
            </dd>
          </div>
        </dl>

        <div className="grid grid-cols-2 gap-x-5 gap-y-3 border-t border-border py-3.5 lg:grid-cols-4">
          {GRADO_ORDEN.map((grado) => {
            const datos = resumen.porGrado[grado];
            if (datos.registros === 0) return null;
            const ancho = Math.max(6, Math.round((datos.ciclos / maxCiclosGrado) * 100));
            return (
              <div key={grado}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[11.5px] leading-tight">
                  <span className="font-medium text-foreground">{GRADO_CORTO[grado]}</span>
                  <span className="tnum text-muted-foreground">
                    {datos.ciclos} {datos.ciclos === 1 ? "ciclo" : "ciclos"}
                    {datos.rango
                      ? ` · ${formatNota(datos.rango.min)}–${formatNota(datos.rango.max)} (${etiquetaEscalaRango(datos.rango)})`
                      : " · sin corte numérico publicado"}
                  </span>
                </div>
                <div className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-strong)]"
                    style={{ width: `${ancho}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {resumen.destacados.length > 0 && (
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 border-t border-border py-3 text-[11.5px] leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Ciclos con más centros</span>
            {resumen.destacados.slice(0, 3).map((ciclo, index) => (
              <span key={`${ciclo.grado}-${ciclo.codigoCiclo}`} className="inline-flex items-baseline gap-1">
                {index > 0 && (
                  <span aria-hidden="true" className="text-border">
                    ·
                  </span>
                )}
                <Link
                  href={`/comunidades/${meta.id}?grado=${ciclo.grado}&q=${encodeURIComponent(ciclo.codigoCiclo)}`}
                  prefetch={false}
                  className="font-medium text-foreground underline decoration-transparent underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
                >
                  {ciclo.nombre}
                </Link>
                <span className="tnum text-muted-foreground">({ciclo.centros})</span>
              </span>
            ))}
          </div>
        )}
        <p className="border-t border-border py-2.5 text-[11px] leading-relaxed text-muted-foreground">
          El rango resume los últimos cortes publicados y es orientativo; cada registro indica su
          curso de referencia y su escala. Si convive más de una escala, el rango se normaliza a
          base 10 solo para resumir.
        </p>
      </section>

      {/* Nota informativa del baremo autonómico: desplegable en móvil, visible en escritorio */}
      <div id="como-funciona-la-escala" className="scroll-mt-24">
        <details className="group mt-4 rounded-xl border border-black/[0.06] bg-[var(--surface-soft)] px-3.5 py-2.5 lg:hidden dark:border-white/[0.06]">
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
          <div className="mt-2 border-t border-border pt-2.5">
            <ExplicacionBaremo meta={meta} regla={reglaBaremo} />
            {reglaBaremo ? (
              <Link
                href={`/calculadora/${meta.id}`}
                prefetch={false}
                className="mt-2.5 inline-flex min-h-9 items-center gap-1.5 text-[12.5px] font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
              >
                Calcular mi baremo en {meta.nombre}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </details>

        <div className="mt-6 hidden border-y border-border py-4 lg:flex lg:items-start lg:gap-8">
          <p className="shrink-0 text-[13px] font-semibold text-foreground">
            Cómo funciona la escala
          </p>
          <div className="max-w-[900px] sm:mt-0">
            <ExplicacionBaremo meta={meta} regla={reglaBaremo} />
            {reglaBaremo ? (
              <Link
                href={`/calculadora/${meta.id}`}
                prefetch={false}
                className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
              >
                Calcular mi baremo en {meta.nombre} con la normativa de {reglaBaremo.curso}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
