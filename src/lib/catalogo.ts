import { normalizarTexto } from "@/lib/fp-utils";

/**
 * Utilidades para casar los títulos oficiales de TodoFP («Técnico Superior en
 * Higiene Bucodental») con los nombres que publica Educaweb («Higiene
 * Bucodental», «Higiene Bucodental (bilingüe inglés)», dobles titulaciones…).
 * No sustituyen al catálogo: solo sirven para marcar disponibilidad de notas.
 */

const SUFIJO_ACCESO = /\s*\((?:Acceso\s+(?:GS|GM)|Título\s+LOGSE)\)\s*$/gi;

const PREFIJO_NIVEL =
  /^(?:Título Profesional Básico(?:\s+en)?|Técnico Superior(?:\s+en)?|Técnico Deportivo Superior(?:\s+en)?|Técnico Deportivo(?:\s+en)?|Técnico(?:\s+en)?|Curso de [Ee]specialización(?:\s+(?:en|de))?)\s+/;

const PALABRAS_VACIAS = new Set([
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "en",
  "y",
  "al",
  "a",
  "con",
  "para",
  "por",
  "un",
  "una",
]);

/** Nombre oficial sin sufijos de acceso ni marcas LOGSE: listo para mostrar. */
export function limpiarNombreOficial(nombre: string): string {
  return nombre.replace(SUFIJO_ACCESO, "").replace(/\s{2,}/g, " ").trim();
}

/** Nombre oficial sin el prefijo de nivel: «Higiene Bucodental». */
export function nombreCortoOficial(nombre: string): string {
  const limpio = limpiarNombreOficial(nombre);
  const corto = limpio.replace(PREFIJO_NIVEL, "").trim();
  return corto.length >= 3 ? corto : limpio;
}

/** Clave tolerante a artículos, preposiciones, acentos y paréntesis. */
export function claveCicloComparacion(nombre: string): string {
  return normalizarTexto(nombre.replace(/\([^()]*\)/g, " "))
    .split(" ")
    .filter((token) => token.length > 0 && !PALABRAS_VACIAS.has(token))
    .join(" ");
}

/** Claves de un título de Educaweb, separando dobles titulaciones con «+». */
export function partesCicloEducaweb(nombre: string): string[] {
  const sinParentesis = nombre.replace(/\([^()]*\)/g, " ");
  const partes = sinParentesis
    .split(/\s+\+\s+/)
    .map((parte) => claveCicloComparacion(parte))
    .filter(Boolean);
  const claveEntera = claveCicloComparacion(nombre);
  return [...new Set([...partes, claveEntera].filter(Boolean))];
}
