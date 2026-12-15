import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, Map as MapIcon } from "lucide-react";

import { PrefetchLink } from "@/components/layout/PrefetchLink";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import { getResumenesComunidades } from "@/data/repository";
import { etiquetaEscalaRango, formatEntero, formatNota, pluralize } from "@/lib/format";
import type { ResumenComunidad } from "@/types/fp";

export const metadata: Metadata = {
  title: "Comunidades autónomas",
  description:
    "Las 17 comunidades autónomas y las ciudades autónomas de Ceuta y Melilla. Consulta en cuáles hay cortes publicados de FP cargados y accede a su ficha o a su portal oficial. Datos orientativos con curso de referencia.",
  alternates: { canonical: "/comunidades" },
};

function FilaComunidad({
  resumen,
  mostrarSeparador,
}: {
  resumen: ResumenComunidad;
  mostrarSeparador: boolean;
}) {
  const meta = getCcaaMeta(resumen.id);
  if (!meta) return null;
  const rango = resumen.rangoGeneral;

  return (
    <li className={mostrarSeparador ? "border-b border-border/75 last:border-b-0" : ""}>
      <PrefetchLink
        href={`/comunidades/${resumen.id}`}
        className="group flex min-h-[60px] items-center gap-3 px-4 py-3 transition-colors hover:bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)] sm:gap-5 sm:px-6"
      >
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ background: meta.color }}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14.5px] font-medium text-foreground transition-colors group-hover:text-[var(--accent-strong)]">
              {resumen.nombre}
            </span>
            {resumen.isSampleData && (
              <span className="text-[11px] font-medium text-[var(--warning)]">Ejemplo</span>
            )}
          </span>
          <span className="mt-0.5 hidden truncate text-[12.5px] text-muted-foreground sm:block">
            {resumen.nombreOficial}
          </span>
          {resumen.tieneDatos ? (
            <span className="mt-0.5 block text-[12px] text-muted-foreground sm:hidden">
              {pluralize(resumen.totalCiclos, "ciclo", "ciclos")} ·{" "}
              {pluralize(resumen.totalCentros, "centro", "centros")}
            </span>
          ) : (
            <span className="mt-0.5 block text-[12px] text-muted-foreground sm:hidden">
              Sin datos publicados
            </span>
          )}
        </span>

        {resumen.tieneDatos ? (
          <>
            <span className="hidden w-24 text-right text-[12.5px] text-muted-foreground md:block">
              <span className="tnum block font-medium text-foreground">
                {formatEntero(resumen.totalRegistros)}
              </span>
              registros
            </span>
            <span className="hidden w-24 text-right text-[12.5px] text-muted-foreground lg:block">
              <span className="tnum block font-medium text-foreground">
                {formatEntero(resumen.totalCentros)}
              </span>
              centros
            </span>
            <span className="w-[118px] shrink-0 text-right text-[12.5px] sm:w-[140px]">
              <span className="tnum block font-semibold text-foreground">
                {rango
                  ? `${formatNota(rango.min)}–${formatNota(rango.max)}`
                  : "Sin corte numérico"}
              </span>
              <span className="mt-0.5 block text-[11.5px] text-muted-foreground">
                {rango ? etiquetaEscalaRango(rango) : "publicado"}
              </span>
            </span>
          </>
        ) : (
          <span className="hidden shrink-0 text-[12.5px] text-muted-foreground sm:block">
            Sin datos publicados
          </span>
        )}

        <ArrowUpRight
          className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-[var(--accent-strong)]"
          aria-hidden="true"
        />
      </PrefetchLink>
    </li>
  );
}

export default function ComunidadesPage() {
  const resumenes = getResumenesComunidades();
  const conDatos = resumenes.filter((r) => r.tieneDatos);
  const sinDatos = resumenes.filter((r) => !r.tieneDatos);

  return (
    <div className="page-top shell pt-28 sm:pt-32 lg:pt-36">
      <nav
        aria-label="Migas de pan"
        className="flex items-center gap-1 text-[12.5px] text-muted-foreground"
      >
        <Link href="/" prefetch={false} className="rounded-md px-1 py-0.5 hover:text-foreground">
          Inicio
        </Link>
        <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
        <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
          Comunidades
        </span>
      </nav>

      <div className="mt-5 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[680px]">
          <h1 className="display-title text-[clamp(3rem,8vw,5.4rem)] text-foreground">
            Comunidades
          </h1>
          <p className="mt-4 text-[16px] leading-[1.6] text-muted-foreground">
            Las 17 comunidades autónomas y las dos ciudades autónomas. Solo mostramos últimos cortes
            publicados donde existe un archivo validado con referencia oficial; en el resto, te
            llevamos al portal oficial. Los datos son orientativos y cambian cada curso.
          </p>
        </div>
        <Link href="/" className="cta-button cta-ghost self-start lg:self-auto">
          <MapIcon className="size-4" />
          Ver el mapa
        </Link>
      </div>

      <section className="mt-10 sm:mt-12" aria-labelledby="con-datos">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2
            id="con-datos"
            className="font-display text-[22px] font-semibold tracking-[-0.03em] text-foreground"
          >
            Con cortes publicados
          </h2>
          <span className="tnum text-[12.5px] text-muted-foreground">
            {formatEntero(conDatos.length)} de {formatEntero(resumenes.length)}
          </span>
        </div>
        {conDatos.length > 0 ? (
          <div className="data-sheet">
            <ul>
              {conDatos.map((resumen, index) => (
                <FilaComunidad
                  key={resumen.id}
                  resumen={resumen}
                  mostrarSeparador={index < conDatos.length - 1}
                />
              ))}
            </ul>
          </div>
        ) : (
          <div className="data-sheet p-8 text-center text-sm text-muted-foreground">
            Todavía no hay comunidades con cortes publicados cargados. Consulta las{" "}
            <Link
              href="/fuentes"
              className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-[var(--accent-strong)]"
            >
              fuentes oficiales
            </Link>{" "}
            mientras tanto.
          </div>
        )}
      </section>

      <section className="mt-12" aria-labelledby="sin-datos">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2
            id="sin-datos"
            className="font-display text-[22px] font-semibold tracking-[-0.03em] text-foreground"
          >
            Aún sin datos publicados
          </h2>
          <span className="tnum text-[12.5px] text-muted-foreground">
            {formatEntero(sinDatos.length)} {sinDatos.length === 1 ? "territorio" : "territorios"}
          </span>
        </div>
        <div className="data-sheet">
          <ul>
            {sinDatos.map((resumen, index) => (
              <FilaComunidad
                key={resumen.id}
                resumen={resumen}
                mostrarSeparador={index < sinDatos.length - 1}
              />
            ))}
          </ul>
        </div>
        <p className="mt-3 px-1 text-[12px] leading-relaxed text-muted-foreground">
          Cada ficha sin datos publicados enlaza a su portal oficial de FP y a la página oficial de
          admisión. Puedes consultar todos los enlaces en{" "}
          <Link
            href="/fuentes"
            className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
          >
            fuentes oficiales
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
