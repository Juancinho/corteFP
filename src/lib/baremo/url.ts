import type {
  ComponenteBaremo,
  GradoBaremo,
  ReglaBaremo,
  ReglaGrado,
  ValoresBaremo,
  ViaBaremo,
} from "@/types/baremo-base";
import { GRADOS_BAREMO_ORDEN, getReglaGrado, getVia, gradoPorDefecto } from "./motor";

export interface EstadoBaremoUrl {
  grado: GradoBaremo | null;
  viaId: string | null;
  valores: ValoresBaremo;
}

const PARAM_GRADO = "grado";
const PARAM_VIA = "via";
const PARAM_NOTA = "nota";
const PARAM_ANIO = "anio";

function esGradoValido(regla: ReglaBaremo, valor: string | null): GradoBaremo | null {
  if (!valor) return null;
  return GRADOS_BAREMO_ORDEN.includes(valor as GradoBaremo) && regla.grados[valor as GradoBaremo]
    ? (valor as GradoBaremo)
    : null;
}

/** Parámetro de URL asociado a cada componente editable. */
export function parametroDeComponente(componente: ComponenteBaremo): string | null {
  switch (componente.tipo) {
    case "nota":
      return PARAM_NOTA;
    case "antiguedad":
      return PARAM_ANIO;
    case "opcion":
    case "multiplicador":
      return componente.id;
    case "puntos_fijos":
      return null;
  }
}

export function leerEstadoBaremo(search: string, regla: ReglaBaremo): EstadoBaremoUrl {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const grado = esGradoValido(regla, params.get(PARAM_GRADO)) ?? gradoPorDefecto(regla);
  const reglaGrado = getReglaGrado(regla, grado);
  if (!reglaGrado) return { grado: null, viaId: null, valores: {} };

  const viaParam = params.get(PARAM_VIA);
  const via = getVia(reglaGrado, viaParam) ?? reglaGrado.vias[0] ?? null;
  const valores: ValoresBaremo = {};
  if (!via) return { grado, viaId: null, valores };

  for (const componente of via.componentes) {
    const parametro = parametroDeComponente(componente);
    if (!parametro) continue;
    const valor = params.get(parametro);
    if (valor !== null && valor.length <= 120) valores[componente.id] = valor;
  }
  // La vía guarda su id en el parámetro `via`; el componente nunca puede llamarse así
  // (el esquema lo permitiría, pero las reglas usan ids descriptivos).
  return { grado, viaId: via.id, valores };
}

export function construirQueryBaremo(
  grado: GradoBaremo,
  reglaGrado: ReglaGrado,
  via: ViaBaremo,
  valores: ValoresBaremo,
): string {
  const params = new URLSearchParams();
  params.set(PARAM_GRADO, grado);
  params.set(PARAM_VIA, via.id);
  for (const componente of via.componentes) {
    const parametro = parametroDeComponente(componente);
    if (!parametro) continue;
    const valor = valores[componente.id]?.trim();
    if (valor) params.set(parametro, valor);
  }
  return params.toString();
}

/**
 * URL de la ficha de comunidad con «Mi nota» activada. Solo debe usarse si
 * la escala del resultado coincide con la de los cortes de esa comunidad.
 */
export function construirUrlComunidadConNota(args: {
  comunidadId: string;
  grado: GradoBaremo;
  total: number;
}): string {
  const params = new URLSearchParams();
  params.set("grado", args.grado);
  params.set(PARAM_NOTA, String(args.total));
  params.set("origen", "calculadora");
  return `/comunidades/${args.comunidadId}?${params.toString()}`;
}

/**
 * Contrato de enlace con «¿Dónde me da la nota?». La ruta la implementa la
 * mejora hermana; la calculadora solo construye la URL y la muestra si existe.
 */
export function construirUrlDondeMeDaLaNota(args: {
  comunidadId: string;
  grado: GradoBaremo;
  total: number;
  escala: number;
  reglaId: string;
  curso: string;
}): string {
  const params = new URLSearchParams();
  params.set("comunidad", args.comunidadId);
  params.set("grado", args.grado);
  params.set("nota", String(args.total));
  params.set("escala", String(args.escala));
  params.set("regla", args.reglaId);
  params.set("curso", args.curso);
  params.set("origen", "calculadora");
  return `/donde-me-da-la-nota?${params.toString()}`;
}
