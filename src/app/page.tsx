import type { Metadata } from "next";

import { HomeExplorer } from "@/components/home/HomeExplorer";
import { HomeHero, type CoberturaHome } from "@/components/home/HomeHero";
import { FAMILIAS_META, getFamiliaBySlug } from "@/data/familias";
import {
  getCatalogoCiclos,
  getCiclosDestacados,
  getResumenCatalogo,
  getResumenesComunidades,
  getResumenFamilias,
} from "@/data/repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Notas de corte de FP en España · Mapa interactivo",
  description:
    "Explora las notas de corte de Formación Profesional por comunidad autónoma en un mapa interactivo. Filtra por grado, familia profesional, provincia, vía de acceso y compara hasta 4 opciones.",
  alternates: { canonical: "/" },
};

interface HomePageProps {
  searchParams: Promise<{ familia?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const familiaParam = typeof params.familia === "string" ? params.familia : undefined;
  const initialFamilySlug = familiaParam && getFamiliaBySlug(familiaParam) ? familiaParam : null;

  const resumenes = getResumenesComunidades();
  const resumenFamilias = getResumenFamilias();
  const ciclos = getCiclosDestacados(2000);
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
      <HomeExplorer
        key={initialFamilySlug ?? "todas"}
        resumenes={resumenes}
        resumenFamilias={resumenFamilias}
        ciclos={ciclos}
        catalogoPorFamilia={catalogoPorFamilia}
        resumenCatalogo={resumenCatalogo}
        initialFamilySlug={initialFamilySlug}
      />
    </>
  );
}
