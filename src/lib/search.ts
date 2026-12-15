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

interface DocumentoIndexado {
  item: SearchIndexItem;
  titulo: string;
  subtitulo: string;
  keywords: string;
  haystack: string;
}

/**
 * El índice se normaliza una sola vez por array (el repositorio lo memoriza).
 * Así cada búsqueda en el servidor evita repetir miles de normalizaciones.
 */
const cacheDocumentos = new WeakMap<SearchIndexItem[], DocumentoIndexado[]>();

function getDocumentos(items: SearchIndexItem[]): DocumentoIndexado[] {
  let docs = cacheDocumentos.get(items);
  if (!docs) {
    docs = items.map((item) => {
      const titulo = normalizarTexto(item.titulo);
      const subtitulo = normalizarTexto(item.subtitulo);
      const keywords = normalizarTexto(item.keywords);
      return { item, titulo, subtitulo, keywords, haystack: `${titulo} ${subtitulo} ${keywords}` };
    });
    cacheDocumentos.set(items, docs);
  }
  return docs;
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
  return buscarEnIndiceConTotal(items, consulta, limite).resultados;
}

/** Igual que `buscarEnIndice`, pero devuelve también el total de coincidencias. */
export function buscarEnIndiceConTotal(
  items: SearchIndexItem[],
  consulta: string,
  limite = 24,
): { resultados: ResultadoBusqueda[]; items: SearchIndexItem[]; total: number } {
  const q = normalizarTexto(consulta);
  if (!q) return { resultados: [], items: [], total: 0 };
  const terminos = q.split(" ").filter(Boolean);
  const resultados: ResultadoBusqueda[] = [];

  for (const doc of getDocumentos(items)) {
    if (!terminos.every((t) => doc.haystack.includes(t))) continue;

    let score = 0;
    if (doc.titulo === q) score += 100;
    else if (doc.titulo.startsWith(q)) score += 55;
    else if (doc.titulo.includes(q)) score += 32;
    for (const termino of terminos) {
      if (doc.titulo.startsWith(termino)) score += 12;
      else if (doc.titulo.includes(termino)) score += 7;
      if (doc.keywords.includes(termino)) score += 2;
    }
    resultados.push({ item: doc.item, score });
  }

  resultados.sort(
    (a, b) =>
      b.score - a.score ||
      ORDEN_TIPO[a.item.tipo] - ORDEN_TIPO[b.item.tipo] ||
      a.item.titulo.localeCompare(b.item.titulo, "es"),
  );
  const total = resultados.length;
  const recortados = resultados.slice(0, limite);
  return { resultados: recortados, items: recortados.map((r) => r.item), total };
}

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
  resultados: ResultadoBusqueda[],
): { tipo: SearchItemType; label: string; items: SearchIndexItem[] }[] {
  return agruparItems(resultados.map((r) => r.item));
}
