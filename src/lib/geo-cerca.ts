import {
  RADIO_POR_DEFECTO,
  RADIOS_KM,
  type PrecisionUbicacion,
  type RadioKm,
  type TipoLocalidad,
} from "@/types/cerca";

/** Radio medio terrestre (IUGG) en kilómetros. */
const RADIO_TIERRA_KM = 6371.0088;

export function esRadioKm(valor: unknown): valor is RadioKm {
  return typeof valor === "number" && (RADIOS_KM as readonly number[]).includes(valor);
}

export function parseRadioKm(valor: string | null | undefined): RadioKm {
  if (!valor) return RADIO_POR_DEFECTO;
  const numero = Number(valor);
  return esRadioKm(numero) ? numero : RADIO_POR_DEFECTO;
}

/** Coordenadas dentro del ámbito aproximado de España (incluidas islas y ciudades autónomas). */
export function esCoordenadaEspana(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= 27 &&
    lat <= 44.5 &&
    lon >= -19 &&
    lon <= 4.5
  );
}

/** Redondea a `decimales` posiciones (por defecto 3 ≈ 100 m) para no manejar precisión excesiva. */
export function redondearCoordenada(valor: number, decimales = 3): number {
  const factor = 10 ** decimales;
  return Math.round(valor * factor) / factor;
}

/**
 * Distancia ortodrómica (haversine) en kilómetros entre dos puntos WGS84.
 * Es distancia en línea recta: no tiene en cuenta carreteras, relieve, mar ni fronteras.
 */
export function distanciaKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return RADIO_TIERRA_KM * c;
}

/** Redondea una distancia a 1 decimal para mostrarla y ordenar de forma estable. */
export function redondearDistancia(km: number): number {
  return Math.round(km * 10) / 10;
}

/** Texto de distancia en español: «a 850 m», «a 3,2 km», «a 27,4 km», «a 112 km». */
export function formatearDistancia(km: number): string {
  if (!Number.isFinite(km) || km < 0) return "distancia no disponible";
  if (km < 1) return `a ${Math.round(km * 1000)} m`;
  if (km < 10) return `a ${km.toFixed(1).replace(".", ",")} km`;
  if (km < 100) return `a ${km.toFixed(1).replace(".", ",")} km`;
  return `a ${Math.round(km)} km`;
}

/** Punto destino a partir de un origen, rumbo (grados) y distancia (km) sobre esfera. */
function destino(lat: number, lon: number, rumboDeg: number, km: number): [number, number] {
  const rad = Math.PI / 180;
  const d = km / RADIO_TIERRA_KM;
  const lat1 = lat * rad;
  const lon1 = lon * rad;
  const brng = rumboDeg * rad;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng),
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2),
    );
  return [lon2 / rad, lat2 / rad]; // [lon, lat] como GeoJSON
}

/** Anillo de 72 puntos (lon, lat) que aproxima el círculo de radio `km` en la esfera. */
export function circuloGeoJson(lat: number, lon: number, km: number): [number, number][] {
  const puntos: [number, number][] = [];
  for (let i = 0; i <= 72; i += 1) {
    puntos.push(destino(lat, lon, (i * 360) / 72, km));
  }
  return puntos;
}

export function parseTipoLocalidad(valor: string | null | undefined): TipoLocalidad | null {
  return valor === "municipio" || valor === "cp" || valor === "entidad" ? valor : null;
}

export function parsePrecision(valor: unknown): PrecisionUbicacion | null {
  return valor === "centro" || valor === "municipio" || valor === "entidad" ? valor : null;
}

/** Convierte nombres INE con coma invertida («Coruña, A») a formato natural («A Coruña»). */
export function nombreNaturalIne(nombre: string): string {
  const m = /^(.+?),\s*(.+)$/.exec(nombre.trim());
  if (!m) return nombre.trim();
  const articulo = m[2]!.trim();
  const resto = m[1]!.trim();
  // Contracciones catalanas: «Hospitalet de Llobregat, L'» → «L'Hospitalet de Llobregat».
  if (articulo.endsWith("'")) return `${articulo}${resto}`;
  return `${articulo} ${resto}`;
}
