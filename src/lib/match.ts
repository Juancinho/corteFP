import { claveCicloComparacion } from "@/lib/catalogo";
import { formatNota } from "@/lib/format";
import {
  calcularRangoPuntuacion,
  clasificarVia,
  esViaPendiente,
  getConfigBaremo,
  getUmbralCerca,
  motivoViaPendiente,
  redondear2,
} from "@/lib/match-baremos";
import type {
  ConteoEstados,
  EstadoMatch,
  EvaluacionCorte,
  FiltrosMatch,
  GrupoCicloMatch,
  OpcionCentroMatch,
  RegistroMatch,
  ResultadoMatch,
} from "@/types/match";
import type { FamiliaProfesional, Grado } from "@/types/fp";

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });
const EPS = 1e-9;

/** Orden de presentación: mejores situaciones primero. */
export const ORDEN_ESTADO: Record<EstadoMatch, number> = {
  verde: 0,
  vacantes: 1,
  naranja: 2,
  rojo: 3,
  sin_comparar: 4,
};

export const ESTADO_MATCH_LABEL: Record<EstadoMatch, string> = {
  verde: "Con margen",
  vacantes: "Hubo vacantes",
  naranja: "Cerca",
  rojo: "Por debajo",
  sin_comparar: "Sin comparar",
};

export const ESTADO_MATCH_DESCRIPCION: Record<EstadoMatch, string> = {
  verde: "Superas el último corte publicado con el margen de referencia.",
  vacantes: "En el último curso publicado hubo plazas vacantes en esta vía: no hubo nota de corte.",
  naranja: "Estás dentro del margen de ±0,5 puntos equivalente sobre la nota media, o tu baremo depende de méritos.",
  rojo: "El último corte publicado queda por encima de tu nota incluso con el margen de referencia.",
  sin_comparar: "No hay una comparación numérica fiable para esta vía.",
};

const EVALUACION_NEUTRA_BASE: Omit<EvaluacionCorte, "etiqueta" | "detalle" | "motivo"> = {
  estado: "sin_comparar",
  modo: "sin_calculo",
  umbral: null,
  diferencia: null,
  diferenciaMin: null,
  diferenciaMax: null,
  puntuacionMin: null,
  puntuacionMax: null,
  margenRelativo: 0,
};

function evaluacionViaPendiente(viaAcceso: string): EvaluacionCorte {
  return {
    ...EVALUACION_NEUTRA_BASE,
    motivo: "via_pendiente",
    etiqueta: "Cupo sin verificar",
    detalle: motivoViaPendiente(viaAcceso),
  };
}

function evaluarExacto(puntuacion: number, corte: number, umbral: number): EvaluacionCorte {
  const d = redondear2(puntuacion - corte);
  if (d >= umbral - EPS) {
    return {
      estado: "verde",
      modo: "exacto",
      umbral,
      diferencia: d,
      diferenciaMin: d,
      diferenciaMax: d,
      puntuacionMin: puntuacion,
      puntuacionMax: puntuacion,
      etiqueta: ESTADO_MATCH_LABEL.verde,
      detalle: `Superas el último corte en ${formatNota(d)} puntos.`,
      margenRelativo: umbral > 0 ? d / umbral : 0,
    };
  }
  if (d >= -umbral - EPS) {
    return {
      estado: "naranja",
      modo: "exacto",
      umbral,
      diferencia: d,
      diferenciaMin: d,
      diferenciaMax: d,
      puntuacionMin: puntuacion,
      puntuacionMax: puntuacion,
      etiqueta: ESTADO_MATCH_LABEL.naranja,
      detalle:
        d >= 0
          ? `Estás ${formatNota(d)} por encima del corte, dentro del margen de ±${formatNota(umbral)} puntos.`
          : `Te faltan ${formatNota(Math.abs(d))} para el corte, dentro del margen de ±${formatNota(umbral)} puntos.`,
      margenRelativo: umbral > 0 ? d / umbral : 0,
    };
  }
  return {
    estado: "rojo",
    modo: "exacto",
    umbral,
    diferencia: d,
    diferenciaMin: d,
    diferenciaMax: d,
    puntuacionMin: puntuacion,
    puntuacionMax: puntuacion,
    etiqueta: ESTADO_MATCH_LABEL.rojo,
    detalle: `El último corte queda ${formatNota(Math.abs(d))} puntos por encima de tu puntuación.`,
    margenRelativo: umbral > 0 ? d / umbral : 0,
  };
}

