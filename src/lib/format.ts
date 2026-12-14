const notaFormatter = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const notaCompactFormatter = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const enteroFormatter = new Intl.NumberFormat("es-ES", {
  maximumFractionDigits: 0,
});

/** 8.4 → "8,42". Devuelve "—" si no hay nota. */
export function formatNota(nota: number | null | undefined): string {
  if (nota === null || nota === undefined || Number.isNaN(nota)) return "—";
  return notaFormatter.format(nota);
}

/** Para etiquetas compactas: 8 → "8", 8.40 → "8,4", 8.42 → "8,42". */
export function formatNotaCompacta(nota: number | null | undefined): string {
  if (nota === null || nota === undefined || Number.isNaN(nota)) return "—";
  return notaCompactFormatter.format(nota);
}

export function formatEntero(n: number): string {
  return enteroFormatter.format(n);
}

/** Diferencia con signo: +0,42 / −0,30. */
export function formatDiferencia(diff: number): string {
  const abs = formatNota(Math.abs(diff));
  if (Math.abs(diff) < 0.005) return "0,00";
  return `${diff > 0 ? "+" : "−"}${abs}`;
}

/** "2025-09-12" → "12 sept 2025" (sin depender de la zona horaria). */
export function formatFecha(iso: string | null | undefined): string {
  if (!iso) return "Sin fecha";
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** "2025-09-12" → "12/09/2025". */
export function formatFechaCorta(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** "2025-2026" → "2025/26" para espacios reducidos. */
export function formatCursoCorto(curso: string | null | undefined): string {
  if (!curso) return "—";
  const [inicio, fin] = curso.split("-");
  if (!inicio || !fin) return curso;
  return `${inicio}/${fin.slice(-2)}`;
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${formatEntero(count)} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

/**
 * Etiqueta breve de la escala de un rango de notas.
 * Evita asteriscos y abreviaturas opacas: "sobre 28" o "base 10".
 */
export function etiquetaEscalaRango(rango: {
  escalaMaxima: number;
  normalizado: boolean;
}): string {
  return rango.normalizado ? "base 10" : `sobre ${rango.escalaMaxima}`;
}
