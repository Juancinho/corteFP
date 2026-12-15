import { getCcaaMeta } from "@/data/ccaa-metadata";
import { getRegistrosPorClavesPreferencia } from "@/data/repository";
import {
  CLAVE_PREFERENCIA_REGEX,
  LISTA_VERSION,
  MAX_CLAVES_URL,
} from "@/lib/lista-preferencias";
import type { ResultadoResolucion } from "@/types/lista";

export const dynamic = "force-dynamic";

// Los datos cambian solo al desplegar una build nueva; el CDN puede cachear.
const CABECERAS_LISTA = {
  "cache-control": "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400",
  "cdn-cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
  "vercel-cdn-cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
};

/**
 * Resuelve las claves compactas de una lista compartida (`?c=p-…,p-…`) contra
 * los datos vigentes. Las claves que ya no existen se devuelven como
 * `no_disponible` para que el cliente no rompa el resto de la importación.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = (searchParams.get("c") ?? "").slice(0, 4096);

  const vistas = new Set<string>();
  const claves: string[] = [];
  for (const token of raw.split(",")) {
    const clave = token.trim();
    if (!CLAVE_PREFERENCIA_REGEX.test(clave) || vistas.has(clave)) continue;
    vistas.add(clave);
    claves.push(clave);
    if (claves.length >= MAX_CLAVES_URL) break;
  }

  if (claves.length === 0) {
    return Response.json(
      { error: "claves_invalidas" },
      { status: 400, headers: CABECERAS_LISTA },
    );
  }

  const resueltos = getRegistrosPorClavesPreferencia(claves);
  const items: ResultadoResolucion[] = resueltos.map(({ clave, registro }) => {
    if (!registro) return { clave, estado: "no_disponible" };
    const meta = getCcaaMeta(registro.comunidadId);
    return {
      clave,
      estado: "ok",
      comunidadNombre: meta?.nombre ?? registro.comunidadId,
      registro,
    };
  });

  return Response.json({ v: LISTA_VERSION, items }, { headers: CABECERAS_LISTA });
}
