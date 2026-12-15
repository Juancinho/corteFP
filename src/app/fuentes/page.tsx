import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  ExternalLink,
  Info,
  Map as MapIcon,
} from "lucide-react";

import { CCAA_METADATA } from "@/data/ccaa-metadata";
import { getResumenCatalogo, getResumenesComunidades } from "@/data/repository";
import { formatEntero, pluralize } from "@/lib/format";

export const metadata: Metadata = {
  title: "Fuentes oficiales",
  description:
    "Portales oficiales de admisión y cortes publicados de FP de las 17 comunidades autónomas y Ceuta y Melilla, cobertura de datos, metodología y avisos de CorteFP.",
  alternates: { canonical: "/fuentes" },
};

export default function FuentesPage() {
  const resumenes = getResumenesComunidades();
  const porId = new Map(resumenes.map((r) => [r.id, r]));
  const conNotas = resumenes.filter((r) => r.tieneDatos);
  const sinNotas = resumenes.filter((r) => !r.tieneDatos);
  const totalRegistros = conNotas.reduce((total, r) => total + r.totalRegistros, 0);
  const catalogo = getResumenCatalogo();

  return (
    <div className="page-top shell pt-28 sm:pt-32 lg:pt-36">
      <nav
        aria-label="Migas de pan"
        className="flex items-center gap-1 text-[12.5px] text-muted-foreground"
      >
        <Link
          href="/"
          prefetch={false}
          className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
        >
          Inicio
        </Link>
        <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
        <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
          Fuentes oficiales
        </span>
      </nav>

      <div className="mt-5 max-w-[780px]">
        <h1 className="display-title text-[clamp(2.8rem,7.4vw,5rem)] text-foreground">
          Fuentes oficiales
        </h1>
        <p className="mt-4 text-[16px] leading-[1.6] text-muted-foreground">
          Cada registro enlaza a la página o documento oficial de su comunidad y cada ciclo del
          catálogo a su ficha de TodoFP. Aquí tienes qué publica cada comunidad, dónde consultarlo
          y por qué {sinNotas.length} territorios todavía no tienen cortes cargados. Los datos son
          orientativos y cambian cada curso.
        </p>
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 border-y border-border py-5 sm:grid-cols-4">
        {[
          { label: "Territorios", value: CCAA_METADATA.length },
          { label: "Con cortes publicados", value: conNotas.length },
          { label: "Sin listado público", value: sinNotas.length },
          { label: "Ciclos oficiales (TodoFP)", value: catalogo.total },
        ].map((item) => (
          <div key={item.label}>
            <dd className="tnum text-[28px] leading-none font-semibold tracking-[-0.035em] text-foreground">
              {formatEntero(item.value)}
            </dd>
            <dt className="mt-1.5 text-[12.5px] text-muted-foreground">{item.label}</dt>
          </div>
        ))}
      </dl>

      <section className="mt-10 sm:mt-12" aria-labelledby="territorios">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="territorios"
            className="font-display text-[22px] font-semibold tracking-[-0.03em] text-foreground"
          >
            Territorios y enlaces oficiales
          </h2>
          <span className="tnum text-[12.5px] text-muted-foreground">
            {formatEntero(totalRegistros)} registros · {formatEntero(catalogo.total)} ciclos
            oficiales
          </span>
        </div>

        <div className="data-sheet">
          <ul className="divide-y divide-border">
            {CCAA_METADATA.map((meta) => {
              const resumen = porId.get(meta.id);
              const tieneDatos = Boolean(resumen?.tieneDatos);
              return (
                <li
                  key={meta.id}
                  className="grid gap-2.5 px-4 py-3.5 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-8"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: meta.color }}
                        aria-hidden="true"
                      />
                      <h3 className="font-display text-[16.5px] leading-tight font-semibold tracking-[-0.02em] text-foreground">
                        {meta.nombre}
                      </h3>
                      {tieneDatos && resumen ? (
                        <span className="tnum text-[11.5px] text-muted-foreground">
                          {formatEntero(resumen.totalRegistros)} registros ·{" "}
                          {pluralize(resumen.totalCiclos, "ciclo", "ciclos")} ·{" "}
                          {pluralize(resumen.totalCentros, "centro", "centros")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--warning)]">
                          <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                          Sin listado público de cortes
                        </span>
                      )}
                    </div>
                    <p className="mt-1 max-w-[700px] text-[12px] leading-relaxed text-muted-foreground">
                      {tieneDatos ? (
                        <>
                          {meta.portalAdmision.nombre}. Cada registro enlaza a esta página oficial
                          o al documento concreto de origen cuando consta.
                        </>
                      ) : (
                        meta.motivoSinNotas
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 md:justify-end">
                    <a
                      href={meta.portalAdmision.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center gap-1.5 text-[12.5px] font-medium text-[var(--accent-strong)] underline-offset-4 transition-colors hover:underline"
                    >
                      {tieneDatos ? "Admisión y cortes" : "Admisión oficial"}
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                    <a
                      href={meta.portalOficial.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center gap-1 text-[12.5px] font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                    >
                      Portal de FP
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </a>
                    {tieneDatos && (
                      <Link
                        href={`/comunidades/${meta.id}`}
                        prefetch={false}
                        className="inline-flex min-h-10 items-center gap-1 text-[12.5px] font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                      >
                        Ver ficha
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="mt-12 sm:mt-16" aria-labelledby="metodologia">
        <h2
          id="metodologia"
          className="font-display text-[22px] font-semibold tracking-[-0.03em] text-foreground"
        >
          Cómo se elaboran los datos
        </h2>
        <div className="mt-5 grid gap-6 border-t border-border pt-5 md:grid-cols-3 md:gap-8">
          <div>
            <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              Último corte publicado por registro
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
              {formatEntero(totalRegistros)} registros de {conNotas.length} comunidades, con curso
              de referencia, adjudicación, vía de acceso, escala del baremo, centro y ciclo. Cada
              ficha enlaza a la página oficial de admisión de su comunidad, o al documento oficial
              concreto cuando consta, para que puedas contrastar el dato.
            </p>
          </div>
          <div>
            <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              Territorios sin listado público
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
              Asturias, Extremadura y País Vasco no publican listados abiertos de cortes por ciclo:
              la consulta es individual o restringida (DNI y SMS en Educastur, Rayuela en
              Extremadura, Ikasgunea en Euskadi). No mostramos cifras que no podamos verificar y te
              llevamos a su canal oficial.
            </p>
          </div>
          <div>
            <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              Catálogo de ciclos
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
              Los {catalogo.total} ciclos oficiales de {catalogo.familias} familias y 4 niveles
              proceden de TodoFP. Los que aún no tienen cortes publicados cargados enlazan a su
              ficha oficial y a dónde estudiarlo.
            </p>
          </div>
        </div>

        <div className="mt-7 flex items-start gap-3 rounded-[14px] border border-border bg-[var(--surface-soft)] px-4 py-3.5 text-[12px] leading-relaxed text-muted-foreground sm:px-5">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p>
            <strong className="font-semibold text-foreground">Procedencia y transparencia.</strong>{" "}
            Los cortes de Grado Medio y Superior proceden de una recopilación inicial a partir de
            fuentes públicas compiladas (Educaweb) y se normalizan para esta web; el Grado Básico de
            Aragón, Madrid y La Rioja y los Cursos de Especialización de Castilla-La Mancha se
            incorporan directamente de los documentos oficiales de cada administración. En
            Castilla-La Mancha la nota de Especialización es el menor Total admitido en la
            adjudicación definitiva oficial; en La Rioja, la menor Baremación admitida en el listado
            definitivo. Cada registro enlaza a su documento o página oficial de origen e indica su
            curso de referencia y su escala. El último corte publicado es orientativo, puede cambiar
            cada curso y no garantiza plaza: la información vinculante es la convocatoria oficial.
            La fecha de la referencia corresponde al documento o a la recopilación en CorteFP.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link href="/" className="cta-button cta-primary">
            <MapIcon className="size-4" />
            Volver al mapa
          </Link>
          <Link href="/ciclos" className="cta-button cta-ghost">
            Ver los {catalogo.total} ciclos oficiales
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
