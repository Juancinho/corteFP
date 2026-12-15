import { normalizarTexto } from "@/lib/fp-utils";
import { COMUNIDAD_IDS, CURSO_REGEX, MODALIDADES, TURNOS } from "@/types/fp-base";
import type { ComunidadId, Modalidad, RegistroAdmision, Turno } from "@/types/fp";

/**
 * Códec del enlace de comparativa compartida.
 *
 * El enlace no guarda una instantánea de las notas: guarda la clave funcional
 * de cada fila (los mismos campos que `getClaveUnicaRegistro`). Así el enlace
 * sigue siendo válido si cambian las notas del mismo curso y puede resolverse
 * al curso más reciente cuando la comunidad actualiza sus datos.
 *
 * Formato: `/comparar?c=1.<base64url(JSON)>`
 * - El prefijo `1.` es la versión del formato.
 * - El JSON es un array de tuplas de 8 cadenas en orden fijo:
 *   [comunidadId, codigoCentro, codigoCiclo, modalidad, turno, curso,
 *    adjudicacion, viaAcceso]
 * - base64url (sin `=`) solo usa `A-Z a-z 0-9 - _`, de modo que
 *   `URLSearchParams` lo decodifica sin ambigüedad.
 *
 * Este módulo es puro y sin dependencias de Zod ni de Node para poder
 * importarse tanto en componentes cliente como en la ruta API.
 */

export const COMPARE_SHARE_PARAM = "c";
export const COMPARE_SHARE_VERSION = 1;
export const MAX_COMPARE_COMPARTIDOS = 4;
/** Límite duro del valor de `c` (el máximo real observado hoy es ~716). */
export const MAX_SHARE_TOKEN_LENGTH = 2048;
export const COMPARE_SHARE_PATH = "/comparar";

export interface ClaveRegistroCompartida {
  comunidadId: ComunidadId;
  codigoCentro: string;
  codigoCiclo: string;
  modalidad: Modalidad;
  turno: Turno;
  curso: string;
  adjudicacion: string;
  viaAcceso: string;
}

type RegistroConClave = Pick<RegistroAdmision, "comunidadId" | "centro" | "ciclo" | "admision">;

export function claveDesdeRegistro(registro: RegistroConClave): ClaveRegistroCompartida {
  return {
    comunidadId: registro.comunidadId,
    codigoCentro: registro.centro.codigoCentro,
    codigoCiclo: registro.ciclo.codigoCiclo,
    modalidad: registro.ciclo.modalidad,
    turno: registro.ciclo.turno,
    curso: registro.admision.curso,
    adjudicacion: registro.admision.adjudicacion,
    viaAcceso: registro.admision.viaAcceso,
  };
}

/** Misma clave normalizada que `getClaveUnicaRegistro`, en el mismo orden. */
export function claveNormalizada(clave: ClaveRegistroCompartida): string {
  return [
    clave.comunidadId,
    clave.codigoCentro,
    clave.codigoCiclo,
    clave.modalidad,
    clave.turno,
    clave.curso,
    clave.adjudicacion,
    clave.viaAcceso,
  ]
    .map((parte) => normalizarTexto(parte))
    .join("|");
}

/** Clave de la misma oferta/vía/adjudicación ignorando el curso. */
export function claveSinCursoNormalizada(clave: ClaveRegistroCompartida): string {
  return [
    clave.comunidadId,
    clave.codigoCentro,
    clave.codigoCiclo,
    clave.modalidad,
    clave.turno,
    clave.adjudicacion,
    clave.viaAcceso,
  ]
    .map((parte) => normalizarTexto(parte))
    .join("|");
}

function claveATupla(clave: ClaveRegistroCompartida): string[] {
  return [
    clave.comunidadId,
    clave.codigoCentro,
    clave.codigoCiclo,
    clave.modalidad,
    clave.turno,
    clave.curso,
    clave.adjudicacion,
    clave.viaAcceso,
  ];
}

function esCadenaValida(valor: unknown, min: number, max: number): valor is string {
  return typeof valor === "string" && valor === valor.trim() && valor.length >= min && valor.length <= max;
}

