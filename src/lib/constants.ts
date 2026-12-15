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
  con_corte: "Con último corte publicado",
  sin_corte_vacantes: "Plazas vacantes · sin corte publicado",
  por_prioridad: "Por prioridad",
  sin_datos_publicados: "Sin datos publicados",
};

/** Valor habitual en los archivos oficiales; se omite en filas y tarjetas. */
export const ADJUDICACION_HABITUAL = "Adjudicación publicada";

export function esAdjudicacionExcepcion(adjudicacion: string): boolean {
  return adjudicacion.trim().toLowerCase() !== ADJUDICACION_HABITUAL.toLowerCase();
}

export const ESTADO_DESCRIPCION: Record<EstadoAdmision, string> = {
  con_corte:
    "Último corte publicado: nota mínima con la que se adjudicó plaza en esta vía y curso, según la fuente oficial.",
  sin_corte_vacantes:
    "Plazas vacantes: hubo plazas libres y todas las solicitudes de esta vía obtuvieron plaza en el curso de referencia, según la fuente.",
  por_prioridad:
    "Por prioridad: la admisión se resuelve por criterios de prioridad, sin corte numérico publicado.",
  sin_datos_publicados:
    "Sin datos publicados: la administración no publicó un corte para esta vía en el curso de referencia.",
};

export const SORT_LABEL = {
  nota: "Último corte publicado",
  centro: "Centro",
  ciclo: "Ciclo",
  provincia: "Provincia",
} as const;

export type SortKey = keyof typeof SORT_LABEL;
export type SortDir = "asc" | "desc";
