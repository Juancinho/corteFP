import type { ComunidadId, Grado } from "@/types/fp";

/**
 * Reglas de escala y baremo por comunidad y grado.
 *
 * Se declara de forma explícita (sin cargar los JSON de datos ni Zod en
 * cliente) porque la compatibilidad de «Mi nota» debe resolverse sin depender
 * de que la comunidad consultada tenga todos sus registros cargados en
 * memoria. Cada `reglaId` agrupa únicamente contextos cuyo baremo es
 * equivalente; dos contextos con el mismo número de escala pero distinto
 * baremo (p. ej. 22 de Castilla-La Mancha Especialización frente a 22 de
 * Ceuta/Melilla) llevan `reglaId` distinto y nunca se convierten solos.
 *
 * Mantener sincronizada con `data/ccaa/*.json` y `src/data/ccaa-metadata.ts`
 * (hay una prueba en `tests/nota.test.ts` que compara ambos).
 */
export type TipoReglaEscala = "simple" | "baremo";

export interface ReglaEscala {
  comunidadId: ComunidadId;
  grado: Grado;
  escala: number;
  reglaId: string;
  tipo: TipoReglaEscala;
  nombre: string;
}

export const REGLA_GENERAL_10 = "general-10";
export const REGLA_MINISTERIO_22 = "ministerio-22";

export const REGLAS_ESCALA: readonly ReglaEscala[] = [
  // Escala general sobre 10 (nota media de acceso, sin méritos añadidos).
  { comunidadId: "andalucia", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "andalucia", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "aragon", grado: "basico", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "aragon", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "aragon", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "baleares", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "baleares", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "canarias", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "canarias", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "cantabria", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "cantabria", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "castilla-la-mancha", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "castilla-la-mancha", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "cataluna", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "comunidad-valenciana", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "comunidad-valenciana", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "galicia", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "galicia", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "murcia", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "murcia", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "navarra", grado: "medio", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },
  { comunidadId: "navarra", grado: "superior", escala: 10, reglaId: REGLA_GENERAL_10, tipo: "simple", nombre: "Escala general sobre 10" },

  // Ceuta y Melilla comparten el baremo del Ministerio (máximo 22) en GM y GS.
  { comunidadId: "ceuta", grado: "medio", escala: 22, reglaId: REGLA_MINISTERIO_22, tipo: "baremo", nombre: "Baremo del Ministerio (sobre 22)" },
  { comunidadId: "ceuta", grado: "superior", escala: 22, reglaId: REGLA_MINISTERIO_22, tipo: "baremo", nombre: "Baremo del Ministerio (sobre 22)" },
  { comunidadId: "melilla", grado: "medio", escala: 22, reglaId: REGLA_MINISTERIO_22, tipo: "baremo", nombre: "Baremo del Ministerio (sobre 22)" },
  { comunidadId: "melilla", grado: "superior", escala: 22, reglaId: REGLA_MINISTERIO_22, tipo: "baremo", nombre: "Baremo del Ministerio (sobre 22)" },

  // Baremos propios que añaden méritos o multiplican la nota de acceso.
  { comunidadId: "castilla-la-mancha", grado: "especializacion", escala: 22, reglaId: "clm-especializacion-22", tipo: "baremo", nombre: "Baremo de Castilla-La Mancha para Especialización (sobre 22)" },
  { comunidadId: "castilla-y-leon", grado: "medio", escala: 16, reglaId: "cyl-medio-16", tipo: "baremo", nombre: "Baremo de Castilla y León para Grado Medio (sobre 16)" },
  { comunidadId: "castilla-y-leon", grado: "superior", escala: 26, reglaId: "cyl-superior-26", tipo: "baremo", nombre: "Baremo de Castilla y León para Grado Superior (sobre 26)" },
  { comunidadId: "cataluna", grado: "superior", escala: 17, reglaId: "cataluna-superior-17", tipo: "baremo", nombre: "Baremo de Cataluña para Grado Superior (sobre 17)" },
  { comunidadId: "la-rioja", grado: "basico", escala: 90, reglaId: "rioja-basico-90", tipo: "baremo", nombre: "Baremo de La Rioja para Grado Básico (sobre 90)" },
  { comunidadId: "la-rioja", grado: "medio", escala: 80, reglaId: "rioja-medio-80", tipo: "baremo", nombre: "Baremo de La Rioja para Grado Medio (sobre 80)" },
  { comunidadId: "la-rioja", grado: "superior", escala: 70, reglaId: "rioja-superior-70", tipo: "baremo", nombre: "Baremo de La Rioja para Grado Superior (sobre 70)" },
  { comunidadId: "madrid", grado: "basico", escala: 16, reglaId: "madrid-basico-16", tipo: "baremo", nombre: "Baremo de Madrid para Grado Básico (sobre 16)" },
  { comunidadId: "madrid", grado: "medio", escala: 28, reglaId: "madrid-28", tipo: "baremo", nombre: "Baremo de Madrid para Grado Medio y Superior (sobre 28)" },
  { comunidadId: "madrid", grado: "superior", escala: 28, reglaId: "madrid-28", tipo: "baremo", nombre: "Baremo de Madrid para Grado Medio y Superior (sobre 28)" },
];

const porClave = new Map<string, ReglaEscala>(
  REGLAS_ESCALA.map((regla) => [`${regla.comunidadId}:${regla.grado}`, regla]),
);

const porComunidad = new Map<string, ReglaEscala[]>();
for (const regla of REGLAS_ESCALA) {
  const lista = porComunidad.get(regla.comunidadId) ?? [];
  lista.push(regla);
  porComunidad.set(regla.comunidadId, lista);
}

const porReglaId = new Map<string, ReglaEscala[]>();
for (const regla of REGLAS_ESCALA) {
  const lista = porReglaId.get(regla.reglaId) ?? [];
  lista.push(regla);
  porReglaId.set(regla.reglaId, lista);
}

/** Regla de escala/baremo vigente para una comunidad y un grado. */
export function getReglaEscala(
  comunidadId: string,
  grado: Grado | string,
): ReglaEscala | undefined {
  return porClave.get(`${comunidadId}:${grado}`);
}

export function getReglasComunidad(comunidadId: string): readonly ReglaEscala[] {
  return porComunidad.get(comunidadId) ?? [];
}

/** Todas las reglas con el mismo `reglaId` (p. ej. general-10 en varias comunidades). */
export function getReglasPorId(reglaId: string): readonly ReglaEscala[] {
  return porReglaId.get(reglaId) ?? [];
}

/**
 * Contextos donde un perfil se puede reutilizar sin conversión: mismo grado,
 * misma escala y mismo `reglaId`. Es la base para «¿Dónde me da la nota?».
 */
export function getContextosCompatibles(perfil: {
  grado: Grado;
  escala: number;
  reglaId: string;
}): readonly ReglaEscala[] {
  return REGLAS_ESCALA.filter(
    (regla) =>
      regla.grado === perfil.grado &&
      regla.escala === perfil.escala &&
      regla.reglaId === perfil.reglaId,
  );
}
