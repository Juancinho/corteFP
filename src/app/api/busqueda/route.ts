import fs from "node:fs";
import path from "node:path";

import { getSearchIndex, getSugerenciasBusqueda } from "@/data/repository";
import { normalizarTexto } from "@/lib/fp-utils";
import { buscarEnIndiceConTotal, type ResultadoBusquedaConTotal } from "@/lib/search";
import type { SearchIndexItem } from "@/types/fp";

export const dynamic = "force-dynamic";

// El catálogo cambia solo al desplegar una nueva build (los JSON se generan en
// prebuild), así que el CDN puede cachear agresivamente las respuestas. Se
// declaran también las cabeceras específicas de Vercel y de CDNs estándar.
const CABECERAS_BUSQUEDA = {
  "cache-control": "public, max-age=30, s-maxage=3600, stale-while-revalidate=86400",
  "cdn-cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
  "vercel-cdn-cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
};

const CABECERAS_SUGERENCIAS = {
  "cache-control": "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800",
  "cdn-cache-control": "public, s-maxage=86400, stale-while-revalidate=604800",
  "vercel-cdn-cache-control": "public, s-maxage=86400, stale-while-revalidate=604800",
};

const DATA_DIR = path.join(process.cwd(), "data");
const MAX_CONSULTAS_MEMORIZADAS = 200;

type ResultadoCache = Pick<ResultadoBusquedaConTotal, "items" | "total" | "interpretacion">;

let cacheIndice: SearchIndexItem[] | null = null;
let cacheSugerencias: { items: SearchIndexItem[]; total: number } | null = null;
const cacheConsultas = new Map<string, ResultadoCache>();

function mtimeMasRecienteDatos(): number {
  let max = 0;
  try {
    for (const nombre of fs.readdirSync(path.join(DATA_DIR, "ccaa"))) {
      if (!nombre.endsWith(".json")) continue;
      max = Math.max(max, fs.statSync(path.join(DATA_DIR, "ccaa", nombre)).mtimeMs);
    }
    max = Math.max(max, fs.statSync(path.join(DATA_DIR, "catalogo-ciclos.json")).mtimeMs);
  } catch {
    // Si no se puede comprobar, se usa el caché disponible.
  }
  return max;
}

function leerCachePrecalculado<T>(archivo: string): T | null {
  const ruta = path.join(DATA_DIR, archivo);
  try {
    // En desarrollo el caché de build puede quedar obsoleto tras editar datos.
    if (fs.statSync(ruta).mtimeMs < mtimeMasRecienteDatos()) return null;
    return JSON.parse(fs.readFileSync(ruta, "utf8")) as T;
  } catch {
    return null;
  }
}

function obtenerIndice(): SearchIndexItem[] {
  if (!cacheIndice) {
    cacheIndice = leerCachePrecalculado<SearchIndexItem[]>("busqueda-indice.json") ?? getSearchIndex();
  }
  return cacheIndice;
}

function obtenerSugerencias(): { items: SearchIndexItem[]; total: number } {
  if (!cacheSugerencias) {
    const precalculadas = leerCachePrecalculado<{ items?: SearchIndexItem[]; total?: number }>(
      "busqueda-sugerencias.json",
    );
    cacheSugerencias =
      precalculadas && Array.isArray(precalculadas.items) && typeof precalculadas.total === "number"
        ? { items: precalculadas.items, total: precalculadas.total }
        : getSugerenciasBusqueda();
  }
  return cacheSugerencias;
}

/**
 * Búsqueda global bajo demanda.
 * - Sin `q`: devuelve un puñado de sugerencias curadas (~pocos KB), no el índice
 *   completo de 5.800+ destinos.
 * - Con `q`: filtra en servidor (índice y textos normalizados memorizados) y
 *   devuelve solo los mejores resultados y el total de coincidencias.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);

  if (!q) {
    const { items, total } = obtenerSugerencias();
    return Response.json(
      { items, total, modo: "sugerencias" },
      { headers: CABECERAS_SUGERENCIAS },
    );
  }

  // La clave normalizada comparte caché entre mayúsculas, acentos y signos
  // («DAM», «dam», «D.A.M.»); la búsqueda real se hace con la consulta original.
  const clave = normalizarTexto(q) || q.toLocaleLowerCase("es-ES");
  let resultado = cacheConsultas.get(clave);
  if (!resultado) {
    const { items, total, interpretacion } = buscarEnIndiceConTotal(obtenerIndice(), q, 40);
    resultado = {
      items,
      total,
      ...(interpretacion && interpretacion.length > 0 ? { interpretacion } : {}),
    };
    if (cacheConsultas.size >= MAX_CONSULTAS_MEMORIZADAS) {
      const primera = cacheConsultas.keys().next().value;
      if (primera !== undefined) cacheConsultas.delete(primera);
    }
    cacheConsultas.set(clave, resultado);
  }
  const { items, total, interpretacion } = resultado;
  return Response.json(
    {
      items,
      total,
      modo: "busqueda",
      ...(interpretacion && interpretacion.length > 0 ? { interpretacion } : {}),
    },
    { headers: CABECERAS_BUSQUEDA },
  );
}
