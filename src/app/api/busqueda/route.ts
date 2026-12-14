import { getSearchIndex } from "@/data/repository";

export const dynamic = "force-dynamic";

/**
 * Índice de búsqueda global bajo demanda. Se mantiene fuera del HTML inicial
 * para que la home y las fichas carguen ligeras en móvil.
 */
export async function GET() {
  const items = getSearchIndex();
  return Response.json(
    { items },
    {
      headers: {
        "cache-control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600",
      },
    },
  );
}
