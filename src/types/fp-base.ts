/**
 * Constantes y enumerados base de CorteFP, sin dependencias de Zod.
 * Se separan de `types/fp.ts` para que los componentes y utilidades de cliente
 * puedan importarlas sin arrastrar los esquemas de validación al navegador.
 */

export const COMUNIDAD_IDS = [
  "andalucia",
  "aragon",
  "asturias",
  "baleares",
  "canarias",
  "cantabria",
  "castilla-y-leon",
  "castilla-la-mancha",
  "cataluna",
  "comunidad-valenciana",
  "extremadura",
  "galicia",
  "madrid",
  "murcia",
  "navarra",
  "pais-vasco",
  "la-rioja",
  "ceuta",
  "melilla",
] as const;

export const GRADOS = ["basico", "medio", "superior", "especializacion"] as const;

export const FAMILIAS_PROFESIONALES = [
  "Actividades Físicas y Deportivas",
  "Administración y Gestión",
  "Agraria",
  "Artes Gráficas",
  "Artes y Artesanías",
  "Comercio y Marketing",
  "Edificación y Obra Civil",
  "Electricidad y Electrónica",
  "Energía y Agua",
  "Fabricación Mecánica",
  "Hostelería y Turismo",
  "Imagen Personal",
  "Imagen y Sonido",
  "Industrias Alimentarias",
  "Industrias Extractivas",
  "Informática y Comunicaciones",
  "Instalación y Mantenimiento",
  "Inteligencia Artificial y Data",
  "Madera, Mueble y Corcho",
  "Marítimo-Pesquera",
  "Química",
  "Sanidad",
  "Seguridad y Medio Ambiente",
  "Servicios Socioculturales y a la Comunidad",
  "Textil, Confección y Piel",
  "Transporte y Mantenimiento de Vehículos",
  "Vidrio y Cerámica",
] as const;

export const FAMILIA_EMERGENTE = "Inteligencia Artificial y Data" as const;

export const MODALIDADES = ["presencial", "semipresencial", "distancia", "dual"] as const;

export const TURNOS = ["manana", "tarde", "nocturno"] as const;

export const TITULARIDADES = ["publico", "concertado"] as const;

export const ESTADOS_ADMISION = [
  "con_corte",
  "sin_corte_vacantes",
  "por_prioridad",
  "sin_datos_publicados",
] as const;

/**
 * Estados de un punto histórico. Además de los estados de admisión actuales,
 * distingue «sin_solicitudes» (la fuente publica «—» o «Sense sol·licituds»)
 * para no confundirlo con un hueco de datos.
 */
export const ESTADOS_PUNTO_HISTORICO = [
  "con_corte",
  "sin_corte_vacantes",
  "sin_solicitudes",
  "sin_datos_publicados",
  "por_prioridad",
] as const;

/**
 * Ámbito de una serie histórica. Solo «via» permite comparar directamente con
 * la vía de la fila actual; el resto son agregados publicados por la fuente y
 * la interfaz debe indicarlo expresamente.
 */
export const GRANULARIDADES_HISTORICAS = [
  "via",
  "centro-ciclo-turno",
  "centro-ciclo",
  "ciclo",
] as const;

export const CURSO_REGEX = /^\d{4}-\d{4}$/;
export const FECHA_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;
