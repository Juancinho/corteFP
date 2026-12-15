import { COMUNIDAD_IDS, GRADOS } from "@/types/fp-base";
import { ORIGENES_ACADEMICOS } from "@/types/match";
import type { ComunidadId, Grado } from "@/types/fp";
import type { EstadoMatch, OrigenAcademico } from "@/types/match";

export interface ParametrosMatchUI {
  notaTexto: string;
  origen: OrigenAcademico;
  grado: Grado;
  familiaSlug: string | null;
  comunidades: ComunidadId[];
  baremos: Partial<Record<ComunidadId, number>>;
  estadoFiltro: EstadoMatch | null;
}

export const ORIGEN_DEFECTO: OrigenAcademico = "bachillerato";
export const GRADO_DEFECTO: Grado = "superior";
export const ESTADOS_FILTRO: readonly EstadoMatch[] = ["verde", "naranja", "rojo", "vacantes"];

/** Acepta coma o punto decimal; devuelve null si está vacío o fuera de 0–10. */
export function parsearNotaTexto(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!limpio) return null;
  if (!/^\d+(?:\.\d+)?$/.test(limpio)) return null;
  const n = Number(limpio);
  if (!Number.isFinite(n) || n < 0 || n > 10) return null;
  return Math.round(n * 100) / 100;
}

export function crearParametrosBase(comunidadesConDatos: readonly ComunidadId[]): ParametrosMatchUI {
  return {
    notaTexto: "",
    origen: ORIGEN_DEFECTO,
    grado: GRADO_DEFECTO,
    familiaSlug: null,
    comunidades: [...comunidadesConDatos],
    baremos: {},
    estadoFiltro: null,
  };
}

function esComunidadId(valor: string): valor is ComunidadId {
  return (COMUNIDAD_IDS as readonly string[]).includes(valor);
}

function esOrigen(valor: string): valor is OrigenAcademico {
  return (ORIGENES_ACADEMICOS as readonly string[]).includes(valor);
}

function esGrado(valor: string): valor is Grado {
  return (GRADOS as readonly string[]).includes(valor);
}

function esEstadoFiltro(valor: string): valor is EstadoMatch {
  return (ESTADOS_FILTRO as readonly string[]).includes(valor);
}

/**
 * Lee la query string de `/donde-me-da-la-nota`. Todo valor desconocido o
 * inválido se ignora (se mantiene el valor base), nunca rompe la página.
 */
export function parsearParamsMatch(
  search: string,
  opciones: { comunidadesConDatos: readonly ComunidadId[]; familiaSlugs: readonly string[] },
): Partial<ParametrosMatchUI> {
  const params = new URLSearchParams(search);
  const resultado: Partial<ParametrosMatchUI> = {};

  const nota = params.get("nota");
  if (nota !== null) {
    const n = parsearNotaTexto(nota);
    if (n !== null) resultado.notaTexto = String(n).replace(".", ",");
  }

  const origen = params.get("origen");
  if (origen && esOrigen(origen)) resultado.origen = origen;

  const grado = params.get("grado");
  if (grado && esGrado(grado)) resultado.grado = grado;

  const familia = params.get("familia");
  if (familia && opciones.familiaSlugs.includes(familia)) {
    resultado.familiaSlug = familia;
  }

  if (params.has("ccaa")) {
    const crudo = params.get("ccaa") ?? "";
    if (crudo.trim() === "ninguna") {
      resultado.comunidades = [];
    } else {
      const ids = [
        ...new Set(
          crudo
            .split(",")
            .map((s) => s.trim())
            .filter((s) => esComunidadId(s)),
        ),
      ];
      if (ids.length > 0) resultado.comunidades = ids;
    }
  }

  const baremosCrudo = params.get("baremos");
  if (baremosCrudo) {
    const baremos: Partial<Record<ComunidadId, number>> = {};
    for (const par of baremosCrudo.split(",")) {
      const [ccaa, valor] = par.split(":");
      if (!ccaa || !esComunidadId(ccaa)) continue;
      if (valor === undefined) continue;
      const n = Number(valor.replace(",", "."));
      if (Number.isFinite(n) && n >= 0) baremos[ccaa] = Math.round(n * 100) / 100;
    }
    if (Object.keys(baremos).length > 0) resultado.baremos = baremos;
  }

  const estado = params.get("estado");
  if (estado && esEstadoFiltro(estado)) resultado.estadoFiltro = estado;

  return resultado;
}

/** Serializa el estado a query string (sin `?`) omitiendo valores por defecto. */
export function serializarParamsMatch(
  estado: ParametrosMatchUI,
  opciones: { comunidadesConDatos: readonly ComunidadId[] },
): string {
  const params = new URLSearchParams();
  const nota = parsearNotaTexto(estado.notaTexto);
  if (nota !== null) params.set("nota", String(nota));
  if (estado.origen !== ORIGEN_DEFECTO) params.set("origen", estado.origen);
  if (estado.grado !== GRADO_DEFECTO) params.set("grado", estado.grado);
  if (estado.familiaSlug) params.set("familia", estado.familiaSlug);

  const porDefecto =
    estado.comunidades.length === opciones.comunidadesConDatos.length &&
    opciones.comunidadesConDatos.every((id) => estado.comunidades.includes(id));
  if (!porDefecto) {
    params.set("ccaa", estado.comunidades.length > 0 ? estado.comunidades.join(",") : "ninguna");
  }

  const baremos = Object.entries(estado.baremos)
    .filter(([, valor]) => typeof valor === "number" && Number.isFinite(valor) && valor >= 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ccaa, valor]) => `${ccaa}:${valor}`);
  if (baremos.length > 0) params.set("baremos", baremos.join(","));

  if (estado.estadoFiltro) params.set("estado", estado.estadoFiltro);
  return params.toString();
}
