import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ExternalLink } from "lucide-react";

import { CatalogoCiclos } from "@/components/ciclos/CatalogoCiclos";
import { getCatalogoCiclos, getResumenCatalogo } from "@/data/repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Todos los ciclos oficiales de FP",
  description:
    "Catálogo oficial completo de Formación Profesional en España: 224 ciclos de 27 familias en Grado Básico, Grado Medio, Grado Superior y Cursos de Especialización, con indicación de cuáles tienen notas de corte cargadas.",
  alternates: { canonical: "/ciclos" },
};

interface CiclosPageProps {
  searchParams: Promise<{ q?: string | string[] }>;
}

export default async function CiclosPage({ searchParams }: CiclosPageProps) {
  const params = await searchParams;
  const initialQuery = typeof params.q === "string" ? params.q : "";
  const ciclos = getCatalogoCiclos();
  const resumen = getResumenCatalogo();
  const fuente = {
    nombre: "TodoFP · Ministerio de Educación, Formación Profesional y Deportes",
    url: "https://www.todofp.es/que-estudiar/familias-profesionales.html",
  };

  return (
    <div className="shell pt-28 sm:pt-32 lg:pt-36">
      <nav
        aria-label="Migas de pan"
        className="flex items-center gap-1 text-[12.5px] text-muted-foreground"
      >
        <Link href="/" className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground">
          Inicio
        </Link>
        <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
        <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
          Ciclos
        </span>
      </nav>

      <div className="mt-5 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[760px]">
          <h1 className="display-title text-[clamp(2.8rem,7.4vw,5rem)] text-foreground">
            Todos los ciclos de FP
          </h1>
          <p className="mt-4 text-[16px] leading-[1.6] text-muted-foreground">
            El catálogo oficial completo de TodoFP: los {resumen.total} ciclos de las{" "}
            {resumen.familias} familias profesionales en Grado Básico, Grado Medio, Grado Superior y
            Cursos de Especialización. Te indicamos en cuáles tenemos notas de corte cargadas y en
            cuáles todavía no hay datos publicados.
          </p>
        </div>
        <a
          href={fuente.url}
          target="_blank"
          rel="noopener noreferrer"
          className="cta-button cta-ghost self-start lg:self-auto"
        >
          Catálogo en TodoFP
          <ExternalLink className="size-4" />
        </a>
      </div>

      <section className="mt-8 sm:mt-10" aria-label="Catálogo oficial de ciclos de FP">
        <CatalogoCiclos
          key={initialQuery}
          ciclos={ciclos}
          resumen={resumen}
          initialQuery={initialQuery}
        />
      </section>

      <p className="mt-6 max-w-[820px] px-1 text-[12px] leading-relaxed text-muted-foreground">
        Cobertura: {resumen.total} de {resumen.total} ciclos oficiales listados por TodoFP el 14 de
        diciembre de 2026. De ellos, {resumen.conNotas} tienen notas de corte cargadas en alguna de
        las 16 comunidades con datos y {resumen.sinNotas} todavía no tienen notas públicas cargadas
        en las fuentes consultadas ({resumen.porGrado.basico.conNotas} de{" "}
        {resumen.porGrado.basico.total} en Grado Básico, {resumen.porGrado.medio.conNotas} de{" "}
        {resumen.porGrado.medio.total} en Grado Medio, {resumen.porGrado.superior.conNotas} de{" "}
        {resumen.porGrado.superior.total} en Grado Superior y{" "}
        {resumen.porGrado.especializacion.conNotas} de {resumen.porGrado.especializacion.total} en
        Cursos de Especialización). Los ciclos sin notas enlazan a su ficha oficial para que ninguna
        titulación quede fuera.{" "}
        <Link
          href="/fuentes"
          className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
        >
          Consulta las fuentes oficiales
        </Link>
        .
      </p>
    </div>
  );
}
