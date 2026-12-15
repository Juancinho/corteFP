import {
  ESTADOS_PUNTO_HISTORICO,
  GRANULARIDADES_HISTORICAS,
  MODALIDADES,
  TURNOS,
} from "@/types/fp-base";
import type {
  ComunidadId,
  DatasetHistorico,
  Fuente,
  GranularidadHistorica,
  HistoricoItem,
  Modalidad,
  Turno,
} from "@/types/fp";

/**
 * Payload compacto y columnar del histórico de una comunidad. Se sirve como
 * JSON estático aparte (`/historico/<slug>`) para no engordar el payload
 * columnar v2 de los registros actuales. Reutiliza las mismas listas de
 * enumerados que `fp-base` (sin Zod en cliente).
 */
export type PuntoCompacto = [
  cursoIdx: number,
  notaCorte: number | null,
  escalaMaxima: number,
  estadoIdx: number,
  fuenteIdx: number,
];

export type SerieCompacta = [
  centroIdx: number,
  cicloIdx: number,
  modalidadIdx: number,
  turnoIdx: number,
  viaIdx: number,
  adjudicacionIdx: number,
  granularidadIdx: number,
  puntos: PuntoCompacto[],
];

export interface PayloadHistorico {
  v: 1;
  comunidadId: ComunidadId;
  isSampleData: boolean;
  fechaRecopilacion?: string;
  fuenteGeneral?: Fuente;
  centros: string[];
  ciclos: string[];
  vias: string[];
  adjudicaciones: string[];
  cursos: string[];
  fuentes: Fuente[];
  series: SerieCompacta[];
}

function indiceDe(mapa: Map<string, number>, lista: string[], valor: string): number {
  let indice = mapa.get(valor);
  if (indice === undefined) {
    indice = lista.length;
    lista.push(valor);
    mapa.set(valor, indice);
  }
  return indice;
}

function claveFuente(fuente: Fuente): string {
  return `${fuente.nombre}|${fuente.url}|${fuente.fechaActualizacion}`;
}

/** Servidor → cliente. Diccionarios + series por índices. */
export function comprimirHistorico(dataset: DatasetHistorico): PayloadHistorico {
  const centros: string[] = [];
  const ciclos: string[] = [];
  const vias: string[] = [];
  const adjudicaciones: string[] = [];
  const cursos: string[] = [];
  const fuentes: Fuente[] = [];
  const centroIdx = new Map<string, number>();
  const cicloIdx = new Map<string, number>();
  const viaIdx = new Map<string, number>();
  const adjudicacionIdx = new Map<string, number>();
  const cursoIdx = new Map<string, number>();
  const fuenteIdx = new Map<string, number>();

  const series: SerieCompacta[] = dataset.series.map((serie) => {
    const puntos: PuntoCompacto[] = [...serie.puntos]
      .sort((a, b) => a.curso.localeCompare(b.curso))
      .map((punto) => {
        let iFuente = -1;
        if (punto.fuente) {
          const clave = claveFuente(punto.fuente);
          const existente = fuenteIdx.get(clave);
          if (existente === undefined) {
            iFuente = fuentes.length;
            fuentes.push(punto.fuente);
            fuenteIdx.set(clave, iFuente);
          } else {
            iFuente = existente;
          }
        }
        return [
          indiceDe(cursoIdx, cursos, punto.curso),
          punto.notaCorte,
          punto.escalaMaxima ?? 10,
          ESTADOS_PUNTO_HISTORICO.indexOf(
            punto.estado ?? (punto.notaCorte !== null ? "con_corte" : "sin_datos_publicados"),
          ),
          iFuente,
        ];
      });

    return [
      serie.centroCodigo === null
        ? -1
        : indiceDe(centroIdx, centros, serie.centroCodigo),
      indiceDe(cicloIdx, ciclos, serie.cicloCodigo),
      MODALIDADES.indexOf(serie.modalidad),
      TURNOS.indexOf(serie.turno),
      serie.viaAcceso === null ? -1 : indiceDe(viaIdx, vias, serie.viaAcceso),
      serie.adjudicacion === null
        ? -1
        : indiceDe(adjudicacionIdx, adjudicaciones, serie.adjudicacion),
      GRANULARIDADES_HISTORICAS.indexOf(serie.granularidad),
      puntos,
    ];
  });

  return {
    v: 1,
    comunidadId: dataset.comunidadId,
    isSampleData: dataset.isSampleData,
    ...(dataset.fechaRecopilacion ? { fechaRecopilacion: dataset.fechaRecopilacion } : {}),
    ...(dataset.fuenteGeneral ? { fuenteGeneral: dataset.fuenteGeneral } : {}),
    centros,
    ciclos,
    vias,
    adjudicaciones,
    cursos,
    fuentes,
    series,
  };
}

