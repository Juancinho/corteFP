import { getReglaEscala } from "@/data/escalas";
import type { PerfilNota } from "@/lib/nota-perfil";
import type { ComunidadId, Grado } from "@/types/fp";

export interface ContextoCompatibilidad {
  comunidadId: ComunidadId;
  grado: Grado;
  escala: number;
  reglaId: string;
  viasDisponibles: readonly string[];
}

export type MotivoIncompatibilidad =
  | "grado_distinto"
  | "grado_no_disponible"
  | "escala_distinta"
  | "baremo_distinto"
  | "perfil_obsoleto";

export type ResultadoCompatibilidad =
  | { estado: "sin_perfil" }
  | { estado: "compatible"; perfil: PerfilNota; viaAplicable: string | null }
  | {
      estado: "incompatible";
      perfil: PerfilNota;
      motivo: MotivoIncompatibilidad;
      /** Solo true cuando la escala numérica coincide pero el baremo no. */
      permiteMismoNumero: boolean;
    };

export function crearContextoCompatibilidad(
  comunidadId: ComunidadId,
  grado: Grado,
  escala: number,
  viasDisponibles: readonly string[],
): ContextoCompatibilidad {
  return {
    comunidadId,
    grado,
    escala,
    reglaId: getReglaEscala(comunidadId, grado)?.reglaId ?? "",
    viasDisponibles,
  };
}

/**
 * Decide si un perfil guardado se puede reutilizar tal cual en un contexto
 * (comunidad + grado con su escala y baremo):
 * - Solo es compatible si coinciden grado, escala y `reglaId`.
 * - La vía solo se aplica automáticamente si la etiqueta literal existe en
 *   las vías disponibles para ese grado en la comunidad destino.
 * - Nunca convierte valores entre baremos aditivos o multiplicativos.
 */
export function evaluarCompatibilidad(
  perfil: PerfilNota | null | undefined,
  contexto: ContextoCompatibilidad,
): ResultadoCompatibilidad {
  if (!perfil) return { estado: "sin_perfil" };

  if (perfil.grado !== contexto.grado) {
    return {
      estado: "incompatible",
      perfil,
      motivo: "grado_distinto",
      permiteMismoNumero: false,
    };
  }

  if (!contexto.reglaId) {
    return {
      estado: "incompatible",
      perfil,
      motivo: "grado_no_disponible",
      permiteMismoNumero: false,
    };
  }

  if (perfil.reglaId === contexto.reglaId && perfil.escala === contexto.escala) {
    const viaAplicable =
      perfil.viaAcceso && contexto.viasDisponibles.includes(perfil.viaAcceso)
        ? perfil.viaAcceso
        : null;
    return { estado: "compatible", perfil, viaAplicable };
  }

  // Misma comunidad y mismo grado pero la regla ya no coincide con la tabla
  // actual: el baremo ha cambiado desde que se guardó el perfil.
  if (perfil.comunidadId === contexto.comunidadId) {
    return {
      estado: "incompatible",
      perfil,
      motivo: "perfil_obsoleto",
      permiteMismoNumero: false,
    };
  }

  if (perfil.escala !== contexto.escala) {
    return {
      estado: "incompatible",
      perfil,
      motivo: "escala_distinta",
      permiteMismoNumero: false,
    };
  }

  return {
    estado: "incompatible",
    perfil,
    motivo: "baremo_distinto",
    permiteMismoNumero: perfil.valor <= contexto.escala,
  };
}

export function perfilCompatible(
  perfil: PerfilNota | null | undefined,
  contexto: ContextoCompatibilidad,
): boolean {
  return evaluarCompatibilidad(perfil, contexto).estado === "compatible";
}
