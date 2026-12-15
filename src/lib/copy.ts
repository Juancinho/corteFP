/**
 * Términos y avisos de «lenguaje preciso».
 *
 * Módulo sin dependencias (ni Zod ni React) para poder importarlo desde
 * cliente, servidor y tests sin coste de bundle. Centraliza el vocabulario
 * orientativo que sustituye a expresiones que prometían plaza («Entras»,
 * «admitido», «nota de corte» sin matiz).
 */

export const TERMINOS = {
  ultimoCorte: "último corte publicado",
  ultimoCorteCap: "Último corte publicado",
  ultimoCortePlural: "últimos cortes publicados",
  ultimoCortePluralCap: "Últimos cortes publicados",
  ultimoCorteCorto: "último corte",
  cursoReferencia: "curso de referencia",
  cursoReferenciaCap: "Curso de referencia",
  escala: "escala",
  orientativo: "orientativo",
  plazasVacantes: "plazas vacantes",
  porPrioridad: "por prioridad",
  sinDatosPublicados: "sin datos publicados",
  sinDatosPublicadosCap: "Sin datos publicados",
  sinCorteNumerico: "sin corte numérico publicado",
  sinCorteNumericoCap: "Sin corte numérico publicado",
} as const;

/** Aviso general para pies, notas y bloques de metodología. */
export const AVISO_ORIENTATIVO =
  "Los últimos cortes publicados son orientativos: cambian cada curso y no garantizan plaza.";

/** Aviso breve para acompañar comparaciones con «Mi nota». */
export const AVISO_ORIENTATIVO_CORTO =
  "Comparación orientativa con el último corte publicado; no garantiza plaza.";

/** Aviso para los resúmenes de baremo autonómico. */
export const AVISO_BAREMO =
  "Resumen orientativo del baremo; puede cambiar cada curso. Consulta la convocatoria oficial.";

/** Aviso cuando la nota del usuario se convierte entre escalas distintas. */
export const AVISO_ESCALA_CONVERTIDA =
  "Conversión proporcional orientativa: los baremos de las escalas no son equivalentes.";

/** Etiquetas de la comparación con «Mi nota» (siempre frente al último corte publicado). */
export const ETIQUETAS_COMPARACION = {
  verde: "Superas el último corte",
  ambar: "Cerca del último corte",
  rojo: "Por debajo del último corte",
} as const;
