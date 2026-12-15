import fs from "node:fs";
import path from "node:path";

import { CCAA_METADATA } from "@/data/ccaa-metadata";
import { getAllRegistrosCargados } from "@/data/repository";
import { construirIndiceCerca, type GeoCentro, type IndiceCerca } from "@/lib/cerca";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data");
const CENTROS_GEO_PATH = path.join(DATA_DIR, "centros-geo.json");
const INDICE_PATH = path.join(DATA_DIR, "cerca-indice.json");
const CCAA_DIR = path.join(DATA_DIR, "ccaa");

let cacheIndice: IndiceCerca | null = null;
let cacheGeos: GeoCentro[] | null = null;

export function getComunidadesCerca(): Record<string, string> {
  return Object.fromEntries(CCAA_METADATA.map((meta) => [meta.id, meta.nombre]));
}

export interface ArchivoCentrosGeo {
  v: number;
  generado: string;
  centros: { c: string; id: string; lat: number; lon: number; p: string }[];
}

export function getGeoCentros(): GeoCentro[] {
  if (cacheGeos) return cacheGeos;
  if (!fs.existsSync(CENTROS_GEO_PATH)) {
    cacheGeos = [];
    return cacheGeos;
  }
  const json = JSON.parse(fs.readFileSync(CENTROS_GEO_PATH, "utf8")) as ArchivoCentrosGeo;
  cacheGeos = (json.centros ?? []).map((c) => ({
    c: c.c,
    id: c.id,
    lat: c.lat,
    lon: c.lon,
    p: c.p,
  }));
  return cacheGeos;
}

function mtimeMasReciente(dir: string, extension: string): number {
  if (!fs.existsSync(dir)) return 0;
  let max = 0;
  for (const archivo of fs.readdirSync(dir)) {
    if (!archivo.endsWith(extension)) continue;
    const m = fs.statSync(path.join(dir, archivo)).mtimeMs;
    if (m > max) max = m;
  }
  return max;
}

/** true si el índice precalculado en prebuild sigue siendo más nuevo que sus fuentes. */
export function indiceCercaCacheadoVigente(): boolean {
  if (!fs.existsSync(INDICE_PATH)) return false;
  const indiceMtime = fs.statSync(INDICE_PATH).mtimeMs;
  return (
    indiceMtime >= mtimeMasReciente(CCAA_DIR, ".json") &&
    indiceMtime >= fs.statSync(CENTROS_GEO_PATH).mtimeMs
  );
}

export function construirIndiceCercaActual(): IndiceCerca {
  return construirIndiceCerca(
    getAllRegistrosCargados(),
    getGeoCentros(),
    getComunidadesCerca(),
  );
}

/**
 * Índice de centros y ofertas agrupadas que usa `/api/cerca`. En producción se
 * lee `data/cerca-indice.json` (generado en prebuild); si falta o está obsoleto
 * se recalcula desde los datasets validados.
 */
export function getIndiceCerca(): IndiceCerca {
  if (cacheIndice) return cacheIndice;
  if (indiceCercaCacheadoVigente()) {
    try {
      const json = JSON.parse(fs.readFileSync(INDICE_PATH, "utf8")) as IndiceCerca;
      if (json && json.v === 1 && Array.isArray(json.centros) && Array.isArray(json.sinUbicacion)) {
        cacheIndice = json;
        return cacheIndice;
      }
    } catch (error) {
      console.error(`[cerca] No se pudo leer data/cerca-indice.json: ${(error as Error).message}`);
    }
  }
  cacheIndice = construirIndiceCercaActual();
  return cacheIndice;
}
