import {
  claveDesdeRegistro,
  claveNormalizada,
  claveSinCursoNormalizada,
  type ClaveRegistroCompartida,
} from "@/lib/comparativa-compartida";
import type { CompareItem, ComunidadId, RegistroFP } from "@/types/fp";

export type EstadoResolucionCompartida = "exacto" | "actualizado" | "no_disponible";

export interface ResultadoResolucionCompartida {
  estado: EstadoResolucionCompartida;
  cursoSolicitado: string;
  cursoActual?: string;
  item?: CompareItem;
}

export interface RespuestaComparativaCompartida {
  v: 1;
  resultados: ResultadoResolucionCompartida[];
  descartadas: number;
  canonical: string;
}

export interface OpcionesResolucion {
  cargarRegistros: (id: ComunidadId) => readonly RegistroFP[];
  nombreComunidad: (id: ComunidadId) => string;
}

function crearItem(registro: RegistroFP, comunidadNombre: string): CompareItem {
  return {
    id: registro.id,
    comunidadId: registro.comunidadId,
    comunidadNombre,
    registro,
  };
}

/**
 * Resuelve las claves de una comparativa compartida contra los datos actuales.
 *
 * Reglas:
 * 1. Coincidencia exacta de la clave funcional completa (incluido curso) →
 *    `exacto`. Si solo cambian las notas del mismo registro, se muestran las
 *    actuales.
 * 2. Si no existe la fila exacta pero sí la misma oferta/vía/adjudicación en
 *    otro curso (p. ej. la comunidad ya publicó el curso siguiente), se
 *    devuelve la del curso más reciente (orden descendente de `AAAA-AAAA`) →
 *    `actualizado`.
 * 3. Cualquier otro caso (centro/ciclo/vía/cupo retirado, comunidad sin datos)
 *    → `no_disponible`. Nunca se sustituye por otra vía ni otro centro.
 *
 * Se cargan solo las comunidades presentes en la selección y una vez cada una.
 */
export function resolverComparativaCompartida(
  claves: readonly ClaveRegistroCompartida[],
  opciones: OpcionesResolucion,
): ResultadoResolucionCompartida[] {
  const cache = new Map<ComunidadId, readonly RegistroFP[]>();
  const cargar = (id: ComunidadId): readonly RegistroFP[] => {
    let registros = cache.get(id);
    if (!registros) {
      registros = opciones.cargarRegistros(id);
      cache.set(id, registros);
    }
    return registros;
  };

  return claves.map<ResultadoResolucionCompartida>((clave) => {
    const buscada = claveNormalizada(clave);
    const registros = cargar(clave.comunidadId);

    const exacto = registros.find(
      (registro) => claveNormalizada(claveDesdeRegistro(registro)) === buscada,
    );
    if (exacto) {
      return {
        estado: "exacto",
        cursoSolicitado: clave.curso,
        item: crearItem(exacto, opciones.nombreComunidad(clave.comunidadId)),
      };
    }

    const sinCurso = claveSinCursoNormalizada(clave);
    let actualizado: RegistroFP | undefined;
    for (const registro of registros) {
      if (claveSinCursoNormalizada(claveDesdeRegistro(registro)) !== sinCurso) continue;
      if (!actualizado || registro.admision.curso > actualizado.admision.curso) {
        actualizado = registro;
      }
    }
    if (actualizado) {
      return {
        estado: "actualizado",
        cursoSolicitado: clave.curso,
        cursoActual: actualizado.admision.curso,
        item: crearItem(actualizado, opciones.nombreComunidad(clave.comunidadId)),
      };
    }

    return { estado: "no_disponible", cursoSolicitado: clave.curso };
  });
}
