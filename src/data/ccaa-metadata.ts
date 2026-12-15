import type { ComunidadId } from "@/types/fp";
import siluetasJson from "./ccaa-siluetas.json";

export interface SiluetaCcaa {
  viewBox: string;
  path: string;
}

export interface CcaaMetadata {
  id: ComunidadId;
  /** Nombre corto de uso corriente en la interfaz. */
  nombre: string;
  nombreOficial: string;
  /** Código de 2 dígitos usado por el INE y los registros educativos. */
  codigoCcAA: string;
  codigoIso: string;
  capital: string;
  /** Centro aproximado [longitud, latitud] en WGS84. */
  centroMapa: [number, number];
  /** Paleta que tiñe el fondo ambiental al seleccionar la comunidad. */
  color: string;
  colorSecundario: string;
  /** Escala más habitual de sus notas de corte (10 salvo baremos como Madrid). */
  escalaHabitual: number;
  /** Explicación del sistema de baremo/escala que se muestra en la ficha. */
  sistemaBaremo: string;
  portalOficial: {
    nombre: string;
    url: string;
  };
  /** Página oficial de admisión o de notas de corte de la comunidad. */
  portalAdmision: {
    nombre: string;
    url: string;
  };
  /** true si la comunidad publica listados públicos de notas de corte por ciclo. */
  notasPublicas: boolean;
  /** Explicación honesta cuando no hay listados públicos de notas de corte. */
  motivoSinNotas?: string;
  /** Silueta SVG propia, preproyectada y ligera. */
  silueta: SiluetaCcaa;
}

const siluetas = siluetasJson as Record<ComunidadId, SiluetaCcaa>;

const BAREMO_GENERAL =
  "El último corte publicado se expresa sobre 10: es la nota media o de acceso, no una nota sobre 100. La admisión se resuelve según la vía de acceso, el cupo reservado y los criterios de desempate que fija la convocatoria de cada curso; el baremo puede cambiar, consulta la convocatoria oficial.";
const BAREMO_MINISTERIO =
  "La admisión se gestiona desde el Ministerio de Educación, Formación Profesional y Deportes. El baremo llega a 22 puntos, no a una nota sobre 10 o sobre 100: suma la nota media (hasta 10), 5 puntos si el título o la prueba es de 2024, 2025 o 2026 (3 si es de 2023 o antes), 5 por obtener el título en la ciudad o estar empadronado en ella y 2 por vinculación (Técnico Básico de la misma familia en Grado Medio o estudios vinculados al ciclo en Grado Superior).";
const BAREMO_MADRID =
  "Madrid suma méritos a la nota media del título: hasta 10 por la nota media, 5, 4 o 2 según el año de titulación (no suma por cada año), 5 por estudiar o residir en la Comunidad y hasta 3 por vinculación; en ciclos bilingües añade hasta 5 por nivel de idioma (B2: 2, C1: 4, C2: 5). El máximo es 28 en Grado Medio y Superior, pero solo se alcanza en ciclos bilingües con C2; sin bilingüe el máximo es 23. En Grado Básico no hay nota media y el baremo llega a 16: 10 si se cursó 3.º de ESO o 5 si fue 2.º, más hasta 6 por edad.";
const BAREMO_CLM =
  "En Castilla-La Mancha el baremo de la convocatoria llega a 22 puntos en Grado Medio, Grado Superior y Cursos de Especialización: nota media del título, estudios o prueba (hasta 10) más 12 puntos si se obtuvo en Castilla-La Mancha o 2 si fue fuera. En Grado Medio y Superior los cortes publicados que mostramos están a escala 10 (curso 2025-2026), así que no son comparables directamente con ese baremo y la calculadora no permite usar su resultado como «Mi nota» en esos grados; en Especialización los cortes sí se publican sobre 22.";
const BAREMO_CYL =
  "Castilla y León usa un baremo propio que suma la nota media (hasta 10) y méritos: en Grado Superior el máximo es 26 (modalidad de Bachillerato prioritaria 5, materia prioritaria 2, Grado Medio de la misma opción 5, familia numerosa 2 y título en Castilla y León 2 o provincia limítrofe 1); en Grado Medio el máximo es 16 (familia numerosa 2, preferencia del Grado Básico 2 solo con Técnico Básico y título en Castilla y León 2 o provincia limítrofe 1).";
const BAREMO_CATALUNA =
  "La nota de acceso es la media del título o de la prueba. En Grado Medio la escala es 10. En Grado Superior la escala llega a 17: si la modalidad de Bachillerato o la familia del Grado Medio es preferente para el ciclo solicitado, la nota se multiplica por 1,7. No hay puntos adicionales por méritos.";
