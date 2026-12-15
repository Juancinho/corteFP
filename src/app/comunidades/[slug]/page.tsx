import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CommunityExplorer } from "@/components/fp/CommunityExplorer";
import { CommunityHeader } from "@/components/fp/CommunityHeader";
import { EmptyCommunity } from "@/components/fp/EmptyCommunity";
import { UrlParamsObserver } from "@/components/fp/UrlParamsObserver";
import { COMUNIDAD_IDS } from "@/types/fp";
import { esComunidadId, getCcaaMeta } from "@/data/ccaa-metadata";
import {
  getFichaComunidad,
  getHistoricoComunidad,
  getPayloadComunidad,
} from "@/data/repository";

interface ComunidadPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return COMUNIDAD_IDS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: ComunidadPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!esComunidadId(slug)) {
    return { title: "Comunidad no encontrada" };
  }
  const meta = getCcaaMeta(slug);
  if (!meta) return { title: "Comunidad no encontrada" };
  const { resumen } = getFichaComunidad(slug);

  const title = resumen.tieneDatos
    ? `Últimos cortes publicados de FP en ${meta.nombre} · Curso ${resumen.curso ?? ""}`.trim()
    : `Últimos cortes publicados de FP en ${meta.nombre} · Aún sin datos publicados`;
  const description = resumen.tieneDatos
    ? `Consulta y compara el último corte publicado de FP en ${meta.nombre}: ${resumen.totalRegistros} registros de ${resumen.totalCiclos} ciclos en ${resumen.totalCentros} centros, con su curso de referencia y escala. Datos orientativos; filtra por grado, familia, provincia y vía de acceso.`
    : `Todavía no hay datos públicos de cortes de FP cargados de ${meta.nombre}. Consulta el portal oficial de la comunidad mientras tanto.`;

  return {
    title,
    description,
    alternates: { canonical: `/comunidades/${slug}` },
    openGraph: {
      title,
      description,
      type: "website",
      locale: "es_ES",
    },
  };
}

export default async function ComunidadPage({ params }: ComunidadPageProps) {
  const { slug } = await params;
  if (!esComunidadId(slug)) notFound();

  const meta = getCcaaMeta(slug);
  if (!meta) notFound();

  const { resumen, carga } = getFichaComunidad(slug);
  const payload = getPayloadComunidad(slug);

  if (!carga || !payload || !resumen.tieneDatos) {
    return <EmptyCommunity meta={meta} resumen={resumen} />;
  }

  return (
    <>
      <CommunityHeader meta={meta} resumen={resumen} />
      <section className="shell mt-5 sm:mt-8" aria-label="Explorador de últimos cortes publicados">
        <Suspense fallback={null}>
          <UrlParamsObserver />
        </Suspense>
        <CommunityExplorer
          key={slug}
          meta={meta}
          resumen={resumen}
          payload={payload}
          tieneHistorico={getHistoricoComunidad(slug) !== null}
        />
      </section>
    </>
  );
}
