import { getCcaaMeta } from "@/data/ccaa-metadata";
import { getRegistrosComunidad } from "@/data/repository";
import {
  COMPARE_SHARE_PARAM,
  MAX_SHARE_TOKEN_LENGTH,
  decodificarComparativa,
  serializarClaves,
} from "@/lib/comparativa-compartida";
import {
  resolverComparativaCompartida,
  type RespuestaComparativaCompartida,
} from "@/lib/comparativa-resolver";

export const dynamic = "force-dynamic";

// Los datos cambian solo al desplegar una build nueva: el CDN puede cachear la
// respuesta por enlace sin ejecutar la resolución en cada visita.
const CABECERAS_COMPARATIVA = {
  "cache-control": "public, max-age=30, s-maxage=3600, stale-while-revalidate=86400",
  "cdn-cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
  "vercel-cdn-cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
};

const CABECERAS_ERROR = {
  "cache-control": "no-store",
};

/**
 * Resuelve un enlace de comparativa compartida contra los datos actuales.
 * GET /api/comparativa?c=1.<token>
 *
 * Solo devuelve las filas necesarias (hasta 4), no el payload completo de las
 * comunidades: el cliente recibe unos pocos KB en lugar de cientos.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get(COMPARE_SHARE_PARAM) ?? "";

  if (raw.length > MAX_SHARE_TOKEN_LENGTH) {
    return Response.json(
      { error: "demasiado_largo" },
      { status: 400, headers: CABECERAS_ERROR },
    );
  }

  const decodificado = decodificarComparativa(raw);
  if (!decodificado.ok) {
    return Response.json(
      { error: decodificado.motivo },
      { status: 400, headers: CABECERAS_ERROR },
    );
  }

  const resultados = resolverComparativaCompartida(decodificado.claves, {
    cargarRegistros: (id) => getRegistrosComunidad(id),
    nombreComunidad: (id) => getCcaaMeta(id)?.nombre ?? id,
  });

  const respuesta: RespuestaComparativaCompartida = {
    v: 1,
    resultados,
    descartadas: decodificado.descartadas,
    canonical: serializarClaves(decodificado.claves),
  };

  return Response.json(respuesta, { headers: CABECERAS_COMPARATIVA });
}
