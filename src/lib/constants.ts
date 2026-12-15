import type {
  EstadoAdmision,
  Grado,
  Modalidad,
  Titularidad,
  Turno,
} from "@/types/fp";

export const GRADO_LABEL: Record<Grado, string> = {
  basico: "Grado Básico",
  medio: "Grado Medio",
  superior: "Grado Superior",
  especializacion: "Curso de Especialización",
};

export const GRADO_CORTO: Record<Grado, string> = {
  basico: "Básico",
  medio: "Medio",
  superior: "Superior",
  especializacion: "Especialización",
};

export const GRADO_ORDEN: readonly Grado[] = [
  "basico",
  "medio",
  "superior",
  "especializacion",
];

export const MODALIDAD_LABEL: Record<Modalidad, string> = {
  presencial: "Presencial",
  semipresencial: "Semipresencial",
  distancia: "A distancia",
  dual: "Dual",
};

export const TURNO_LABEL: Record<Turno, string> = {
  manana: "Mañana",
  tarde: "Tarde",
  nocturno: "Nocturno",
};

export const TITULARIDAD_LABEL: Record<Titularidad, string> = {
  publico: "Público",
  concertado: "Concertado",
};

export const ESTADO_LABEL: Record<EstadoAdmision, string> = {
  con_corte: "Con nota de corte",
  sin_corte_vacantes: "Vacantes · sin corte",
  por_prioridad: "Admisión por prioridad",
  sin_datos_publicados: "Sin datos publicados",
};

/** Valor habitual en los archivos oficiales; se omite en filas y tarjetas. */
export const ADJUDICACION_HABITUAL = "Adjudicación publicada";

export function esAdjudicacionExcepcion(adjudicacion: string): boolean {
  return adjudicacion.trim().toLowerCase() !== ADJUDICACION_HABITUAL.toLowerCase();
}

export const ESTADO_DESCRIPCION: Record<EstadoAdmision, string> = {
  con_corte: "Última nota con la que se adjudicó plaza en esta vía.",
  sin_corte_vacantes: "Hubo vacantes: todas las solicitudes de esta vía obtuvieron plaza.",
  por_prioridad: "La plaza se asigna por criterios de prioridad, sin nota numérica de corte.",
  sin_datos_publicados: "El centro o la administración no publicó la nota de esta vía.",
};

export const SORT_LABEL = {
  nota: "Nota de corte",
  centro: "Centro",
  ciclo: "Ciclo",
  provincia: "Provincia",
} as const;

export type SortKey = keyof typeof SORT_LABEL;
export type SortDir = "asc" | "desc";
