import type { Grado } from "@/types/fp";

/**
 * Diccionario curado de siglas y abreviaturas de FP.
 *
 * Las claves están normalizadas con `normalizarTexto` (minúsculas, sin acentos
 * ni signos) y se comparan siempre por token completo, nunca como subcadena.
 * El destino de cada alias de ciclo debe coincidir exactamente con el nombre
 * corto oficial de un ciclo de `data/catalogo-ciclos.json` y su grado; la prueba
 * `tests/busqueda-alias.test.ts` lo comprueba para detectar renombrados del
 * catálogo. Para ampliar el diccionario basta añadir una entrada aquí (y su
 * prueba). No se guardan alias en el catálogo oficial porque
 * `scripts/build-catalog.mjs` lo regenera desde TodoFP.
 */
export interface AliasCicloDefinicion {
  /** Forma de presentación de la sigla. */
  readonly alias: string;
  /** Claves normalizadas que activan el alias. */
  readonly claves: readonly string[];
  /** Nombre corto oficial del ciclo en el catálogo de TodoFP. */
  readonly nombreCorto: string;
  readonly grado: Grado;
}

export interface AliasGradoDefinicion {
  readonly alias: string;
  readonly claves: readonly string[];
  readonly grado: Grado;
  readonly etiqueta: string;
}

export const ALIAS_CICLOS: readonly AliasCicloDefinicion[] = [
  {
    alias: "DAM",
    claves: ["dam"],
    nombreCorto: "Desarrollo de Aplicaciones Multiplataforma",
    grado: "superior",
  },
  {
    alias: "DAW",
    claves: ["daw"],
    nombreCorto: "Desarrollo de Aplicaciones Web",
    grado: "superior",
  },
  {
    alias: "ASIR",
    claves: ["asir"],
    nombreCorto: "Administración de Sistemas Informáticos en Red",
    grado: "superior",
  },
  {
    alias: "SMR",
    claves: ["smr"],
    nombreCorto: "Sistemas Microinformáticos y Redes",
    grado: "medio",
  },
  {
    alias: "TCAE",
    claves: ["tcae"],
    nombreCorto: "Cuidados Auxiliares de Enfermería",
    grado: "medio",
  },
  {
    alias: "TSEAS",
    claves: ["tseas"],
    nombreCorto: "Enseñanza y Animación Sociodeportiva",
    grado: "superior",
  },
  {
    alias: "TSAF",
    claves: ["tsaf"],
    nombreCorto: "Acondicionamiento Físico",
    grado: "superior",
  },
  {
    alias: "TES",
    claves: ["tes"],
    nombreCorto: "Emergencias Sanitarias",
    grado: "medio",
  },
];

export const ALIAS_GRADOS: readonly AliasGradoDefinicion[] = [
  { alias: "GS", claves: ["gs"], grado: "superior", etiqueta: "Grado Superior" },
  { alias: "CFGS", claves: ["cfgs"], grado: "superior", etiqueta: "Grado Superior" },
  { alias: "GM", claves: ["gm"], grado: "medio", etiqueta: "Grado Medio" },
  { alias: "CFGM", claves: ["cfgm"], grado: "medio", etiqueta: "Grado Medio" },
  { alias: "GB", claves: ["gb"], grado: "basico", etiqueta: "Grado Básico" },
  { alias: "CFGB", claves: ["cfgb"], grado: "basico", etiqueta: "Grado Básico" },
  { alias: "FPB", claves: ["fpb"], grado: "basico", etiqueta: "Grado Básico" },
];