/** Cliente: reconstruye el dataset normalizado. */
export function descomprimirHistorico(payload: PayloadHistorico): DatasetHistorico {
  if (payload.v !== 1) {
    throw new Error("Versión de payload histórico no soportada");
  }
  const series = payload.series.map((compacta) => {
    const [
      iCentro,
      iCiclo,
      iModalidad,
      iTurno,
      iVia,
      iAdjudicacion,
      iGranularidad,
      puntosCompactos,
    ] = compacta;

    const centroCodigo = iCentro === -1 ? null : payload.centros[iCentro];
    const cicloCodigo = payload.ciclos[iCiclo];
    const modalidad: Modalidad | undefined = MODALIDADES[iModalidad];
    const turno: Turno | undefined = TURNOS[iTurno];
    const viaAcceso = iVia === -1 ? null : payload.vias[iVia];
    const adjudicacion = iAdjudicacion === -1 ? null : payload.adjudicaciones[iAdjudicacion];
    const granularidad: GranularidadHistorica | undefined =
      GRANULARIDADES_HISTORICAS[iGranularidad];

    if (
      (iCentro !== -1 && centroCodigo === undefined) ||
      cicloCodigo === undefined ||
      modalidad === undefined ||
      turno === undefined ||
      (iVia !== -1 && viaAcceso === undefined) ||
      (iAdjudicacion !== -1 && adjudicacion === undefined) ||
      granularidad === undefined
    ) {
      throw new Error("Payload histórico incoherente");
    }

    const puntos: HistoricoItem[] = puntosCompactos.map((punto) => {
      const [iCurso, notaCorte, escalaMaxima, iEstado, iFuente] = punto;
      const curso = payload.cursos[iCurso];
      const estado = ESTADOS_PUNTO_HISTORICO[iEstado];
      const fuente = iFuente === -1 ? null : payload.fuentes[iFuente];
      if (curso === undefined || estado === undefined || (iFuente !== -1 && !fuente)) {
        throw new Error("Payload histórico incoherente");
      }
      return {
        curso,
        notaCorte,
        escalaMaxima,
        estado,
        ...(fuente ? { fuente } : {}),
      };
    });

    const id = [
      centroCodigo ?? "comunidad",
      cicloCodigo,
      modalidad,
      turno,
      viaAcceso ?? "todas",
      adjudicacion ?? "todas",
      granularidad,
    ].join(":");

    return {
      id,
      centroCodigo,
      cicloCodigo,
      modalidad,
      turno,
      viaAcceso,
      adjudicacion,
      granularidad,
      puntos,
    };
  });

  return {
    schemaVersion: 1,
    comunidadId: payload.comunidadId,
    isSampleData: payload.isSampleData,
    ...(payload.fechaRecopilacion ? { fechaRecopilacion: payload.fechaRecopilacion } : {}),
    ...(payload.fuenteGeneral ? { fuenteGeneral: payload.fuenteGeneral } : {}),
    series,
  };
}