export interface EntradaEvaluacion {
  comunidadId: RegistroMatch["comunidadId"];
  grado: Grado;
  viaAcceso: string;
  estado: RegistroMatch["estado"];
  notaCorte: number | null;
  escalaMaxima: number;
  notaMedia: number;
  baremoExacto?: number | null;
}

/**
 * Evalúa un registro frente a la nota del estudiante sin mezclar escalas:
 * - Vías codificadas sin equivalencia verificada: nunca se comparan.
 * - Estados sin corte: vacantes (azul) o sin comparar (prioridad / sin datos).
 * - Escala 10: comparación directa en la escala del registro.
 * - Escala > 10 con baremo exacto: comparación exacta en esa escala.
 * - Escala > 10 sin baremo exacto: rango honesto [sin méritos, máximo] en la
 *   escala del registro; verde si el mínimo supera con margen, rojo si ni el
 *   máximo llega, naranja en el resto (cerca o depende de méritos).
 */
export function evaluarCorte(entrada: EntradaEvaluacion): EvaluacionCorte {
  const { comunidadId, grado, viaAcceso, estado, notaCorte, escalaMaxima, notaMedia, baremoExacto } =
    entrada;

  if (esViaPendiente(viaAcceso)) {
    return evaluacionViaPendiente(viaAcceso);
  }

  if (estado === "sin_corte_vacantes") {
    return {
      ...EVALUACION_NEUTRA_BASE,
      estado: "vacantes",
      etiqueta: ESTADO_MATCH_LABEL.vacantes,
      detalle: "El último curso publicado no tuvo nota de corte en esta vía: hubo plazas vacantes.",
    };
  }

  if (estado === "por_prioridad") {
    return {
      ...EVALUACION_NEUTRA_BASE,
      motivo: "por_prioridad",
      etiqueta: "Por prioridad",
      detalle: "La plaza se asigna por criterios de prioridad, sin una nota numérica de corte.",
    };
  }

  if (estado === "sin_datos_publicados" || notaCorte === null) {
    return {
      ...EVALUACION_NEUTRA_BASE,
      motivo: "sin_datos_publicados",
      etiqueta: "Sin datos",
      detalle: "La administración no publicó la nota de corte de esta vía.",
    };
  }

  const config = getConfigBaremo(comunidadId, grado, escalaMaxima);
  const umbral = getUmbralCerca(escalaMaxima, config);

  const exactoValido =
    baremoExacto !== undefined &&
    baremoExacto !== null &&
    Number.isFinite(baremoExacto) &&
    baremoExacto >= 0 &&
    baremoExacto <= escalaMaxima;

  if (exactoValido) {
    return evaluarExacto(redondear2(baremoExacto), notaCorte, umbral);
  }

  if (config.tipo === "directo") {
    return evaluarExacto(redondear2(Math.min(escalaMaxima, Math.max(0, notaMedia))), notaCorte, umbral);
  }

  const [lo, hi] = calcularRangoPuntuacion(notaMedia, escalaMaxima, config);
  const dMin = redondear2(lo - notaCorte);
  const dMax = redondear2(hi - notaCorte);

  if (dMin >= umbral - EPS) {
    return {
      estado: "verde",
      modo: "rango",
      umbral,
      diferencia: null,
      diferenciaMin: dMin,
      diferenciaMax: dMax,
      puntuacionMin: lo,
      puntuacionMax: hi,
      etiqueta: ESTADO_MATCH_LABEL.verde,
      detalle: `Incluso en el mínimo del baremo (${formatNota(lo)} sobre ${escalaMaxima}) superas el corte en ${formatNota(dMin)} puntos.`,
      margenRelativo: umbral > 0 ? dMin / umbral : 0,
    };
  }

  if (dMax < -umbral - EPS) {
    return {
      estado: "rojo",
      modo: "rango",
      umbral,
      diferencia: null,
      diferenciaMin: dMin,
      diferenciaMax: dMax,
      puntuacionMin: lo,
      puntuacionMax: hi,
      etiqueta: ESTADO_MATCH_LABEL.rojo,
      detalle: `Ni con el máximo del baremo (${formatNota(hi)} sobre ${escalaMaxima}) llegarías al corte: faltan ${formatNota(Math.abs(dMax))} puntos.`,
      margenRelativo: umbral > 0 ? dMax / umbral : 0,
    };
  }

  const detalle =
    dMin < -umbral - EPS
      ? `Depende de tus méritos o preferencia: con tu nota media el mínimo es ${formatNota(lo)} y el corte es ${formatNota(notaCorte)}; con el máximo del baremo llegas a ${formatNota(hi)} sobre ${escalaMaxima}.`
      : `Cerca del corte: tu rango en este baremo es ${formatNota(lo)}–${formatNota(hi)} sobre ${escalaMaxima} y el corte es ${formatNota(notaCorte)}.`;

  return {
    estado: "naranja",
    modo: "rango",
    umbral,
    diferencia: null,
    diferenciaMin: dMin,
    diferenciaMax: dMax,
    puntuacionMin: lo,
    puntuacionMax: hi,
    etiqueta: ESTADO_MATCH_LABEL.naranja,
    detalle,
    margenRelativo: umbral > 0 ? dMax / umbral : 0,
  };
}

