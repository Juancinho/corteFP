import fs from "node:fs";
import path from "node:path";

import { esComunidadId } from "@/data/ccaa-metadata";
import { crearEntradaLocalidad, type EntradaLocalidad } from "@/lib/cerca";
import { nombreNaturalIne } from "@/lib/geo-cerca";
import type { ComunidadId } from "@/types/fp";

const GEO_DIR = path.join(process.cwd(), "data", "geo");

type MunicipioFila = [
  codigoIne: string,
  nombre: string,
  provincia: string,
  ccaa: string,
  lat: number | null,
  lon: number | null,
  fuente: string | null,
  alias: string[],
];

type EntidadFila = [
  geonameId: string,
  nombre: string,
  provincia: string,
  ccaa: string,
  lat: number,
  lon: number,
];

let cacheEntradas: EntradaLocalidad[] | null = null;
let cacheIndiceBusqueda: Map<string, EntradaLocalidad> | null = null;

function leerJson<T>(ruta: string): T {
  return JSON.parse(fs.readFileSync(ruta, "utf8")) as T;
}

/**
 * Tabla offline de localidades para geocodificar el origen de «Centros cerca de mí»:
 * municipios INE con coordenadas, entidades de población referenciadas por los
 * centros y códigos postales (coordenada = media de sus municipios).
 * Todo se calcula una vez por proceso.
 */
export function getEntradasLocalidad(): EntradaLocalidad[] {
  if (cacheEntradas) return cacheEntradas;

  const entradas: EntradaLocalidad[] = [];
  const municipios = new Map<
    string,
    { nombre: string; provincia: string; ccaa: string; lat: number; lon: number }
  >();

  const municipiosPath = path.join(GEO_DIR, "municipios.json");
  if (fs.existsSync(municipiosPath)) {
    const json = leerJson<{ municipios: MunicipioFila[] }>(municipiosPath);
    for (const [codigoIne, nombreIne, provincia, ccaa, lat, lon, , alias] of json.municipios) {
      const nombre = nombreNaturalIne(nombreIne);
      if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const comunidadId = esComunidadId(ccaa) ? (ccaa as ComunidadId) : null;
      municipios.set(codigoIne, { nombre, provincia, ccaa, lat, lon });
      entradas.push(
        crearEntradaLocalidad({
          id: `m-${codigoIne}`,
          tipo: "municipio",
          nombre,
          provincia,
          comunidadId,
          lat,
          lon,
          alias: alias ?? [],
          prioridad: 2,
        }),
      );
    }
  }

  const entidadesPath = path.join(GEO_DIR, "entidades.json");
  if (fs.existsSync(entidadesPath)) {
    const json = leerJson<{ entidades: EntidadFila[] }>(entidadesPath);
    for (const [geonameId, nombre, provincia, ccaa, lat, lon] of json.entidades) {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      entradas.push(
        crearEntradaLocalidad({
          id: `e-${geonameId}`,
          tipo: "entidad",
          nombre,
          provincia,
          comunidadId: esComunidadId(ccaa) ? (ccaa as ComunidadId) : null,
          lat,
          lon,
          prioridad: 0,
        }),
      );
    }
  }

  const cpsPath = path.join(GEO_DIR, "cps.json");
  if (fs.existsSync(cpsPath)) {
    const json = leerJson<{ cps: Record<string, string[]> }>(cpsPath);
    for (const [cp, codigos] of Object.entries(json.cps)) {
      const conCoords = codigos.map((codigo) => municipios.get(codigo)).filter(Boolean) as {
        nombre: string;
        provincia: string;
        ccaa: string;
        lat: number;
        lon: number;
      }[];
      if (conCoords.length === 0) continue;
      const lat = conCoords.reduce((t, m) => t + m.lat, 0) / conCoords.length;
      const lon = conCoords.reduce((t, m) => t + m.lon, 0) / conCoords.length;
      const nombres = conCoords.map((m) => m.nombre);
      const resumen =
        nombres.length <= 2
          ? nombres.join(" y ")
          : `${nombres.slice(0, 2).join(", ")} y ${nombres.length - 2} más`;
      const mismaCcaa = new Set(conCoords.map((m) => m.ccaa)).size === 1 ? conCoords[0]!.ccaa : null;
      entradas.push(
        crearEntradaLocalidad({
          id: `cp-${cp}`,
          tipo: "cp",
          nombre: `CP ${cp} · ${resumen}`,
          provincia: conCoords[0]!.provincia,
          comunidadId: mismaCcaa && esComunidadId(mismaCcaa) ? (mismaCcaa as ComunidadId) : null,
          lat: Math.round(lat * 1e5) / 1e5,
          lon: Math.round(lon * 1e5) / 1e5,
          cp,
          detalle: `${resumen} (${conCoords[0]!.provincia})`,
          prioridad: 1,
        }),
      );
    }
  }

  cacheEntradas = entradas;
  return entradas;
}

export function getIndiceEntradasLocalidad(): Map<string, EntradaLocalidad> {
  if (!cacheIndiceBusqueda) {
    cacheIndiceBusqueda = new Map(getEntradasLocalidad().map((e) => [e.id, e]));
  }
  return cacheIndiceBusqueda;
}
