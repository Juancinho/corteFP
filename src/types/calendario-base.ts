/**
 * Constantes base del calendario de admisión, sin dependencias de Zod.
 * Se separan de `types/calendario.ts` para que los componentes cliente
 * puedan importarlas sin arrastrar los esquemas de validación al navegador.
 */

export const TIPOS_FASE_CALENDARIO = [
  "solicitud",
  "listado_provisional",
  "reclamacion",
  "listado_definitivo",
  "adjudicacion",
  "matricula",
  "sorteo",
  "vacantes",
  "otro",
] as const;
export type TipoFaseCalendario = (typeof TIPOS_FASE_CALENDARIO)[number];

export const TIPO_FASE_LABEL: Record<TipoFaseCalendario, string> = {
  solicitud: "Solicitudes",
  listado_provisional: "Listas provisionales",
  reclamacion: "Reclamaciones",
  listado_definitivo: "Listas definitivas",
  adjudicacion: "Adjudicaciones",
  matricula: "Matrícula",
  sorteo: "Sorteo",
  vacantes: "Vacantes",
  otro: "Otros trámites",
};

export const PROCESOS_ADMISION = [
  "ordinario",
  "extraordinario",
  "lista_espera",
  "resultas",
  "reservas",
  "fuera_de_plazo",
  "segunda_edicion",
  "otro",
] as const;
export type ProcesoAdmision = (typeof PROCESOS_ADMISION)[number];

export const PROCESO_LABEL: Record<ProcesoAdmision, string> = {
  ordinario: "Periodo ordinario",
  extraordinario: "Periodo extraordinario",
  lista_espera: "Lista de espera",
  resultas: "Fase de resultas",
  reservas: "Reservas",
  fuera_de_plazo: "Fuera de plazo",
  segunda_edicion: "Segunda convocatoria",
  otro: "Otro proceso",
};

export const ESTADOS_VERIFICACION_CALENDARIO = [
  "verificado",
  "pendiente_publicacion_oficial",
] as const;
export type EstadoVerificacionCalendario = (typeof ESTADOS_VERIFICACION_CALENDARIO)[number];

export const ESTADO_VERIFICACION_LABEL: Record<EstadoVerificacionCalendario, string> = {
  verificado: "Verificado en fuente oficial",
  pendiente_publicacion_oficial: "Pendiente de publicación oficial",
};

export const PRECISIONES_FECHA_CALENDARIO = [
  "dia_completo",
  "con_hora",
  "aproximada",
  "abierta",
] as const;
export type PrecisionFechaCalendario = (typeof PRECISIONES_FECHA_CALENDARIO)[number];

/**
 * Cambio de curso objetivo: de enero a septiembre la vista se centra en el
 * curso que empieza ese año; desde octubre, en el siguiente. Así durante
 * septiembre siguen visibles las fases extraordinarias del curso que acaba
 * de empezar y a partir de octubre la web ya prepara la próxima convocatoria.
 */
export const ULTIMO_MES_CURSO_EN_CURSO = 9;

export const ZONA_HORARIA_MADRID = "Europe/Madrid";