const BAREMO_RIOJA =
  "La Rioja no puntúa sobre 10: su baremo suma la nota media (hasta 10) y hasta 60 puntos en Grado Superior, 70 en Grado Medio o un bloque de 80 en Grado Básico, según el caso. En Grado Superior y Medio los puntos por año de finalización son tramos fijos (no suman por cada año): 60/50/40/30 en Superior y 70/60/50/40 en Medio; si se accede por prueba o título, puntúan otros valores fijos. En Grado Básico se asigna un único bloque de 80 a 10 según la edad, el curso de ESO (3.º o 2.º) y si el centro está en La Rioja u otra comunidad, más la nota media. Los máximos son 70, 80 y 90 respectivamente.";

/**
 * Las 17 comunidades autónomas + Ceuta y Melilla.
 * Los portales oficiales enlazan a la web de FP de cada administración educativa
 * (enlaces comprobados a partir del directorio de TodoFP).
 */
export const CCAA_METADATA: readonly CcaaMetadata[] = [
  {
    id: "andalucia",
    nombre: "Andalucía",
    nombreOficial: "Comunidad Autónoma de Andalucía",
    codigoCcAA: "01",
    codigoIso: "ES-AN",
    capital: "Sevilla",
    centroMapa: [-4.75, 37.55],
    color: "#16a34a",
    colorSecundario: "#f59e0b",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Junta de Andalucía · Formación Profesional Andaluza",
      url: "https://www.juntadeandalucia.es/educacion/portals/web/formacion-profesional-andaluza",
    },
    portalAdmision: {
      nombre: "Junta de Andalucía · Escolarización FP",
      url: "https://www.juntadeandalucia.es/educacion/portales/web/escolarizacion/formacion-profesional",
    },
    notasPublicas: true,
    silueta: siluetas.andalucia,
  },
  {
    id: "aragon",
    nombre: "Aragón",
    nombreOficial: "Comunidad Autónoma de Aragón",
    codigoCcAA: "02",
    codigoIso: "ES-AR",
    capital: "Zaragoza",
    centroMapa: [-0.9, 41.3],
    color: "#dc2626",
    colorSecundario: "#f59e0b",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Gobierno de Aragón · Educa Aragón",
      url: "https://educa.aragon.es/formaci%C3%B3n-profesional",
    },
    portalAdmision: {
      nombre: "Gobierno de Aragón · Proceso de admisión a FP",
      url: "https://educa.aragon.es/-/admisionfp",
    },
    notasPublicas: true,
    silueta: siluetas.aragon,
  },
  {
    id: "asturias",
    nombre: "Asturias",
    nombreOficial: "Principado de Asturias",
    codigoCcAA: "03",
    codigoIso: "ES-AS",
    capital: "Oviedo",
    centroMapa: [-5.85, 43.3],
    color: "#0ea5e9",
    colorSecundario: "#22c55e",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Gobierno del Principado de Asturias · Educastur",
      url: "https://www.educastur.es/estudiantes/formacion-profesional",
    },
    portalAdmision: {
      nombre: "Gobierno del Principado de Asturias · Admisión FP presencial, semipresencial y virtual",
      url: "https://www.educastur.es/estudiantes/fp/admision-presencial",
    },
    notasPublicas: false,
    motivoSinNotas:
      "Educastur publica el baremo definitivo y la adjudicación mediante consulta individual con DNI y código SMS. No consta un listado público de cortes por ciclo, así que no cargamos cifras que no podamos verificar.",
    silueta: siluetas.asturias,
  },
  {
    id: "baleares",
    nombre: "Illes Balears",
    nombreOficial: "Comunitat Autònoma de les Illes Balears",
    codigoCcAA: "04",
    codigoIso: "ES-IB",
    capital: "Palma",
    centroMapa: [2.95, 39.6],
    color: "#f97316",
    colorSecundario: "#06b6d4",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Govern de les Illes Balears · Formació Professional",
      url: "https://www.caib.es/sites/fp/ca/inici/?campa=yes",
    },
    portalAdmision: {
      nombre: "Govern de les Illes Balears · Cercador de notes de tall",
      url: "https://www.caib.es/sites/fp/ca/cercador_notes_de_tall/",
    },
    notasPublicas: true,
    silueta: siluetas.baleares,
  },
  {
    id: "canarias",
    nombre: "Canarias",
    nombreOficial: "Comunidad Autónoma de Canarias",
    codigoCcAA: "05",
    codigoIso: "ES-CN",
    capital: "Las Palmas de Gran Canaria / Santa Cruz de Tenerife",
    centroMapa: [-15.6, 28.25],
    color: "#f59e0b",
    colorSecundario: "#ef4444",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Gobierno de Canarias · Formación Profesional",
      url: "https://www.gobiernodecanarias.org/educacion/web/formacion_profesional",
    },
    portalAdmision: {
      nombre: "Gobierno de Canarias · Admisión y matrícula en FP",
      url: "https://www.gobiernodecanarias.org/educacion/web/formacion_profesional/admision_matricula/",
    },
    notasPublicas: true,
    silueta: siluetas.canarias,
  },
  {
    id: "cantabria",
    nombre: "Cantabria",
    nombreOficial: "Comunidad Autónoma de Cantabria",
    codigoCcAA: "06",
    codigoIso: "ES-CB",
    capital: "Santander",
    centroMapa: [-4.0, 43.2],
    color: "#14b8a6",
    colorSecundario: "#3b82f6",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Gobierno de Cantabria · Educantabria",
      url: "https://www.educantabria.es/fp",
    },
    portalAdmision: {
      nombre: "Gobierno de Cantabria · Notas de acceso FP",
      url: "https://www.educantabria.es/fp/notas-de-acceso",
    },
    notasPublicas: true,
    silueta: siluetas.cantabria,
  },
  {
    id: "castilla-y-leon",
    nombre: "Castilla y León",
    nombreOficial: "Comunidad de Castilla y León",
    codigoCcAA: "07",
    codigoIso: "ES-CL",
    capital: "Valladolid",
    centroMapa: [-4.5, 41.7],
    color: "#0e7490",
    colorSecundario: "#2563eb",
    escalaHabitual: 26,
    sistemaBaremo: BAREMO_CYL,
    portalOficial: {
      nombre: "Junta de Castilla y León · EducaJCyL FP",
      url: "https://www.educa.jcyl.es/fp/es",
    },
    portalAdmision: {
      nombre: "Junta de Castilla y León · Admisión FP",
      url: "https://www.educa.jcyl.es/fp/es/admision-alumnado-87329/calendario-admision-matricula",
    },
    notasPublicas: true,
    silueta: siluetas["castilla-y-leon"],
  },
  {
    id: "castilla-la-mancha",
    nombre: "Castilla-La Mancha",
    nombreOficial: "Comunidad Autónoma de Castilla-La Mancha",
    codigoCcAA: "08",
    codigoIso: "ES-CM",
    capital: "Toledo",
    centroMapa: [-3.0, 39.4],
    color: "#b45309",
    colorSecundario: "#ef4444",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_CLM,
    portalOficial: {
      nombre: "Junta de Comunidades de Castilla-La Mancha · EducaJCCM",
      url: "https://www.educa.jccm.es/es/fp",
    },
    portalAdmision: {
      nombre: "Junta de Comunidades de Castilla-La Mancha · Admisión FP presencial",
      url: "https://educacion.castillalamancha.es/admision-de-alumnado/fp-presencial",
    },
    notasPublicas: true,
    silueta: siluetas["castilla-la-mancha"],
  },
  {
    id: "cataluna",
    nombre: "Cataluña",
    nombreOficial: "Comunitat Autònoma de Catalunya",
    codigoCcAA: "09",
    codigoIso: "ES-CT",
    capital: "Barcelona",
    centroMapa: [1.65, 41.8],
    color: "#e11d48",
    colorSecundario: "#f59e0b",
    escalaHabitual: 17,
    sistemaBaremo: BAREMO_CATALUNA,
    portalOficial: {
      nombre: "Generalitat de Catalunya · Tria Educativa",
      url: "https://triaeducativa.gencat.cat/ca/fp/index.html",
    },
    portalAdmision: {
      nombre: "Generalitat de Catalunya · Preinscripció FP",
      url: "https://preinscripcio.gencat.cat/ca/inici",
    },
    notasPublicas: true,
    silueta: siluetas.cataluna,
  },
  {
    id: "comunidad-valenciana",
    nombre: "Comunidad Valenciana",
    nombreOficial: "Comunitat Valenciana",
    codigoCcAA: "10",
    codigoIso: "ES-VC",
    capital: "València",
    centroMapa: [-0.4, 39.4],
    color: "#f97316",
    colorSecundario: "#eab308",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Generalitat Valenciana · CEICE Formación Profesional",
      url: "https://ceice.gva.es/es/web/formacion-profesional",
    },
    portalAdmision: {
      nombre: "Generalitat Valenciana · CEICE Notes de tall",
      url: "https://ceice.gva.es/es/web/formacion-profesional/notes-de-tall",
    },
    notasPublicas: true,
    silueta: siluetas["comunidad-valenciana"],
  },
  {
    id: "extremadura",
    nombre: "Extremadura",
    nombreOficial: "Comunidad Autónoma de Extremadura",
    codigoCcAA: "11",
    codigoIso: "ES-EX",
    capital: "Mérida",
    centroMapa: [-6.2, 39.0],
    color: "#65a30d",
    colorSecundario: "#14b8a6",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Junta de Extremadura · Educarex FP",
      url: "https://www.educarex.es/fp/inicio.html",
    },
    portalAdmision: {
      nombre: "Junta de Extremadura · Admisión Grado Medio y Superior",
      url: "https://www.educarex.es/fp/admision-grado-medio-superior.html",
    },
    notasPublicas: false,
    motivoSinNotas:
      "Educarex publica los listados de admisión en Rayuela, de acceso restringido, y no ofrece un listado público de cortes por ciclo. Consulta tu adjudicación en el canal oficial.",
    silueta: siluetas.extremadura,
  },
  {
    id: "galicia",
    nombre: "Galicia",
    nombreOficial: "Comunidad Autónoma de Galicia",
    codigoCcAA: "12",
    codigoIso: "ES-GA",
    capital: "Santiago de Compostela",
    centroMapa: [-8.1, 42.8],
    color: "#0ea5e9",
    colorSecundario: "#6366f1",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Xunta de Galicia · Formación Profesional",
      url: "https://www.edu.xunta.gal/fp/",
    },
    portalAdmision: {
      nombre: "Xunta de Galicia · Admisión FP 2026-2027",
      url: "https://www.edu.xunta.gal/fp/admision-fp-26-27",
    },
    notasPublicas: true,
    silueta: siluetas.galicia,
  },
  {
    id: "madrid",
    nombre: "Madrid",
    nombreOficial: "Comunidad de Madrid",
    codigoCcAA: "13",
    codigoIso: "ES-MD",
    capital: "Madrid",
    centroMapa: [-3.7, 40.42],
    color: "#dc2626",
    colorSecundario: "#f97316",
    escalaHabitual: 28,
    sistemaBaremo: BAREMO_MADRID,
    portalOficial: {
      nombre: "Comunidad de Madrid · Formación Profesional",
      url: "https://www.comunidad.madrid/servicios/educacion/formacion-profesional",
    },
    portalAdmision: {
      nombre: "Comunidad de Madrid · Admisión en Formación Profesional",
      url: "https://www.comunidad.madrid/educacion/admision-formacion-profesional",
    },
    notasPublicas: true,
    silueta: siluetas.madrid,
  },
  {
    id: "murcia",
    nombre: "Región de Murcia",
    nombreOficial: "Comunidad Autónoma de la Región de Murcia",
    codigoCcAA: "14",
    codigoIso: "ES-MC",
    capital: "Murcia",
    centroMapa: [-1.5, 38.0],
    color: "#e11d48",
    colorSecundario: "#f59e0b",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Región de Murcia · Llegarás Alto",
      url: "https://www.llegarasalto.com/",
    },
    portalAdmision: {
      nombre: "Región de Murcia · Admisión a ciclos formativos de FP",
      url: "https://www.carm.es/web/pagina?IDCONTENIDO=23242&IDTIPO=100&RASTRO=c816$m17010",
    },
    notasPublicas: true,
    silueta: siluetas.murcia,
  },
  {
    id: "navarra",
    nombre: "Navarra",
    nombreOficial: "Comunidad Foral de Navarra",
    codigoCcAA: "15",
    codigoIso: "ES-NC",
    capital: "Pamplona",
    centroMapa: [-1.65, 42.7],
    color: "#dc2626",
    colorSecundario: "#16a34a",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Gobierno de Navarra · Educación y Formación Profesional",
      url: "https://www.educacion.navarra.es/web/dpto/formacion-profesional",
    },
    portalAdmision: {
      nombre: "Gobierno de Navarra · Admisión Grado Superior",
      url: "https://www.educacion.navarra.es/web/dpto/admisi%C3%B3n-gs",
    },
    notasPublicas: true,
    silueta: siluetas.navarra,
  },
  {
    id: "pais-vasco",
    nombre: "País Vasco",
    nombreOficial: "País Vasco / Euskadi",
    codigoCcAA: "16",
    codigoIso: "ES-PV",
    capital: "Vitoria-Gasteiz",
    centroMapa: [-2.65, 43.0],
    color: "#16a34a",
    colorSecundario: "#ef4444",
    escalaHabitual: 10,
    sistemaBaremo: BAREMO_GENERAL,
    portalOficial: {
      nombre: "Gobierno Vasco · Euskadi.eus Formación Profesional",
      url: "https://www.euskadi.eus/gobierno-vasco/fp-educacion/",
    },
    portalAdmision: {
      nombre: "Gobierno Vasco · Proceso de adjudicación de plazas en ciclos formativos",
      url: "https://www.euskadi.eus/informacion/proceso-de-adjudicacion-de-plazas-en-ciclos-formativos-de-fp/web01-a2hlanhz/es/",
    },
    notasPublicas: false,
    motivoSinNotas:
      "La adjudicación de plazas de FP en Euskadi se consulta individualmente en Ikasgunea. La web oficial no publica listados abiertos de cortes por ciclo, así que no inventamos cifras.",
    silueta: siluetas["pais-vasco"],
  },
  {
    id: "la-rioja",
    nombre: "La Rioja",
    nombreOficial: "Comunidad Autónoma de La Rioja",
    codigoCcAA: "17",
    codigoIso: "ES-RI",
    capital: "Logroño",
    centroMapa: [-2.45, 42.3],
    color: "#b91c1c",
    colorSecundario: "#f59e0b",
    escalaHabitual: 70,
    sistemaBaremo: BAREMO_RIOJA,
    portalOficial: {
      nombre: "Gobierno de La Rioja · FP La Rioja",
      url: "https://fp.larioja.org/",
    },
    portalAdmision: {
      nombre: "Gobierno de La Rioja · FP Grado Superior",
      url: "https://www.larioja.org/educarioja-fp/es/grado-superior",
    },
    notasPublicas: true,
    silueta: siluetas["la-rioja"],
  },
  {
    id: "ceuta",
    nombre: "Ceuta",
    nombreOficial: "Ciudad Autónoma de Ceuta",
    codigoCcAA: "18",
    codigoIso: "ES-CE",
    capital: "Ceuta",
    centroMapa: [-5.32, 35.89],
    color: "#2563eb",
    colorSecundario: "#38bdf8",
    escalaHabitual: 22,
    sistemaBaremo: BAREMO_MINISTERIO,
    portalOficial: {
      nombre: "Ministerio de Educación · Ceuta",
      url: "https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/ceuta/portada.html",
    },
    portalAdmision: {
      nombre: "Ministerio de Educación, FP y Deportes · Admisión FP Ceuta",
      url: "https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/ceuta/formacionprofesional/admision-fp/admision-presencial.html",
    },
    notasPublicas: true,
    silueta: siluetas.ceuta,
  },
  {
    id: "melilla",
    nombre: "Melilla",
    nombreOficial: "Ciudad Autónoma de Melilla",
    codigoCcAA: "19",
    codigoIso: "ES-ML",
    capital: "Melilla",
    centroMapa: [-2.94, 35.29],
    color: "#7c3aed",
    colorSecundario: "#22d3ee",
    escalaHabitual: 22,
    sistemaBaremo: BAREMO_MINISTERIO,
    portalOficial: {
      nombre: "Ministerio de Educación · Melilla",
      url: "https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/melilla/portada.html",
    },
    portalAdmision: {
      nombre: "Ministerio de Educación, FP y Deportes · Admisión FP Melilla",
      url: "https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/melilla/portada/formacion-profesional/admision-alumnos-fp.html",
    },
    notasPublicas: true,
    silueta: siluetas.melilla,
  },
];

const metaById = new Map<string, CcaaMetadata>(CCAA_METADATA.map((c) => [c.id, c]));

export function getCcaaMeta(id: ComunidadId | string): CcaaMetadata | undefined {
  return metaById.get(id);
}

export function getCcaaMetaOrThrow(id: ComunidadId | string): CcaaMetadata {
  const meta = metaById.get(id);
  if (!meta) throw new Error(`Comunidad desconocida: ${id}`);
  return meta;
}

export function esComunidadId(value: string): value is ComunidadId {
  return metaById.has(value);
}


/** Paleta de marca para el fondo ambiental cuando no hay comunidad seleccionada. */
export const AMBIENTE_POR_DEFECTO = {
  color: "#2563eb",
  colorSecundario: "#06b6d4",
} as const;
