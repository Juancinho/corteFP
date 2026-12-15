import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";

import { CalendarioExplorer } from "@/components/calendario/CalendarioExplorer";
import { UrlParamsObserver } from "@/components/fp/UrlParamsObserver";
import { esComunidadId, getCcaaMeta } from "@/data/ccaa-metadata";
import { getCalendarioComunidad } from "@/data/calendario";
import { COMUNIDAD_IDS } from "@/types/fp";

interface CalendarioComunidadPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return COMUNIDAD_IDS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: CalendarioComunidadPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!esComunidadId(slug)) {
    return { title: "Comunidad no encontrada" };
  }
  const meta = getCcaaMeta(slug);
  if (!meta) return { title: "Comunidad no encontrada" };

  const title = `Calendario de admisión de FP en ${meta.nombre}`;
  const description = `Plazos de admisión y matrícula de Formación Profesional en ${meta.nombre}: solicitudes, listas provisionales, adjudicaciones y matrícula, con fuente oficial, fecha de verificación, cuenta atrás y exportación a tu calendario.`;

  return {
    title,
    description,
    alternates: { canonical: `/calendario/${slug}` },
    openGraph: {
      title: `${title} · CorteFP`,
      description,
      type: "website",
      locale: "es_ES",
    },
  };
}

export default async function CalendarioComunidadPage({ params }: CalendarioComunidadPageProps) {
  const { slug } = await params;
  if (!esComunidadId(slug)) notFound();

  const meta = getCcaaMeta(slug);
  if (!meta) notFound();

  const vista = getCalendarioComunidad(slug);

  return (
    <div className="shell pt-28 sm:pt-32 lg:pt-36">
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
          href="/calendario"
          prefetch={false}
          className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
        >
          Calendario de admisión
        </Link>
        <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
        <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
          {meta.nombre}
        </span>
      </nav>

      <div className="mt-5 max-w-[820px]">
        <h1 className="display-title text-[clamp(2.5rem,8vw,4.7rem)] text-foreground">
          Calendario de admisión en {meta.nombre}
        </h1>
        <p className="mt-4 text-[15.5px] leading-[1.6] text-muted-foreground sm:text-[16px]">
          Plazos de solicitud, listas provisionales, adjudicaciones y matrícula de Formación
          Profesional en {meta.nombre}. Cada fecha enlaza a la fuente oficial y muestra cuándo se
          verificó; si aún no hay calendario publicado, lo verás indicado sin fechas estimadas.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-muted-foreground">
          <a
            href={meta.portalAdmision.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center gap-1.5 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
          >
            {meta.portalAdmision.nombre}
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
          <Link
            href="/calendario"
            prefetch={false}
            className="inline-flex min-h-8 items-center gap-1 font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
          >
            Ver todas las comunidades
          </Link>
          <Link
            href={`/comunidades/${slug}`}
            prefetch={false}
            className="inline-flex min-h-8 items-center gap-1 font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            Notas de corte de {meta.nombre}
          </Link>
        </div>
      </div>

      <section className="mt-8 sm:mt-10" aria-label={`Calendario de admisión de ${meta.nombre}`}>
        <Suspense fallback={null}>
          <UrlParamsObserver />
        </Suspense>
        <CalendarioExplorer comunidades={[vista]} comunidadFija />
      </section>

      <p className="mt-8 max-w-[820px] px-1 text-[12px] leading-relaxed text-muted-foreground">
        Las administraciones pueden modificar los plazos por resolución posterior. CorteFP no es
        una web oficial: comprueba siempre la convocatoria publicada en el portal de{" "}
        {meta.nombre} antes de presentar una solicitud o formalizar una matrícula.{" "}
        <Link
          href="/calendario"
          prefetch={false}
          className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
        >
          Consulta también el calendario de otras comunidades
        </Link>
        .
      </p>
    </div>
  );
}
