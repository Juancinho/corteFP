import type {
  DatasetHistorico,
  EstadoPuntoHistorico,
  Fuente,
  GranularidadHistorica,
  HistoricoItem,
  Modalidad,
  RegistroFP,
  SerieHistorica,
  Turno,
} from "@/types/fp";

/** Quita acentos, pasa a minúsculas y colapsa espacios (sin dependencias). */
function normalizarClave(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface ClaveSerie {
  centroCodigo: string | null;
  cicloCodigo: string;
  modalidad: Modalidad;
  turno: Turno;
  viaAcceso: string | null;
  adjudicacion: string | null;
}

/** Clave estable de una oferta/vía/adjudicación (sin curso). */
export function claveSerie(clave: ClaveSerie): string {
  return [
    clave.centroCodigo ?? "",
    clave.cicloCodigo,
    clave.modalidad,
    clave.turno,
    clave.viaAcceso ?? "",
    clave.adjudicacion ?? "",
  ]
    .map((parte) => normalizarClave(parte))
    .join("|");
}

export function claveSerieDeRegistro(registro: RegistroFP): string {
  return claveSerie({
    centroCodigo: registro.centro.codigoCentro,
    cicloCodigo: registro.ciclo.codigoCiclo,
    modalidad: registro.ciclo.modalidad,
    turno: registro.ciclo.turno,
    viaAcceso: registro.admision.viaAcceso,
    adjudicacion: registro.admision.adjudicacion,
  });
}

export function claveSerieDeSerie(serie: SerieHistorica): string {
  return claveSerie({
    centroCodigo: serie.centroCodigo,
    cicloCodigo: serie.cicloCodigo,
    modalidad: serie.modalidad,
    turno: serie.turno,
    viaAcceso: serie.viaAcceso,
    adjudicacion: serie.adjudicacion,
  });
}

export const GRANULARIDAD_LABEL: Record<GranularidadHistorica, string> = {
  via: "Misma vía de acceso",
  "centro-ciclo-turno": "Centro, ciclo y turno (sin desglose por vía)",
  "centro-ciclo": "Centro y ciclo (sin desglose por turno ni vía)",
  ciclo: "Ciclo en la comunidad (sin desglose por centro)",
};

export const ESTADO_PUNTO_LABEL: Record<EstadoPuntoHistorico, string> = {
  con_corte: "Con nota de corte",
  sin_corte_vacantes: "Vacantes · sin corte",
  sin_solicitudes: "Sin solicitudes",
  sin_datos_publicados: "Sin datos publicados",
  por_prioridad: "Admisión por prioridad",
};

export interface PuntoHistoricoNormalizado {
  curso: string;
  notaCorte: number | null;
  /** Escala del curso de este punto (nunca la del curso actual por defecto). */
  escalaMaxima: number;
  estado: EstadoPuntoHistorico;
  fuente?: Fuente;
  esNumerico: boolean;
}

export interface TramoNumerico {
  escalaMaxima: number;
  /** Cursos consecutivos, numéricos y en la misma escala. */
  puntos: PuntoHistoricoNormalizado[];
}

export interface CambioEscala {
  cursoAnterior: string;
  escalaAnterior: number;
  curso: string;
  escala: number;
}

export interface HuecoSerie {
  cursoAnterior: string;
  curso: string;
  aniosSaltados: number;
}

export interface VariacionHistorica {
  delta: number;
  ultimo: number;
  anterior: number;
  cursoUltimo: string;
  cursoAnterior: string;
  escalaMaxima: number;
}

export interface TendenciaHistorica {
  direccion: "sube" | "baja" | "igual";
  delta: number;
  cursos: number;
  escalaMaxima: number;
}

export interface AnalisisHistorico {
  /** Todos los puntos ordenados por curso, incluidos los no numéricos. */
  puntos: PuntoHistoricoNormalizado[];
  numericos: PuntoHistoricoNormalizado[];
  tramos: TramoNumerico[];
  /**
   * Variación entre los dos últimos cursos numéricos si son consecutivos y
   * comparten escala. Con 2 puntos es una variación, no una tendencia.
   */
  variacion: VariacionHistorica | null;
  /**
   * Solo con 3 o más cursos consecutivos en la misma escala al final de la
   * serie. Nunca se extrapola ni se calcula una regresión.
   */
  tendencia: TendenciaHistorica | null;
  cambiosEscala: CambioEscala[];
  huecos: HuecoSerie[];
  escalaUnica: number | null;
  normalizado: boolean;
  minimoParaLinea: boolean;
  minimoParaTendencia: boolean;
}

function anioInicio(curso: string): number {
  const anio = Number.parseInt(curso.slice(0, 4), 10);
  return Number.isFinite(anio) ? anio : 0;
}

function estadoDePunto(item: HistoricoItem): EstadoPuntoHistorico {
  if (item.estado) return item.estado;
  return item.notaCorte !== null ? "con_corte" : "sin_datos_publicados";
}

export function normalizarPunto(
  item: HistoricoItem,
  escalaFallback = 10,
): PuntoHistoricoNormalizado {
  const estado = estadoDePunto(item);
  const escalaMaxima = item.escalaMaxima ?? escalaFallback;
  return {
    curso: item.curso,
    notaCorte: item.notaCorte,
    escalaMaxima,
    estado,
    ...(item.fuente ? { fuente: item.fuente } : {}),
    esNumerico: item.notaCorte !== null && estado === "con_corte",
  };
}

/**
 * Analiza una serie histórica sin inventar ni interpolar:
 * - ordena por curso;
 * - separa tramos por cambio de escala o hueco de cursos;
 * - exige 2 cursos consecutivos y misma escala para variación/línea;
 * - exige 3 cursos consecutivos y misma escala para hablar de tendencia.
 */
export function analizarHistorico(
  historico: HistoricoItem[] | undefined,
  escalaFallback = 10,
): AnalisisHistorico {
  const puntos = (historico ?? [])
    .map((item) => normalizarPunto(item, escalaFallback))
    .sort(
      (a, b) =>
        anioInicio(a.curso) - anioInicio(b.curso) || a.curso.localeCompare(b.curso),
    );

  const numericos = puntos.filter((punto) => punto.esNumerico);

  const tramos: TramoNumerico[] = [];
  for (const punto of numericos) {
    const ultimoTramo = tramos[tramos.length - 1];
    const ultimoPunto = ultimoTramo?.puntos[ultimoTramo.puntos.length - 1];
    const continua =
      ultimoTramo !== undefined &&
      ultimoPunto !== undefined &&
      ultimoTramo.escalaMaxima === punto.escalaMaxima &&
      anioInicio(punto.curso) - anioInicio(ultimoPunto.curso) === 1;
    if (continua) {
      ultimoTramo!.puntos.push(punto);
    } else {
      tramos.push({ escalaMaxima: punto.escalaMaxima, puntos: [punto] });
    }
  }

  const cambiosEscala: CambioEscala[] = [];
  const huecos: HuecoSerie[] = [];
  for (let i = 1; i < numericos.length; i += 1) {
    const anterior = numericos[i - 1]!;
    const actual = numericos[i]!;
    if (anterior.escalaMaxima !== actual.escalaMaxima) {
      cambiosEscala.push({
        cursoAnterior: anterior.curso,
        escalaAnterior: anterior.escalaMaxima,
        curso: actual.curso,
        escala: actual.escalaMaxima,
      });
    }
    const salto = anioInicio(actual.curso) - anioInicio(anterior.curso);
    if (salto > 1) {
      huecos.push({
        cursoAnterior: anterior.curso,
        curso: actual.curso,
        aniosSaltados: salto - 1,
      });
    }
  }

  const ultimo = numericos[numericos.length - 1];
  const penultimo = numericos[numericos.length - 2];
  let variacion: VariacionHistorica | null = null;
  if (
    ultimo &&
    penultimo &&
    ultimo.escalaMaxima === penultimo.escalaMaxima &&
    anioInicio(ultimo.curso) - anioInicio(penultimo.curso) === 1 &&
    ultimo.notaCorte !== null &&
    penultimo.notaCorte !== null
  ) {
    variacion = {
      delta: Math.round((ultimo.notaCorte - penultimo.notaCorte) * 100) / 100,
      ultimo: ultimo.notaCorte,
      anterior: penultimo.notaCorte,
      cursoUltimo: ultimo.curso,
      cursoAnterior: penultimo.curso,
      escalaMaxima: ultimo.escalaMaxima,
    };
  }

  const ultimoTramo = tramos[tramos.length - 1];
  const esUltimoTramoActual =
    ultimoTramo !== undefined &&
    ultimo !== undefined &&
    ultimoTramo.puntos[ultimoTramo.puntos.length - 1]?.curso === ultimo.curso;
  let tendencia: TendenciaHistorica | null = null;
  if (esUltimoTramoActual && ultimoTramo && ultimoTramo.puntos.length >= 3 && variacion) {
    tendencia = {
      direccion: variacion.delta > 0 ? "sube" : variacion.delta < 0 ? "baja" : "igual",
      delta: variacion.delta,
      cursos: ultimoTramo.puntos.length,
      escalaMaxima: ultimoTramo.escalaMaxima,
    };
  }

  const escalas = new Set(numericos.map((punto) => punto.escalaMaxima));

  return {
    puntos,
    numericos,
    tramos,
    variacion,
    tendencia,
    cambiosEscala,
    huecos,
    escalaUnica: escalas.size === 1 ? [...escalas][0]! : null,
    normalizado: escalas.size > 1,
    minimoParaLinea: tramos.some((tramo) => tramo.puntos.length >= 2),
    minimoParaTendencia: tramos.some((tramo) => tramo.puntos.length >= 3),
  };
}

/** Variación entre los dos últimos cursos consecutivos de la misma escala. */
export function getTendencia(
  historico: HistoricoItem[] | undefined,
  escalaFallback = 10,
): VariacionHistorica | null {
  return analizarHistorico(historico, escalaFallback).variacion;
}

const RANGO_GRANULARIDAD: Record<GranularidadHistorica, number> = {
  ciclo: 0,
  "centro-ciclo": 1,
  "centro-ciclo-turno": 2,
  via: 3,
};

function coincideSerie(serie: SerieHistorica, registro: RegistroFP): boolean {
  if (serie.cicloCodigo !== registro.ciclo.codigoCiclo) return false;
  if (serie.modalidad !== registro.ciclo.modalidad) return false;
  if (serie.turno !== registro.ciclo.turno) return false;
  if (
    serie.centroCodigo !== null &&
    normalizarClave(serie.centroCodigo) !== normalizarClave(registro.centro.codigoCentro)
  ) {
    return false;
  }
  if (
    serie.viaAcceso !== null &&
    normalizarClave(serie.viaAcceso) !== normalizarClave(registro.admision.viaAcceso)
  ) {
    return false;
  }
  if (
    serie.adjudicacion !== null &&
    normalizarClave(serie.adjudicacion) !==
      normalizarClave(registro.admision.adjudicacion)
  ) {
    return false;
  }
  return true;
}

export interface HistoricoResuelto {
  id: string;
  puntos: HistoricoItem[];
  granularidad: GranularidadHistorica;
  isSampleData: boolean;
  /** Nombre/URL de la fuente general del histórico si la serie no trae fuente por punto. */
  fuenteGeneral?: Fuente;
}

/**
 * Añade el curso actual del registro a una serie de la misma vía si aún no
 * está: los archivos históricos guardan solo cursos anteriores y el dato
 * vigente (2025-2026) sigue siendo el del registro actual, sin duplicarlo ni
 * mezclarlo con fuentes oficiales de años ya cerrados.
 */
function fusionarPuntoActual(
  puntos: HistoricoItem[],
  registro: RegistroFP,
): HistoricoItem[] {
  const { admision } = registro;
  if (puntos.some((punto) => punto.curso === admision.curso)) return puntos;
  return [
    ...puntos,
    {
      curso: admision.curso,
      notaCorte: admision.notaCorte,
      escalaMaxima: admision.escalaMaxima,
      estado: admision.estado,
      fuente: admision.fuente,
    },
  ];
}

/**
 * Devuelve la serie histórica aplicable a un registro actual. Prioriza la de
 * mayor granularidad (misma vía > centro+ciclo+turno > centro+ciclo > ciclo).
 * Si no hay sidecar, acepta el `admision.historico` heredado del propio registro.
 * Solo en series de la misma vía se añade el curso actual del registro; en
 * series agregadas de menor granularidad no se mezcla un dato individual.
 */
export function resolverHistorico(
  registro: RegistroFP,
  dataset: DatasetHistorico | null | undefined,
): HistoricoResuelto | null {
  if (dataset && dataset.comunidadId === registro.comunidadId) {
    const candidatas = dataset.series
      .filter((serie) => coincideSerie(serie, registro))
      .sort((a, b) => {
        const rango = RANGO_GRANULARIDAD[b.granularidad] - RANGO_GRANULARIDAD[a.granularidad];
        if (rango !== 0) return rango;
        return b.puntos.length - a.puntos.length;
      });
    const serie = candidatas[0];
    if (serie) {
      const mismaVia =
        serie.granularidad === "via" &&
        serie.viaAcceso !== null &&
        serie.adjudicacion !== null;
      return {
        id: serie.id,
        puntos: mismaVia ? fusionarPuntoActual(serie.puntos, registro) : serie.puntos,
        granularidad: serie.granularidad,
        isSampleData: dataset.isSampleData,
        ...(dataset.fuenteGeneral ? { fuenteGeneral: dataset.fuenteGeneral } : {}),
      };
    }
  }

  const legado = registro.admision.historico;
  if (legado && legado.length > 0) {
    return {
      id: `legado-${registro.id}`,
      puntos: fusionarPuntoActual(legado, registro),
      granularidad: "via",
      isSampleData: registro.isSampleData,
    };
  }
  return null;
}

export interface PuntoConEscala {
  curso: string;
  valor: number; // valor original o normalizado para dibujar
  original: number;
  escalaMaxima: number;
  normalizado: boolean;
}

/** Valor para el eje Y: original si todas las escalas coinciden; base 10 si cambian. */
export function valorParaGrafico(
  punto: PuntoHistoricoNormalizado,
  normalizado: boolean,
): number | null {
  if (!punto.esNumerico || punto.notaCorte === null) return null;
  return normalizado
    ? Math.round(((punto.notaCorte * 10) / punto.escalaMaxima) * 100) / 100
    : punto.notaCorte;
}

export function textoVariacion(variacion: VariacionHistorica | null): string | null {
  if (!variacion) return null;
  const { delta, cursoAnterior, cursoUltimo } = variacion;
  const movimiento =
    delta > 0 ? `subió ${formatearDelta(delta)}` : delta < 0 ? `bajó ${formatearDelta(Math.abs(delta))}` : "se mantuvo sin cambios";
  return delta === 0
    ? `Del curso ${cursoAnterior} al ${cursoUltimo} el corte se mantuvo sin cambios.`
    : `Del curso ${cursoAnterior} al ${cursoUltimo} el corte ${movimiento} puntos.`;
}

function formatearDelta(valor: number): string {
  return new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor);
}
