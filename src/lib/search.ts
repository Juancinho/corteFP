import { nombreCortoOficial } from "@/lib/catalogo";
import {
  analizarConsulta,
  coincideAliasCiclo,
  type InterpretacionBusqueda,
} from "@/lib/search-aliases";
import { normalizarTexto } from "@/lib/texto";
import type { SearchIndexItem, SearchItemType } from "@/types/fp";

export {
  TIPO_BUSQUEDA_LABEL,
  agruparItems,
  agruparResultados,
} from "@/lib/search-groups";

export type { InterpretacionBusqueda } from "@/lib/search-aliases";

const ORDEN_TIPO: Record<SearchItemType, number> = {
  ciclo: 0,
  centro: 1,
  localidad: 2,
  familia: 3,
  comunidad: 4,
};

export interface ResultadoBusqueda {
  item: SearchIndexItem;
  score: number;
}

export interface ResultadoBusquedaConTotal {
  resultados: ResultadoBusqueda[];
  items: SearchIndexItem[];
  total: number;
  /** Presente solo cuando la consulta contiene siglas reconocidas. */
  interpretacion?: InterpretacionBusqueda[];
}

interface DocumentoIndexado {
  item: SearchIndexItem;
  titulo: string;
  /** Título sin el prefijo de nivel («Técnico Superior en…»), normalizado. */
  tituloCorto: string;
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
      const tituloCorto = normalizarTexto(nombreCortoOficial(item.titulo));
      const subtitulo = normalizarTexto(item.subtitulo);
      const keywords = normalizarTexto(item.keywords);
      return {
        item,
        titulo,
        tituloCorto,
        subtitulo,
        keywords,
        haystack: `${titulo} ${subtitulo} ${keywords}`,
      };
    });
    cacheDocumentos.set(items, docs);
  }
  return docs;
}

/**
 * Búsqueda instantánea tolerante a acentos, mayúsculas, signos y siglas de FP
 * (DAM, DAW, ASIR, TCAE, SMR, GS…). Sin siglas, todos los términos deben
 * aparecer en el elemento; con siglas de ciclo, los términos libres se exigen
 * todos y varias siglas de ciclo se combinan en OR.
 */
export function buscarEnIndice(
  items: SearchIndexItem[],
  consulta: string,
  limite = 24,
): ResultadoBusqueda[] {
  return buscarEnIndiceConTotal(items, consulta, limite).resultados;
}

/** Igual que `buscarEnIndice`, pero devuelve también el total y la interpretación. */
export function buscarEnIndiceConTotal(
  items: SearchIndexItem[],
  consulta: string,
  limite = 24,
): ResultadoBusquedaConTotal {
  const analizada = analizarConsulta(consulta);
  if (!analizada.q) return { resultados: [], items: [], total: 0 };

  const { q, terminos, aliasCiclos, grados, usaAlias } = analizada;
  const resultados: ResultadoBusqueda[] = [];

  for (const doc of getDocumentos(items)) {
    if (usaAlias) {
      // Las siglas de ciclo y de nivel solo se aplican a elementos de ciclo:
      // así «GS» no devuelve cursos de especialización con «(Acceso GS)» en el
      // título ni centros o localidades que contengan la sigla por casualidad.
      if (doc.item.tipo !== "ciclo") continue;
      if (
        aliasCiclos.length > 0 &&
        !aliasCiclos.some((alias) => coincideAliasCiclo(doc.tituloCorto, alias))
      ) {
        continue;
      }
      if (grados.length > 0) {
        const gradoDoc = doc.item.grado;
        if (!gradoDoc || !grados.includes(gradoDoc)) continue;
      }
    }

    if (!terminos.every((t) => doc.haystack.includes(t))) continue;

    let score = 0;
    if (usaAlias) {
      if (aliasCiclos.length > 0) {
        const exacto = aliasCiclos.some((alias) => doc.tituloCorto === alias.clave);
        score += exacto ? 130 : 100;
      } else {
        score += 10;
      }
      for (const termino of terminos) {
        if (doc.titulo.startsWith(termino) || doc.tituloCorto.startsWith(termino)) score += 12;
        else if (doc.titulo.includes(termino) || doc.tituloCorto.includes(termino)) score += 7;
        if (doc.keywords.includes(termino)) score += 2;
      }
    } else {
      if (doc.titulo === q) score += 100;
      else if (doc.titulo.startsWith(q)) score += 55;
      else if (doc.titulo.includes(q)) score += 32;
      for (const termino of terminos) {
        if (doc.titulo.startsWith(termino)) score += 12;
        else if (doc.titulo.includes(termino)) score += 7;
        if (doc.keywords.includes(termino)) score += 2;
      }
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
  return {
    resultados: recortados,
    items: recortados.map((r) => r.item),
    total,
    ...(analizada.interpretacion.length > 0
      ? { interpretacion: analizada.interpretacion }
      : {}),
  };
}
