import { NextResponse } from "next/server";

import { getEntradasLocalidad } from "@/data/localidades-repository";
import { buscarLocalidades, localidadesMasCercanas, resolverLocalidad } from "@/lib/cerca";
import { esCoordenadaEspana, redondearCoordenada } from "@/lib/geo-cerca";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_PUBLICA = "public, s-maxage=86400, stale-while-revalidate=604800";
const CACHE_PRIVADA = "private, no-store";

/** Caché en memoria de las últimas consultas por texto (máx. 300). */
const cacheConsultas = new Map<string, unknown>();

function respuestaJson(body: unknown, cache: string, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": cache,
      "CDN-Cache-Control": cache,
      "Vercel-CDN-Cache-Control": cache,
    },
  });
}

/**
 * Geocodificador offline de localidades, códigos postales y entidades:
 *  - `?q=...`    búsqueda tolerante a acentos (mín. 2 caracteres).
 *  - `?id=...`   resuelve un id estable (`m-28079`, `cp-28001`, `e-...`).
 *  - `?lat=&lon=` devuelve los municipios más cercanos (geolocalización opcional).
 *
 * No usa Nominatim ni servicios de terceros en tiempo de ejecución.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const q = searchParams.get("q");
  const latRaw = searchParams.get("lat");
  const lonRaw = searchParams.get("lon");

  if (id) {
    const localidad = resolverLocalidad(getEntradasLocalidad(), id);
    if (!localidad) {
      return respuestaJson({ items: [], error: "Localidad no encontrada" }, CACHE_PUBLICA, 404);
    }
    return respuestaJson({ items: [localidad] }, CACHE_PUBLICA);
  }

  if (latRaw !== null && lonRaw !== null) {
    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    if (!esCoordenadaEspana(lat, lon)) {
      return respuestaJson({ items: [], error: "Coordenadas fuera de España" }, CACHE_PRIVADA, 400);
    }
    // Redondeo a 2 decimales (~1 km): suficiente para encontrar el municipio y
    // evita manejar la posición precisa del usuario. No se guarda ni se registra.
    const items = localidadesMasCercanas(
      getEntradasLocalidad(),
      redondearCoordenada(lat, 2),
      redondearCoordenada(lon, 2),
      3,
    );
    return respuestaJson({ items }, CACHE_PRIVADA);
  }

  const consulta = (q ?? "").trim();
  if (consulta.length < 2) {
    return respuestaJson({ items: [] }, CACHE_PUBLICA);
  }
  const clave = consulta.toLowerCase();
  const memorizada = cacheConsultas.get(clave);
  if (memorizada) {
    return respuestaJson(memorizada, CACHE_PUBLICA);
  }
  const items = buscarLocalidades(getEntradasLocalidad(), consulta, 8);
  const body = { items };
  if (cacheConsultas.size >= 300) {
    const primera = cacheConsultas.keys().next().value;
    if (primera !== undefined) cacheConsultas.delete(primera);
  }
  cacheConsultas.set(clave, body);
  return respuestaJson(body, CACHE_PUBLICA);
}
