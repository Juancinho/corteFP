import { COMUNIDAD_IDS, GRADOS } from "@/types/fp-base";
import { ORIGENES_ACADEMICOS } from "@/types/match";
import type { ComunidadId, Grado } from "@/types/fp";
import type { OrigenAcademico } from "@/types/match";

/**
 * Perfil ligero compartido para «Mi nota global» y «¿Dónde me da la nota?».
 * Se guarda solo en este dispositivo (localStorage) y se lee de forma
 * defensiva: cualquier valor desconocido se descarta. No incluye datos
 * identificativos ni se envía a ningún servidor.
 */
export const PERFIL_NOTA_STORAGE_KEY = "cortefp-perfil-nota-v1";
export const PERFIL_NOTA_EVENT = "cortefp:perfil-nota";

export interface PerfilNota {
  notaTexto: string;
  origen: OrigenAcademico;
  grado: Grado;
  familiaSlug: string | null;
  comunidades: ComunidadId[];
  baremos: Partial<Record<ComunidadId, number>>;
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

export function leerPerfilNota(): Partial<PerfilNota> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PERFIL_NOTA_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!esObjeto(parsed)) return null;
    const perfil: Partial<PerfilNota> = {};
    if (typeof parsed.notaTexto === "string") perfil.notaTexto = parsed.notaTexto;
    if (
      typeof parsed.origen === "string" &&
      (ORIGENES_ACADEMICOS as readonly string[]).includes(parsed.origen)
    ) {
      perfil.origen = parsed.origen as OrigenAcademico;
    }
    if (typeof parsed.grado === "string" && (GRADOS as readonly string[]).includes(parsed.grado)) {
      perfil.grado = parsed.grado as Grado;
    }
    if (typeof parsed.familiaSlug === "string") perfil.familiaSlug = parsed.familiaSlug;
    if (Array.isArray(parsed.comunidades)) {
      const ids = [
        ...new Set(
          parsed.comunidades.filter(
            (v): v is ComunidadId => typeof v === "string" && (COMUNIDAD_IDS as readonly string[]).includes(v),
          ),
        ),
      ];
      perfil.comunidades = ids;
    }
    if (esObjeto(parsed.baremos)) {
      const baremos: Partial<Record<ComunidadId, number>> = {};
      for (const [ccaa, valor] of Object.entries(parsed.baremos)) {
        if (
          (COMUNIDAD_IDS as readonly string[]).includes(ccaa) &&
          typeof valor === "number" &&
          Number.isFinite(valor) &&
          valor >= 0
        ) {
          baremos[ccaa as ComunidadId] = valor;
        }
      }
      perfil.baremos = baremos;
    }
    return perfil;
  } catch {
    return null;
  }
}

export function guardarPerfilNota(perfil: PerfilNota): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PERFIL_NOTA_STORAGE_KEY, JSON.stringify(perfil));
    window.dispatchEvent(new CustomEvent(PERFIL_NOTA_EVENT, { detail: perfil }));
  } catch {
    // Sin persistencia: la vista sigue funcionando en memoria.
  }
}