function compararOpciones(a: OpcionCentroMatch, b: OpcionCentroMatch): number {
  return (
    ORDEN_ESTADO[a.evaluacion.estado] - ORDEN_ESTADO[b.evaluacion.estado] ||
    b.evaluacion.margenRelativo - a.evaluacion.margenRelativo ||
    collator.compare(a.registro.centroNombre, b.registro.centroNombre) ||
    collator.compare(a.registro.localidad, b.registro.localidad) ||
    collator.compare(a.registro.modalidad, b.registro.modalidad) ||
    collator.compare(a.registro.turno, b.registro.turno) ||
    collator.compare(a.registro.viaAcceso, b.registro.viaAcceso) ||
    collator.compare(a.registro.centroCodigo, b.registro.centroCodigo)
  );
}

export function compararGrupos(a: GrupoCicloMatch, b: GrupoCicloMatch): number {
  return (
    ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado] ||
    b.evaluacion.margenRelativo - a.evaluacion.margenRelativo ||
    collator.compare(a.comunidadId, b.comunidadId) ||
    collator.compare(a.cicloNombre, b.cicloNombre) ||
    a.key.localeCompare(b.key)
  );
}

interface AcumuladorGrupo {
  key: string;
  comunidadId: RegistroMatch["comunidadId"];
  grado: Grado;
  familiaProfesional: FamiliaProfesional;
  cicloNombre: string;
  cicloCodigo: string;
  opciones: OpcionCentroMatch[];
  centros: Set<string>;
}

function cerrarGrupo(acumulador: AcumuladorGrupo): GrupoCicloMatch {
  const opciones = [...acumulador.opciones].sort(compararOpciones);
  const primera = opciones[0]!;
  const cortes: number[] = [];
  const escalas = new Set<number>();
  for (const opcion of opciones) {
    const { estado, notaCorte, escalaMaxima } = opcion.registro;
    if (estado === "con_corte" && notaCorte !== null) {
      cortes.push(notaCorte);
      escalas.add(escalaMaxima);
    }
  }
  const escalaUnica = escalas.size === 1 ? [...escalas][0]! : null;
  return {
    key: acumulador.key,
    comunidadId: acumulador.comunidadId,
    grado: acumulador.grado,
    familiaProfesional: acumulador.familiaProfesional,
    cicloNombre: acumulador.cicloNombre,
    cicloCodigo: acumulador.cicloCodigo,
    estado: primera.evaluacion.estado,
    evaluacion: primera.evaluacion,
    corteMin: escalaUnica !== null && cortes.length > 0 ? Math.min(...cortes) : null,
    corteMax: escalaUnica !== null && cortes.length > 0 ? Math.max(...cortes) : null,
    escalaMaxima: escalaUnica,
    totalCentros: acumulador.centros.size,
    opciones,
  };
}

