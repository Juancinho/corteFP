import { getAllRegistrosCargados } from "@/data/repository";
import { comprimirMatch } from "@/lib/payload-match";
import type { PayloadMatch } from "@/types/match";

let cachePayloadMatch: PayloadMatch | null = null;

/**
 * Índice compacto de todas las comunidades con datos para «¿Dónde me da la
 * nota?». Se calcula una vez por proceso (la página es estática/SSG).
 */
export function getPayloadMatch(): PayloadMatch {
  if (!cachePayloadMatch) {
    cachePayloadMatch = comprimirMatch(getAllRegistrosCargados());
  }
  return cachePayloadMatch;
}
