import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  CommunityExplorer,
  type InitialCommunityParams,
} from "@/components/fp/CommunityExplorer";
import { CommunityHeader } from "@/components/fp/CommunityHeader";
import { EmptyCommunity } from "@/components/fp/EmptyCommunity";
import { esComunidadId, getCcaaMeta } from "@/data/ccaa-metadata";
import { getFichaComunidad } from "@/data/repository";
import { comprimirRegistros } from "@/lib/payload";

export const dynamic = "force-dynamic";

interface ComunidadPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function aplanarParams(
  params: Record<string, string | string[] | undefined>,
): InitialCommunityParams {
  const salida: InitialCommunityParams = {};
  for (const [clave, valor] of Object.entries(params)) {
    if (typeof valor === "string") salida[clave] = valor;
    else if (Array.isArray(valor) && typeof valor[0] === "string") salida[clave] = valor[0];
  }
  return salida;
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
    ? `Notas de corte de FP en ${meta.nombre} · Curso ${resumen.curso ?? ""}`.trim()
    : `Notas de corte de FP en ${meta.nombre} · Aún sin datos cargados`;
  const description = resumen.tieneDatos
    ? `Consulta y compara notas de corte de Formación Profesional en ${meta.nombre}: ${resumen.totalRegistros} registros de ${resumen.totalCiclos} ciclos en ${resumen.totalCentros} centros. Filtra por grado, familia, provincia, vía de acceso y compara con tu nota.`
    : `Todavía no hay notas de corte de FP cargadas de ${meta.nombre}. Consulta el portal oficial de la comunidad mientras tanto.`;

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

export default async function ComunidadPage({ params, searchParams }: ComunidadPageProps) {
  const { slug } = await params;
  if (!esComunidadId(slug)) notFound();

  const meta = getCcaaMeta(slug);
  if (!meta) notFound();

  const { resumen, carga } = getFichaComunidad(slug);
  const rawParams = await searchParams;
  const initialParams = aplanarParams(rawParams);

  if (!carga || !resumen.tieneDatos) {
    return <EmptyCommunity meta={meta} resumen={resumen} />;
  }

  return (
    <>
      <CommunityHeader meta={meta} resumen={resumen} />
      <section className="shell mt-5 sm:mt-10" aria-label="Explorador de notas de corte">
        <CommunityExplorer
          meta={meta}
          resumen={resumen}
          payload={comprimirRegistros(carga.registros)}
          initialParams={initialParams}
        />
      </section>
    </>
  );
}
