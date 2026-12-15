import { COMUNIDAD_IDS } from "@/types/fp-base";

export type SeccionNav = "mapa" | "comunidades" | "ciclos" | "comparar";

export interface EnlaceNav {
  id: SeccionNav;
  label: string;
  href: string;
  /** Si el enlace abre un panel desplegable en escritorio. */
  desplegable?: boolean;
}

/**
 * Navegación principal de escritorio. «Mapa» sustituye a «Inicio»: el logo ya
 * vuelve al inicio y la home es, ante todo, el mapa de comunidades.
 */
export const NAV_PRINCIPAL: readonly EnlaceNav[] = [
  { id: "mapa", label: "Mapa", href: "/" },
  { id: "comunidades", label: "Comunidades", href: "/comunidades", desplegable: true },
  { id: "ciclos", label: "Ciclos", href: "/ciclos", desplegable: true },
  { id: "comparar", label: "Comparar", href: "/comparar" },
];

/** Ruta de la lista personal guardada. La implementa la mejora de «Mi lista». */
export const RUTA_MI_LISTA = "/mi-lista";

/**
 * La página /mi-lista todavía no existe en este worktree: pertenece a otra
 * mejora. Mientras sea `false`, el botón azul «Mi lista» se muestra en su
 * sitio como control deshabilitado («Próximamente») y nunca lleva a un 404.
 * Al integrar la ruta /mi-lista basta con cambiar esta constante a `true`.
 */
export const MI_LISTA_DISPONIBLE = false;

function normalizarRuta(pathname: string): string {
  const sinBarraFinal = pathname.replace(/\/+$/, "");
  return sinBarraFinal === "" ? "/" : sinBarraFinal;
}

/** Devuelve la sección principal activa para una ruta (o null si no es ninguna). */
export function getSeccionActiva(pathname: string | null | undefined): SeccionNav | null {
  if (!pathname) return null;
  const ruta = normalizarRuta(pathname);
  if (ruta === "/") return "mapa";
  if (ruta === "/comunidades" || ruta.startsWith("/comunidades/")) return "comunidades";
  if (ruta === "/ciclos" || ruta.startsWith("/ciclos/")) return "ciclos";
  if (ruta === "/comparar" || ruta.startsWith("/comparar/")) return "comparar";
  return null;
}

/** Id de la comunidad abierta si la ruta es /comunidades/<slug> válido. */
export function getComunidadActiva(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const coincidencia = /^\/comunidades\/([^/]+)\/?$/.exec(pathname);
  if (!coincidencia?.[1]) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(coincidencia[1]);
  } catch {
    return null;
  }
  return (COMUNIDAD_IDS as readonly string[]).includes(slug) ? slug : null;
}

export function hrefComunidad(id: string): string {
  return `/comunidades/${encodeURIComponent(id)}`;
}

/** Enlace al catálogo oficial filtrado por familia profesional. */
export function hrefFamilia(nombre: string): string {
  return `/ciclos?familia=${encodeURIComponent(nombre)}`;
}

/** Separa territorios con listado público de notas de los que no lo tienen. */
export function agruparPorNotas<T extends { notasPublicas: boolean }>(
  territorios: readonly T[],
): { conNotas: T[]; sinNotas: T[] } {
  return {
    conNotas: territorios.filter((territorio) => territorio.notasPublicas),
    sinNotas: territorios.filter((territorio) => !territorio.notasPublicas),
  };
}

/** Nombre accesible del enlace «Comparar» con su contador. */
export function etiquetaContadorComparador(cantidad: number, maximo: number): string {
  if (!Number.isFinite(cantidad) || cantidad <= 0) return "Comparar";
  const n = Math.min(Math.trunc(cantidad), maximo);
  return `Comparar, ${n} de ${maximo} ${n === 1 ? "elemento seleccionado" : "elementos seleccionados"}`;
}
