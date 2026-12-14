import { normalizarTexto } from "@/lib/fp-utils";
import type { SearchIndexItem, SearchItemType } from "@/types/fp";

const ORDEN_TIPO: Record<SearchItemType, number> = {
  ciclo: 0,
  centro: 1,
  localidad: 2,
  familia: 3,
  comunidad: 4,
};

export const TIPO_BUSQUEDA_LABEL: Record<SearchItemType, string> = {
  ciclo: "Ciclos",
  centro: "Centros",
  localidad: "Localidades",
  familia: "Familias profesionales",
  comunidad: "Comunidades",
};

export interface ResultadoBusqueda {
  item: SearchIndexItem;
  score: number;
}

/**
 * Búsqueda instantánea tolerante a acentos, mayúsculas y erratas leves de
 * espaciado. Todos los términos deben aparecer en el elemento.
 */
export function buscarEnIndice(
  items: SearchIndexItem[],
  consulta: string,
  limite = 24,
): ResultadoBusqueda[] {
  const q = normalizarTexto(consulta);
  if (!q) return [];
  const terminos = q.split(" ").filter(Boolean);
  const resultados: ResultadoBusqueda[] = [];

  for (const item of items) {
    const titulo = normalizarTexto(item.titulo);
    const subtitulo = normalizarTexto(item.subtitulo);
    const keywords = normalizarTexto(item.keywords);
    const haystack = `${titulo} ${subtitulo} ${keywords}`;
    if (!terminos.every((t) => haystack.includes(t))) continue;

    let score = 0;
    if (titulo === q) score += 100;
    else if (titulo.startsWith(q)) score += 55;
    else if (titulo.includes(q)) score += 32;
    for (const termino of terminos) {
      if (titulo.startsWith(termino)) score += 12;
      else if (titulo.includes(termino)) score += 7;
      if (keywords.includes(termino)) score += 2;
    }
    resultados.push({ item, score });
  }

  resultados.sort(
    (a, b) =>
      b.score - a.score ||
      ORDEN_TIPO[a.item.tipo] - ORDEN_TIPO[b.item.tipo] ||
      a.item.titulo.localeCompare(b.item.titulo, "es"),
  );
  return resultados.slice(0, limite);
}

/** Agrupa resultados por tipo conservando el orden de relevancia dentro de cada grupo. */
export function agruparResultados(
  resultados: ResultadoBusqueda[],
): { tipo: SearchItemType; label: string; items: SearchIndexItem[] }[] {
  const grupos = new Map<SearchItemType, SearchIndexItem[]>();
  for (const { item } of resultados) {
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
