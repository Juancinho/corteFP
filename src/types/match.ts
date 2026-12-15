import type {
  ComunidadId,
  EstadoAdmision,
  FamiliaProfesional,
  Grado,
  Modalidad,
  Titularidad,
  Turno,
} from "@/types/fp";

/** Procedencia académica declarada por el estudiante. */
export const ORIGENES_ACADEMICOS = [
  "eso",
  "bachillerato",
  "basico",
  "gm",
  "gs",
  "prueba",
  "otros",
] as const;
export type OrigenAcademico = (typeof ORIGENES_ACADEMICOS)[number];

export type EstadoMatch = "verde" | "naranja" | "rojo" | "vacantes" | "sin_comparar";

export type MotivoSinComparar = "via_pendiente" | "por_prioridad" | "sin_datos_publicados";

export interface EvaluacionCorte {
  estado: EstadoMatch;
  motivo?: MotivoSinComparar;
  modo: "exacto" | "rango" | "sin_calculo";
  /** Margen de «cerca» en puntos de la escala del registro. */
  umbral: number | null;
  /** Solo en modo exacto: puntuación − corte. */
  diferencia: number | null;
  diferenciaMin: number | null;
  diferenciaMax: number | null;
  puntuacionMin: number | null;
  puntuacionMax: number | null;
  etiqueta: string;
  detalle: string;
  /** Margen adimensional (margen / umbral) para ordenar entre escalas. */
  margenRelativo: number;
}

/**
 * Fila columnar del índice de coincidencias:
 * [grupoIdx, centroIdx, viaIdx, modalidadIdx, turnoIdx, notaCorte, escalaMaxima,
 *  estadoIdx, cursoIdx, adjudicacionIdx]
 */
export type FilaMatch = [
  number,
  number,
  number,
  number,
  number,
  number | null,
  number,
  number,
  number,
  number,
];

export interface PayloadMatch {
  v: 1;
  comunidades: ComunidadId[];
  /** [comunidadIdx, grado, familia, nombreCiclo, codigoCiclo] */
  grupos: [number, Grado, FamiliaProfesional, string, string][];
  /** [codigoCentro, nombre, localidad, provincia, titularidadIdx] */
  centros: [string, string, string, string, number][];
  vias: string[];
  cursos: string[];
  adjudicaciones: string[];
  filas: FilaMatch[];
}

/** Registro descomprimido y mínimo para calcular coincidencias en cliente. */
export interface RegistroMatch {
  comunidadId: ComunidadId;
  grado: Grado;
  familiaProfesional: FamiliaProfesional;
  cicloNombre: string;
  cicloCodigo: string;
  centroCodigo: string;
  centroNombre: string;
  localidad: string;
  provincia: string;
  titularidad: Titularidad;
  viaAcceso: string;
  modalidad: Modalidad;
  turno: Turno;
  notaCorte: number | null;
  escalaMaxima: number;
  estado: EstadoAdmision;
  curso: string;
  adjudicacion: string;
}

export interface OpcionCentroMatch {
  registro: RegistroMatch;
  evaluacion: EvaluacionCorte;
}

export interface GrupoCicloMatch {
  key: string;
  comunidadId: ComunidadId;
  grado: Grado;
  familiaProfesional: FamiliaProfesional;
  cicloNombre: string;
  cicloCodigo: string;
  estado: EstadoMatch;
  evaluacion: EvaluacionCorte;
  corteMin: number | null;
  corteMax: number | null;
  escalaMaxima: number | null;
  totalCentros: number;
  opciones: OpcionCentroMatch[];
}

export interface ConteoEstados {
  verde: number;
  naranja: number;
  rojo: number;
  vacantes: number;
  sin_comparar: number;
}

export interface ResultadoMatch {
  comparables: GrupoCicloMatch[];
  pendientes: GrupoCicloMatch[];
  conteo: ConteoEstados;
  filasComparadas: number;
  filasPendientes: number;
}

export interface FiltrosMatch {
  nota: number | null;
  origen: OrigenAcademico;
  grado: Grado;
  familiaSlug: string | null;
  comunidades: ComunidadId[];
  baremos: Partial<Record<ComunidadId, number>>;
  estadoFiltro: EstadoMatch | null;
}

export interface ComunidadMatchUI {
  id: ComunidadId;
  nombre: string;
  notasPublicas: boolean;
  motivoSinNotas?: string;
  portalAdmision: { nombre: string; url: string };
}
