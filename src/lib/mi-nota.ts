import {
  MI_NOTA_EVENT,
  MI_NOTA_STORAGE_KEY,
  type MiNotaGuardada,
} from "@/types/baremo-base";

/**
 * Guarda el resultado de la calculadora como «mi nota» en este dispositivo.
 * Estructura mínima y desacoplada: si la mejora de «Mi nota global» define su
 * propio provider/almacén, basta con mapear este objeto en su lectura.
 * No se guardan los datos intermedios del formulario (nota media, año, etc.).
 */
export function guardarMiNota(nota: Omit<MiNotaGuardada, "version" | "actualizadoEn">): MiNotaGuardada | null {
  if (typeof window === "undefined") return null;
  const registro: MiNotaGuardada = {
    ...nota,
    version: 1,
    actualizadoEn: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(MI_NOTA_STORAGE_KEY, JSON.stringify(registro));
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
