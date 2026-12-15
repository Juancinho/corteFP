import type { ComunidadId, DatasetHistorico } from "@/types/fp";
import { descomprimirHistorico, type PayloadHistorico } from "@/lib/historico-payload";

/**
 * Carga diferida del histórico de una comunidad desde su JSON estático.
 * Cachea por sesión y deduplica peticiones simultáneas. Los errores de red no
 * se cachean para permitir reintentar al abrir la ficha o el comparador.
 */
const cache = new Map<string, DatasetHistorico | null>();
const enVuelo = new Map<string, Promise<DatasetHistorico | null>>();

export function historicoEnCache(id: ComunidadId): DatasetHistorico | null | undefined {
  return cache.get(id);
}

export async function cargarHistoricoComunidad(
  id: ComunidadId,
): Promise<DatasetHistorico | null> {
  if (cache.has(id)) return cache.get(id) ?? null;
  const existente = enVuelo.get(id);
  if (existente) return existente;

  const peticion = (async (): Promise<DatasetHistorico | null> => {
    try {
      const respuesta = await fetch(`/historico/${id}`, {
        headers: { Accept: "application/json" },
      });
      if (respuesta.status === 404) {
        cache.set(id, null);
        return null;
      }
      if (!respuesta.ok) return null;
      const payload = (await respuesta.json()) as PayloadHistorico;
      if (!payload || payload.v !== 1 || payload.comunidadId !== id) return null;
      const dataset = descomprimirHistorico(payload);
      cache.set(id, dataset);
      return dataset;
    } catch {
      return null;
    } finally {
      enVuelo.delete(id);
    }
  })();

  enVuelo.set(id, peticion);
  return peticion;
}
