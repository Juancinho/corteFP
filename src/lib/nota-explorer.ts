import { getReglaEscala } from "@/data/escalas";
import {
  getEscalaParaGrado,
  getViasParaGrado,
} from "@/lib/fp-utils";
import {
  crearContextoCompatibilidad,
  evaluarCompatibilidad,
  type ContextoCompatibilidad,
  type ResultadoCompatibilidad,
} from "@/lib/nota-compatibilidad";
import {
  normalizarNota,
  parsearNumeroNota,
  redondearNota,
  type PerfilNota,
} from "@/lib/nota-perfil";
import type { ComunidadId, Grado, OpcionesFiltro } from "@/types/fp";

/** De dónde sale la nota activa en la consulta actual. */
export type NotaFuente = "url" | "perfil" | "manual" | null;

export type AvisoNota =
  | { tipo: "url-fuera-rango"; valor: number; escala: number }
  | { tipo: "url-invalida" }
  | { tipo: "via-no-disponible"; via: string; grado: Grado };

export interface ContextoNota {
  grado: Grado;
  escala: number;
  reglaId: string;
  vias: string[];
  compatibilidad: ContextoCompatibilidad;
}

/** Contexto de escala/baremo y vías disponibles para un grado en una comunidad. */
export function obtenerContextoNota(
  comunidadId: ComunidadId,
  opciones: OpcionesFiltro,
  grado: Grado | null | undefined,
): ContextoNota | null {
  if (!grado) return null;
  if (!opciones.grados.includes(grado)) return null;
  const escala = getEscalaParaGrado(opciones, grado);
  const regla = getReglaEscala(comunidadId, grado);
  const vias = getViasParaGrado(opciones, grado);
  return {
    grado,
    escala,
    reglaId: regla?.reglaId ?? "",
    vias,
    compatibilidad: crearContextoCompatibilidad(comunidadId, grado, escala, vias),
  };
}

export function evaluarPerfilEnContexto(
  perfil: PerfilNota | null,
  contexto: ContextoNota | null,
): ResultadoCompatibilidad {
  if (!perfil) return { estado: "sin_perfil" };
  if (!contexto) {
    return { estado: "incompatible", perfil, motivo: "grado_no_disponible", permiteMismoNumero: false };
  }
  return evaluarCompatibilidad(perfil, contexto.compatibilidad);
}

export interface ResolucionNota {
  grado: Grado | null;
  viaAcceso: string | null;
  usarNota: boolean;
  /** null = no hay nota activa; el llamador usa su valor por defecto (nunca se guarda). */
  notaUsuario: number | null;
  fuente: NotaFuente;
  aviso: AvisoNota | null;
}

/**
 * Resuelve la nota activa a partir de la URL y del perfil guardado.
 *
 * Precedencia:
 * 1. `nota` explícita en la URL (se respeta siempre; nunca sobrescribe el perfil).
 * 2. Perfil guardado, solo si no está en pausa y es compatible con el contexto.
 * 3. Sin comparación.
 *
 * Si la URL no fija grado y el perfil es compatible, se adopta el grado del
 * perfil (y su vía literal si existe en la comunidad destino).
 */
export function resolverNotaInicial(args: {
  comunidadId: ComunidadId;
  opciones: OpcionesFiltro;
  gradoUrl: Grado | null;
  viaUrl: string | null;
  notaRaw: string | undefined;
  perfil: PerfilNota | null;
  pausada: boolean;
  /**
   * Si la URL no fija grado pero trae otros filtros (q, familia, localidad…),
   * no se adopta el grado del perfil para no ocultar resultados de una búsqueda.
   * Por defecto true (entrada limpia a la comunidad).
   */
  puedeAdoptarGrado?: boolean;
}): ResolucionNota {
  const {
    comunidadId,
    opciones,
    gradoUrl,
    viaUrl,
    notaRaw,
    perfil,
    pausada,
    puedeAdoptarGrado = true,
  } = args;
  const escalaBase = getEscalaParaGrado(opciones, gradoUrl);

  if (notaRaw !== undefined && notaRaw.trim() !== "") {
    const numero = parsearNumeroNota(notaRaw);
    if (numero === null) {
      return {
        grado: gradoUrl,
        viaAcceso: viaUrl,
        usarNota: false,
        notaUsuario: null,
        fuente: null,
        aviso: { tipo: "url-invalida" },
      };
    }
    const normalizada = normalizarNota(numero, escalaBase);
    if (normalizada === null) {
      return {
        grado: gradoUrl,
        viaAcceso: viaUrl,
        usarNota: false,
        notaUsuario: null,
        fuente: null,
        aviso: { tipo: "url-fuera-rango", valor: redondearNota(numero), escala: escalaBase },
      };
    }
    return {
      grado: gradoUrl,
      viaAcceso: viaUrl,
      usarNota: true,
      notaUsuario: normalizada,
      fuente: "url",
      aviso: null,
    };
  }

  if (perfil && !pausada) {
    const gradoObjetivo = gradoUrl ?? (puedeAdoptarGrado ? perfil.grado : null);
    const contexto = gradoObjetivo
      ? obtenerContextoNota(comunidadId, opciones, gradoObjetivo)
      : null;
    if (contexto) {
      const compatibilidad = evaluarCompatibilidad(perfil, contexto.compatibilidad);
      if (compatibilidad.estado === "compatible") {
        const viaAcceso = viaUrl ?? compatibilidad.viaAplicable ?? null;
        const aviso: AvisoNota | null =
          !viaUrl && perfil.viaAcceso && !compatibilidad.viaAplicable
            ? { tipo: "via-no-disponible", via: perfil.viaAcceso, grado: contexto.grado }
            : null;
        return {
          grado: gradoObjetivo,
          viaAcceso,
          usarNota: true,
          notaUsuario: normalizarNota(perfil.valor, contexto.escala) ?? perfil.valor,
          fuente: "perfil",
          aviso,
        };
      }
    }
  }

  return {
    grado: gradoUrl,
    viaAcceso: viaUrl,
    usarNota: false,
    notaUsuario: null,
    fuente: null,
    aviso: null,
  };
}
