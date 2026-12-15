import { getSearchIndex, getSugerenciasBusqueda } from "@/data/repository";
import { buscarEnIndiceConTotal } from "@/lib/search";

export const dynamic = "force-dynamic";

const CABECERAS_BUSQUEDA = {
  "cache-control": "public, max-age=30, s-maxage=120, stale-while-revalidate=600",
};

const CABECERAS_SUGERENCIAS = {
  "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
};

/**
 * Búsqueda global bajo demanda.
 * - Sin `q`: devuelve un puñado de sugerencias curadas (~pocos KB), no el índice
 *   completo de 5.700+ destinos.
 * - Con `q`: filtra en servidor (índice y textos normalizados memorizados) y
 *   devuelve solo los mejores resultados y el total de coincidencias.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().slice(0, 80);

  if (!q) {
    const { items, total } = getSugerenciasBusqueda();
    return Response.json(
      { items, total, modo: "sugerencias" },
      { headers: CABECERAS_SUGERENCIAS },
    );
  }

  const { items, total } = buscarEnIndiceConTotal(getSearchIndex(), q, 40);
  return Response.json(
    { items, total, modo: "busqueda" },
    { headers: CABECERAS_BUSQUEDA },
  );
}
