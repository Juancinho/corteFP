import type { SearchIndexItem, SearchItemType } from "@/types/fp";

export const TIPO_BUSQUEDA_LABEL: Record<SearchItemType, string> = {
  ciclo: "Ciclos",
  centro: "Centros",
  localidad: "Localidades",
  familia: "Familias profesionales",
  comunidad: "Comunidades",
};

/** Agrupa elementos ya ordenados por relevancia conservando su orden interno. */
export function agruparItems(
  items: SearchIndexItem[],
): { tipo: SearchItemType; label: string; items: SearchIndexItem[] }[] {
  const grupos = new Map<SearchItemType, SearchIndexItem[]>();
  for (const item of items) {
    const lista = grupos.get(item.tipo) ?? [];
    lista.push(item);
    grupos.set(item.tipo, lista);
  }
  return (Object.keys(TIPO_BUSQUEDA_LABEL) as SearchItemType[])
    .filter((tipo) => grupos.has(tipo))
    .map((tipo) => ({
      tipo,
      label: TIPO_BUSQUEDA_LABEL[tipo],
      items: grupos.get(tipo) ?? [],
    }));
}

/** Agrupa resultados por tipo conservando el orden de relevancia dentro de cada grupo. */
export function agruparResultados(
  resultados: { item: SearchIndexItem }[],
): { tipo: SearchItemType; label: string; items: SearchIndexItem[] }[] {
  return agruparItems(resultados.map((r) => r.item));
}
