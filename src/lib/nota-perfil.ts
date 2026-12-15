import { COMUNIDAD_IDS, GRADOS } from "@/types/fp-base";
import type { ComunidadId, Grado } from "@/types/fp";

/** Clave de localStorage para «Mi nota» global (solo en este dispositivo). */
export const NOTA_STORAGE_KEY = "cortefp-nota-v1";
export const NOTA_STORAGE_VERSION = 1;
/** Pausa por pestaña: si se apaga el interruptor no se reaplica sola al navegar. */
export const NOTA_PAUSA_SESSION_KEY = "cortefp-nota-pausada";

export interface PerfilNota {
  /** Nota en la escala del baremo de origen, redondeada a 2 decimales. */
  valor: number;
  /** Escala máxima del baremo (10, 16, 17, 22, 26, 28, 70, 80, 90…). */
  escala: number;
  grado: Grado;
  /** Etiqueta literal de la vía o cupo en la comunidad de origen; null = sin especificar. */
  viaAcceso: string | null;
  /** Comunidad donde se introdujo el perfil. */
  comunidadId: ComunidadId;
  /** Identificador de la regla de baremo (ver `src/data/escalas.ts`). */
  reglaId: string;
  /** Fecha ISO de la última edición. */
  actualizadoEn: string;
}

export type DatosPerfilNota = Omit<PerfilNota, "actualizadoEn">;

export function redondearNota(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/** Devuelve la nota redondeada o null si no es un número válido dentro de la escala. */
export function normalizarNota(valor: number, escala: number): number | null {
  if (!Number.isFinite(valor) || !Number.isFinite(escala) || escala <= 0) return null;
  if (valor < 0 || valor > escala) return null;
  return redondearNota(valor);
}

/** Acepta coma o punto decimal y rechaza texto vacío o con caracteres raros. */
export function parsearNumeroNota(texto: string): number | null {
  const limpio = texto.trim().replace(/\s+/g, "");
  if (!limpio) return null;
  if (!/^-?\d+(?:[.,]\d*)?$/.test(limpio)) return null;
  const numero = Number(limpio.replace(",", "."));
  return Number.isFinite(numero) ? numero : null;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function esGrado(valor: unknown): valor is Grado {
  return typeof valor === "string" && (GRADOS as readonly string[]).includes(valor);
}

function esComunidadId(valor: unknown): valor is ComunidadId {
  return typeof valor === "string" && (COMUNIDAD_IDS as readonly string[]).includes(valor);
}

/**
 * Validación ligera sin Zod (igual que CompareProvider): el perfil procede de
 * la propia app, así que basta comprobar forma, rangos y enumerados.
 */
export function parsearPerfilNota(valor: unknown): PerfilNota | null {
  if (!esObjeto(valor)) return null;
  const {
    valor: nota,
    escala,
    grado,
    viaAcceso,
    comunidadId,
    reglaId,
    actualizadoEn,
  } = valor;

  if (typeof nota !== "number" || !Number.isFinite(nota)) return null;
  if (typeof escala !== "number" || !Number.isFinite(escala) || escala < 1 || escala > 100) {
    return null;
  }
  if (nota < 0 || nota > escala) return null;
  if (!esGrado(grado)) return null;
  if (!esComunidadId(comunidadId)) return null;
  if (typeof reglaId !== "string" || reglaId.trim().length === 0) return null;
  if (typeof actualizadoEn !== "string" || Number.isNaN(Date.parse(actualizadoEn))) return null;
  if (viaAcceso !== null && typeof viaAcceso !== "string") return null;

  const viaLimpia = typeof viaAcceso === "string" ? viaAcceso.trim() : "";
  return {
    valor: redondearNota(nota),
    escala,
    grado,
    viaAcceso: viaLimpia.length > 0 ? viaLimpia : null,
    comunidadId,
    reglaId: reglaId.trim(),
    actualizadoEn,
  };
}

/** Parsea el JSON guardado en localStorage (`{ version: 1, perfil }`). */
export function parsearAlmacenNota(raw: string | null): PerfilNota | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!esObjeto(parsed)) return null;
    if (parsed.version !== NOTA_STORAGE_VERSION) return null;
    return parsearPerfilNota(parsed.perfil);
  } catch {
    return null;
  }
}

export function serializarAlmacenNota(perfil: PerfilNota | null): string | null {
  if (!perfil) return null;
  return JSON.stringify({ version: NOTA_STORAGE_VERSION, perfil });
}

function obtenerLocalStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function obtenerSessionStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function leerPerfilNota(storage: Storage | null = obtenerLocalStorage()): PerfilNota | null {
  if (!storage) return null;
  try {
    return parsearAlmacenNota(storage.getItem(NOTA_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Devuelve false si no se pudo escribir (modo privado estricto, cuota, sin storage). */
export function escribirPerfilNota(
  perfil: PerfilNota | null,
  storage: Storage | null = obtenerLocalStorage(),
): boolean {
  if (!storage) return false;
  try {
    const raw = serializarAlmacenNota(perfil);
    if (raw === null) storage.removeItem(NOTA_STORAGE_KEY);
    else storage.setItem(NOTA_STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

export function crearPerfilNota(datos: DatosPerfilNota, fecha: Date = new Date()): PerfilNota | null {
  const valor = normalizarNota(datos.valor, datos.escala);
  if (valor === null) return null;
  const reglaId = datos.reglaId.trim();
  if (!reglaId) return null;
  const via = datos.viaAcceso?.trim() ?? "";
  return {
    valor,
    escala: datos.escala,
    grado: datos.grado,
    viaAcceso: via.length > 0 ? via : null,
    comunidadId: datos.comunidadId,
    reglaId,
    actualizadoEn: fecha.toISOString(),
  };
}

export function leerPausaNota(storage: Storage | null = obtenerSessionStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(NOTA_PAUSA_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function escribirPausaNota(
  pausada: boolean,
  storage: Storage | null = obtenerSessionStorage(),
): void {
  if (!storage) return;
  try {
    if (pausada) storage.setItem(NOTA_PAUSA_SESSION_KEY, "1");
    else storage.removeItem(NOTA_PAUSA_SESSION_KEY);
  } catch {
    // Sin sessionStorage: la pausa solo vive en memoria durante la sesión.
  }
}
