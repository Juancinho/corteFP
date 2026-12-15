import type { Metadata } from "next";
import { Suspense } from "react";

import { HomeExplorer } from "@/components/home/HomeExplorer";
import { UrlParamsObserver } from "@/components/fp/UrlParamsObserver";
import { HomeHero, type CoberturaHome } from "@/components/home/HomeHero";
import { RecentConsultations } from "@/components/home/RecentConsultations";
import { FAMILIAS_META } from "@/data/familias";
import {
  getCatalogoCiclos,
  getCiclosDestacados,
  getResumenCatalogo,
  getResumenesComunidades,
  getResumenFamilias,
} from "@/data/repository";
import type { CicloHome } from "@/types/fp";

export const metadata: Metadata = {
  title: "Últimos cortes publicados de FP en España · Mapa interactivo",
  description:
    "Explora el último corte publicado de Formación Profesional por comunidad autónoma en un mapa interactivo. Filtra por grado, familia, provincia y vía de acceso, y compara tu nota con el corte de cada curso.",
  alternates: { canonical: "/" },
};

export default function HomePage() {
  const resumenes = getResumenesComunidades();
  const resumenFamilias = getResumenFamilias();
  // Solo los campos que pinta la home: evita enviar cientos de KB de nombres de
  // comunidades repetidos en el payload RSC.
  const ciclos: CicloHome[] = getCiclosDestacados(2000).map((c) => ({
    nombre: c.nombre,
    codigoCiclo: c.codigoCiclo,
    grado: c.grado,
    familiaProfesional: c.familiaProfesional,
    centros: c.centros,
    comunidades: c.comunidades.length,
    comunidadPrincipal: c.comunidadPrincipal,
    rango: c.rango,
  }));
  const catalogo = getCatalogoCiclos();
  const resumenCatalogo = getResumenCatalogo();
  const catalogoPorFamilia = Object.fromEntries(
    FAMILIAS_META.map((familia) => [
      familia.nombre,
      catalogo.filter((ciclo) => ciclo.familiaProfesional === familia.nombre).length,
    ]),
  ) as Record<string, number>;

  const cobertura: CoberturaHome = {
    comunidadesConDatos: resumenes.filter((r) => r.tieneDatos).length,
    totalComunidades: resumenes.length,
    registros: resumenes.reduce((total, r) => total + r.totalRegistros, 0),
    ciclos: ciclos.length,
    centros: resumenes.reduce((total, r) => total + r.totalCentros, 0),
    hayDatosEjemplo: resumenes.some((r) => r.tieneDatos && r.isSampleData),
    hayDatosReales: resumenes.some((r) => r.tieneDatos && !r.isSampleData),
    catalogoTotal: resumenCatalogo.total,
  };

  return (
    <>
      <HomeHero cobertura={cobertura} />
      <RecentConsultations />
      <Suspense fallback={null}>
        <UrlParamsObserver />
      </Suspense>
      <HomeExplorer
        resumenes={resumenes}
        resumenFamilias={resumenFamilias}
        ciclos={ciclos}
        catalogoPorFamilia={catalogoPorFamilia}
        resumenCatalogo={resumenCatalogo}
      />
    </>
  );
}
