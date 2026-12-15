import type { ComunidadId, Grado } from "@/types/fp";
import type { OrigenAcademico } from "@/types/match";

/**
 * Reglas declarativas de baremo y vías para «¿Dónde me da la nota?».
 *
 * IMPORTANTE: los datos de `data/ccaa/*.json` no guardan la fórmula del baremo ni
 * la equivalencia de los cupos codificados. Aquí solo se codifican hechos
 * documentados en README.md / ccaa-metadata.ts y las etiquetas literales
 * observadas en los datos. Cualquier cupo codificado (`Cupo A`, `Cupo 1A`,
 * `Otros Accesos 1/2`…) queda como `pendiente` hasta verificar su significado en
 * la convocatoria oficial de la comunidad.
 */

export const ORIGEN_LABEL: Record<OrigenAcademico, string> = {
  eso: "ESO",
  bachillerato: "Bachillerato",
  basico: "FP Básico",
  gm: "Técnico de Grado Medio",
  gs: "Técnico Superior",
  prueba: "Prueba de acceso",
  otros: "Otros estudios o títulos",
};

export const ORIGEN_DESCRIPCION: Record<OrigenAcademico, string> = {
  eso: "Título o curso de Educación Secundaria Obligatoria.",
  bachillerato: "Título de Bachillerato.",
  basico: "Título Profesional Básico.",
  gm: "Título de Técnico de Grado Medio.",
  gs: "Título de Técnico Superior.",
  prueba: "Prueba de acceso a Grado Medio o Superior.",
  otros: "Otras titulaciones o vías de acceso.",
};

export type TipoBaremo = "directo" | "aditivo" | "multiplicativo";

export interface ConfigBaremo {
  tipo: TipoBaremo;
  /** Puntos máximos que pueden sumarse a la nota media (baremo aditivo). */
  bonificacionMaxima: number;
  /** Factor máximo sobre la nota media (baremo multiplicativo). */
  factorMaximo: number;
}

/**
 * Qué tipo de baremo se aplica en una comunidad y grado con una escala dada.
 * - Escala 10: comparación directa con la nota media.
 * - Cataluña Grado Superior /17: la nota de acceso se multiplica por 1,7 si la
 *   modalidad o familia es preferente (README.md:181, ccaa-metadata.ts:56-57).
 * - Resto de escalas > 10: baremo aditivo con una base sobre 10 y méritos que
 *   se suman hasta completar la escala (16, 22, 26, 28, 70, 80, 90).
 */
export function getConfigBaremo(
  comunidadId: ComunidadId,
  grado: Grado,
  escalaMaxima: number,
): ConfigBaremo {
  if (escalaMaxima <= 10) {
    return { tipo: "directo", bonificacionMaxima: 0, factorMaximo: 1 };
  }
  if (comunidadId === "cataluna" && grado === "superior" && escalaMaxima === 17) {
    return { tipo: "multiplicativo", bonificacionMaxima: 0, factorMaximo: 1.7 };
  }
  return {
    tipo: "aditivo",
    bonificacionMaxima: Math.max(0, escalaMaxima - 10),
    factorMaximo: 1,
  };
}

export function redondear2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Rango de puntuación del estudiante en la escala del registro cuando solo se
 * conoce su nota media sobre 10:
 * - directo: [notaMedia, notaMedia]
 * - aditivo: [notaMedia, notaMedia + bonificación máxima]
 * - multiplicativo: [notaMedia, notaMedia × factor máximo]
 */
export function calcularRangoPuntuacion(
  notaMedia: number,
  escalaMaxima: number,
  config: ConfigBaremo,
): [number, number] {
  const base = Math.min(10, Math.max(0, notaMedia));
  if (config.tipo === "directo") return [redondear2(base), redondear2(base)];
  if (config.tipo === "multiplicativo") {
    return [
      redondear2(Math.min(escalaMaxima, base)),
      redondear2(Math.min(escalaMaxima, base * config.factorMaximo)),
    ];
  }
  return [
    redondear2(Math.min(escalaMaxima, base)),
    redondear2(Math.min(escalaMaxima, base + config.bonificacionMaxima)),
  ];
}

/**
 * Margen de «cerca»: 0,5 puntos equivalentes a la nota media sobre 10.
 * En escalas aditivas/exactas son 0,5 puntos de baremo; en Cataluña GS
 * (multiplicador 1,7) son 0,85 puntos sobre 17.
 */
export function getUmbralCerca(_escalaMaxima: number, config: ConfigBaremo): number {
  if (config.tipo === "multiplicativo") {
    return redondear2(0.5 * config.factorMaximo);
  }
  return 0.5;
}

export type ClasificacionVia = OrigenAcademico[] | "pendiente";

const ORIGENES_POR_ETIQUETA: Record<string, OrigenAcademico[]> = {
  ESO: ["eso"],
  Bachillerato: ["bachillerato"],
  "Acceso general": ["eso"],
  "Titulación de acceso": ["gs"],
};

/**
 * Equivalencia entre la etiqueta `viaAcceso` publicada y la procedencia del
 * estudiante. Solo se aceptan etiquetas literales cuyo significado es directo en
 * los datos; los cupos codificados y etiquetas compuestas quedan pendientes de
 * verificación oficial para no comparar contra una vía que no corresponde.
 */
export function clasificarVia(viaAcceso: string): ClasificacionVia {
  const etiqueta = viaAcceso.trim();
  return ORIGENES_POR_ETIQUETA[etiqueta] ?? "pendiente";
}

export function viaCorrespondeAOrigen(viaAcceso: string, origen: OrigenAcademico): boolean {
  const clasificacion = clasificarVia(viaAcceso);
  return clasificacion !== "pendiente" && clasificacion.includes(origen);
}

export function esViaPendiente(viaAcceso: string): boolean {
  return clasificarVia(viaAcceso) === "pendiente";
}

/** Nota orientativa de por qué una vía no se compara todavía. */
export function motivoViaPendiente(viaAcceso: string): string {
  return `«${viaAcceso}» es un cupo codificado cuya equivalencia con tu procedencia no está verificada en las bases oficiales; no lo comparamos con tu nota.`;
}