function validarClave(valor: unknown): ClaveRegistroCompartida | null {
  if (!Array.isArray(valor) || valor.length !== 8) return null;
  const [comunidadId, codigoCentro, codigoCiclo, modalidad, turno, curso, adjudicacion, viaAcceso] =
    valor;
  if (
    typeof comunidadId !== "string" ||
    !(COMUNIDAD_IDS as readonly string[]).includes(comunidadId)
  ) {
    return null;
  }
  if (!esCadenaValida(codigoCentro, 3, 24) || !esCadenaValida(codigoCiclo, 2, 24)) return null;
  if (typeof modalidad !== "string" || !(MODALIDADES as readonly string[]).includes(modalidad)) {
    return null;
  }
  if (typeof turno !== "string" || !(TURNOS as readonly string[]).includes(turno)) return null;
  if (typeof curso !== "string" || !CURSO_REGEX.test(curso)) return null;
  if (!esCadenaValida(adjudicacion, 2, 80) || !esCadenaValida(viaAcceso, 2, 100)) return null;
  return {
    comunidadId: comunidadId as ComunidadId,
    codigoCentro,
    codigoCiclo,
    modalidad: modalidad as Modalidad,
    turno: turno as Turno,
    curso,
    adjudicacion,
    viaAcceso,
  };
}

function aBase64Url(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let binario = "";
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function desdeBase64Url(token: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  const resto = token.length % 4;
  if (resto === 1) return null;
  const base64 = token.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - resto) % 4);
  try {
    const binario = atob(base64);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Serializa una lista de claves en un token canónico: elimina duplicados por
 * clave normalizada conservando el orden, limita a 4 y usa siempre la misma
 * representación (versión + JSON sin espacios + base64url sin relleno).
 */
export function serializarClaves(claves: readonly ClaveRegistroCompartida[]): string {
  const unicas: ClaveRegistroCompartida[] = [];
  const vistas = new Set<string>();
  for (const clave of claves) {
    const normalizada = claveNormalizada(clave);
    if (vistas.has(normalizada)) continue;
    vistas.add(normalizada);
    unicas.push(clave);
    if (unicas.length >= MAX_COMPARE_COMPARTIDOS) break;
  }
  const json = JSON.stringify(unicas.map(claveATupla));
  return `${COMPARE_SHARE_VERSION}.${aBase64Url(json)}`;
}

export function codificarComparativa(registros: readonly RegistroConClave[]): string {
  return serializarClaves(registros.map(claveDesdeRegistro));
}

export type MotivoEnlaceInvalido = "invalido" | "version_no_soportada" | "demasiado_largo";

export type ResultadoDecodificacion =
  | { ok: true; claves: ClaveRegistroCompartida[]; descartadas: number }
  | { ok: false; motivo: MotivoEnlaceInvalido };

export function decodificarComparativa(raw: string): ResultadoDecodificacion {
  if (typeof raw !== "string") return { ok: false, motivo: "invalido" };
  const token = raw.trim();
  if (!token) return { ok: false, motivo: "invalido" };
  if (token.length > MAX_SHARE_TOKEN_LENGTH) return { ok: false, motivo: "demasiado_largo" };

  const punto = token.indexOf(".");
  if (punto <= 0 || punto === token.length - 1) return { ok: false, motivo: "invalido" };

  const version = token.slice(0, punto);
  if (version !== String(COMPARE_SHARE_VERSION)) {
    return {
      ok: false,
      motivo: /^\d+$/.test(version) ? "version_no_soportada" : "invalido",
    };
  }

  const json = desdeBase64Url(token.slice(punto + 1));
  if (json === null) return { ok: false, motivo: "invalido" };

  let parseado: unknown;
  try {
    parseado = JSON.parse(json);
  } catch {
    return { ok: false, motivo: "invalido" };
  }
  if (!Array.isArray(parseado)) return { ok: false, motivo: "invalido" };

  const claves: ClaveRegistroCompartida[] = [];
  const vistas = new Set<string>();
  let descartadas = 0;
  for (const bruto of parseado) {
    const clave = validarClave(bruto);
    if (!clave) {
      descartadas += 1;
      continue;
    }
    const normalizada = claveNormalizada(clave);
    if (vistas.has(normalizada) || claves.length >= MAX_COMPARE_COMPARTIDOS) {
      descartadas += 1;
      continue;
    }
    vistas.add(normalizada);
    claves.push(clave);
  }

  return { ok: true, claves, descartadas };
}

/** URL absoluta del enlace compartible a partir del token. */
export function crearUrlComparativa(token: string, origen: string): string {
  const base = origen.replace(/\/+$/, "");
  return `${base}${COMPARE_SHARE_PATH}?${COMPARE_SHARE_PARAM}=${encodeURIComponent(token)}`;
}

/** Lee el parámetro `c` de una query string; `null` si no hay token. */
export function leerTokenCompartido(search: string): string | null {
  const valor = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get(
    COMPARE_SHARE_PARAM,
  );
  if (!valor) return null;
  const token = valor.trim();
  return token.length > 0 ? token : null;
}