function resultadoVacio(): ResultadoMatch {
  return {
    comparables: [],
    pendientes: [],
    conteo: { verde: 0, naranja: 0, rojo: 0, vacantes: 0, sin_comparar: 0 },
    filasComparadas: 0,
    filasPendientes: 0,
  };
}

/**
 * Filtra, evalúa, agrupa por ciclo×comunidad y ordena.
 * - Solo se colorean las filas cuya etiqueta de vía corresponde al origen
 *   declarado (etiquetas literales verificadas).
 * - Los cupos codificados se devuelven aparte en `pendientes`, sin comparar.
 * - `baremos` permite aportar la puntuación exacta por comunidad (calculadora
 *   de baremo o introducción manual); si falta, se usa el rango honesto.
 */
export function calcularMatch(
  registros: RegistroMatch[],
  filtros: Pick<FiltrosMatch, "nota" | "origen" | "grado" | "comunidades"> & {
    baremos?: Partial<Record<RegistroMatch["comunidadId"], number>>;
  },
  familia: FamiliaProfesional | null,
): ResultadoMatch {
  if (filtros.nota === null || !Number.isFinite(filtros.nota)) return resultadoVacio();
  const nota = Math.min(10, Math.max(0, filtros.nota));
  const comunidades = new Set(filtros.comunidades);
  if (comunidades.size === 0) return resultadoVacio();

  const comparables = new Map<string, AcumuladorGrupo>();
  const pendientes = new Map<string, AcumuladorGrupo>();
  let filasComparadas = 0;
  let filasPendientes = 0;

  for (const registro of registros) {
    if (registro.grado !== filtros.grado) continue;
    if (familia && registro.familiaProfesional !== familia) continue;
    if (!comunidades.has(registro.comunidadId)) continue;

    const clasificacion = clasificarVia(registro.viaAcceso);
    const esPendiente = clasificacion === "pendiente";
    if (!esPendiente && !clasificacion.includes(filtros.origen)) continue;

    const evaluacion = esPendiente
      ? evaluacionViaPendiente(registro.viaAcceso)
      : evaluarCorte({
          comunidadId: registro.comunidadId,
          grado: registro.grado,
          viaAcceso: registro.viaAcceso,
          estado: registro.estado,
          notaCorte: registro.notaCorte,
          escalaMaxima: registro.escalaMaxima,
          notaMedia: nota,
          baremoExacto: filtros.baremos?.[registro.comunidadId] ?? null,
        });

    const mapa = esPendiente ? pendientes : comparables;
    const key = `${registro.comunidadId}|${registro.grado}|${claveCicloComparacion(registro.cicloNombre)}`;
    let acumulador = mapa.get(key);
    if (!acumulador) {
      acumulador = {
        key,
        comunidadId: registro.comunidadId,
        grado: registro.grado,
        familiaProfesional: registro.familiaProfesional,
        cicloNombre: registro.cicloNombre,
        cicloCodigo: registro.cicloCodigo,
        opciones: [],
        centros: new Set(),
      };
      mapa.set(key, acumulador);
    }
    acumulador.opciones.push({ registro, evaluacion });
    acumulador.centros.add(registro.centroCodigo);
    if (esPendiente) filasPendientes += 1;
    else filasComparadas += 1;
  }

  const listaComparables = [...comparables.values()].map(cerrarGrupo).sort(compararGrupos);
  const listaPendientes = [...pendientes.values()].map(cerrarGrupo).sort(compararGrupos);

  const conteo: ConteoEstados = { verde: 0, naranja: 0, rojo: 0, vacantes: 0, sin_comparar: 0 };
  for (const grupo of listaComparables) {
    conteo[grupo.estado] += 1;
  }

  return {
    comparables: listaComparables,
    pendientes: listaPendientes,
    conteo,
    filasComparadas,
    filasPendientes,
  };
}
