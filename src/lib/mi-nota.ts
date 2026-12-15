import { getReglaEscala } from "@/data/escalas";
import {
  crearPerfilNota,
  escribirPerfilNota,
  NOTA_STORAGE_KEY,
  serializarAlmacenNota,
} from "@/lib/nota-perfil";
import {
  MI_NOTA_EVENT,
  MI_NOTA_STORAGE_KEY,
  type MiNotaGuardada,
} from "@/types/baremo-base";
import type { ComunidadId, Grado } from "@/types/fp";

/**
 * Guarda el resultado de la calculadora como «mi nota» en este dispositivo.
 * Además de la copia propia de la calculadora (con curso y regla de baremo),
 * sincroniza el perfil canónico de «Mi nota global» cuando la comunidad y el
 * grado tienen una regla de escala equivalente, para que el explorador y la
 * ficha reutilicen la nota sin conversiones. No se guardan los datos
 * intermedios del formulario (nota media, año, etc.).
 */
export function guardarMiNota(
  nota: Omit<MiNotaGuardada, "version" | "actualizadoEn">,
): MiNotaGuardada | null {
  if (typeof window === "undefined") return null;
  const registro: MiNotaGuardada = {
    ...nota,
    version: 1,
    actualizadoEn: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(MI_NOTA_STORAGE_KEY, JSON.stringify(registro));

    const regla = getReglaEscala(nota.comunidadId, nota.grado);
    if (regla && regla.escala === nota.escala) {
      const perfil = crearPerfilNota({
        valor: nota.valor,
        escala: nota.escala,
        grado: nota.grado as Grado,
        viaAcceso: null,
        comunidadId: nota.comunidadId as ComunidadId,
        reglaId: regla.reglaId,
      });
      if (perfil && escribirPerfilNota(perfil)) {
        window.dispatchEvent(
          new StorageEvent("storage", {
            key: NOTA_STORAGE_KEY,
            newValue: serializarAlmacenNota(perfil),
          }),
        );
      }
    }

    window.dispatchEvent(new CustomEvent<MiNotaGuardada>(MI_NOTA_EVENT, { detail: registro }));
    return registro;
  } catch {
    return null;
  }
}

export function leerMiNota(): MiNotaGuardada | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MI_NOTA_STORAGE_KEY);
    if (!raw) return null;
    const parseado: unknown = JSON.parse(raw);
    if (typeof parseado !== "object" || parseado === null) return null;
    const nota = parseado as Partial<MiNotaGuardada>;
    if (
      typeof nota.valor !== "number" ||
      typeof nota.escala !== "number" ||
      typeof nota.comunidadId !== "string" ||
      typeof nota.grado !== "string" ||
      typeof nota.reglaId !== "string" ||
      typeof nota.curso !== "string"
    ) {
      return null;
    }
    return nota as MiNotaGuardada;
  } catch {
    return null;
  }
}
