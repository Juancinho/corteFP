import { NextResponse } from "next/server";

import { getEntradasLocalidad } from "@/data/localidades-repository";
import { getIndiceCerca } from "@/data/cerca-repository";
import {
  consultarCerca,
  localidadesMasCercanas,
  resolverLocalidad,
  type OrigenConsulta,
} from "@/lib/cerca";
import { esCoordenadaEspana, parseRadioKm, redondearCoordenada } from "@/lib/geo-cerca";
import { GRADOS, type Grado } from "@/types/fp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_PUBLICA = "public, s-maxage=3600, stale-while-revalidate=86400";
const CACHE_PRIVADA = "private, no-store";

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
 * Centros con notas de corte dentro de un radio (distancia ortodrómica en línea
 * recta), sin restringir comunidad autónoma. El origen es una localidad/CP de
 * la tabla offline (`loc=m-28079`, `loc=cp-28001`) o coordenadas opcionales de
 * geolocalización (`lat`/`lon`, que se redondean y no se guardan).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const loc = searchParams.get("loc");
  const latRaw = searchParams.get("lat");
  const lonRaw = searchParams.get("lon");
  const radioKm = parseRadioKm(searchParams.get("radio"));
  const gradoRaw = searchParams.get("grado");
  const familia = searchParams.get("familia");
  const q = searchParams.get("q");
  const pagina = searchParams.get("pagina");

  if (gradoRaw && !(GRADOS as readonly string[]).includes(gradoRaw)) {
    return respuestaJson({ error: "Grado no válido" }, CACHE_PRIVADA, 400);
  }
  const grado = (gradoRaw || null) as Grado | null;

  let origen: OrigenConsulta | null = null;
  let esGeolocalizacion = false;

  if (latRaw !== null && lonRaw !== null) {
    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    if (!esCoordenadaEspana(lat, lon)) {
      return respuestaJson({ error: "Coordenadas fuera de España" }, CACHE_PRIVADA, 400);
    }
    // Privacidad: redondeo a 2 decimales (~1 km) y resolución al municipio más
    // cercano; la respuesta usa el centro del municipio, no la posición GPS.
    const [cercano] = localidadesMasCercanas(
      getEntradasLocalidad(),
      redondearCoordenada(lat, 2),
      redondearCoordenada(lon, 2),
      1,
    );
    if (!cercano) {
      return respuestaJson(
        { error: "No hemos encontrado un municipio cercano a tu ubicación" },
        CACHE_PRIVADA,
        404,
      );
    }
    origen = {
      id: cercano.id,
      tipo: "geolocalizacion",
      nombre: cercano.nombre,
      provincia: cercano.provincia,
      comunidadId: cercano.comunidadId,
      lat: cercano.lat,
      lon: cercano.lon,
    };
    esGeolocalizacion = true;
  } else if (loc) {
    const localidad = resolverLocalidad(getEntradasLocalidad(), loc);
    if (!localidad) {
      return respuestaJson(
        { error: "No encontramos esa localidad o código postal. Prueba a buscar por nombre o CP." },
        CACHE_PUBLICA,
        404,
      );
    }
    origen = {
      id: localidad.id,
      tipo: localidad.tipo,
      nombre: localidad.nombre,
      provincia: localidad.provincia,
      comunidadId: localidad.comunidadId,
      lat: localidad.lat,
      lon: localidad.lon,
    };
  } else {
    return respuestaJson(
      { error: "Indica una localidad o código postal (loc) o tu ubicación (lat y lon)" },
      CACHE_PRIVADA,
      400,
    );
  }

  const indice = getIndiceCerca();
  const respuesta = consultarCerca(indice, {
    origen,
    radioKm,
    grado,
    familia: familia?.trim() ? familia.trim() : null,
    q: q ?? null,
    pagina,
    porPagina: 15,
  });

  return respuestaJson(respuesta, esGeolocalizacion ? CACHE_PRIVADA : CACHE_PUBLICA);
}
