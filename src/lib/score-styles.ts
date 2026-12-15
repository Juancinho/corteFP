import type { ComparacionNota } from "@/types/fp";

/** Color de texto de la comparación con «Mi nota» (solo cuando está activa). */
export const CLASE_SCORE_TEXTO: Record<ComparacionNota["estado"], string> = {
  verde: "text-[var(--success)]",
  ambar: "text-[var(--warning)]",
  rojo: "text-[var(--danger)]",
  sin_corte: "text-muted-foreground",
  no_comparable: "text-muted-foreground",
  inactivo: "text-foreground",
};

/** Relleno de la micro-barra de nota; azul cobalto tenue si no hay comparación. */
export const CLASE_SCORE_BARRA: Record<ComparacionNota["estado"], string> = {
  verde: "bg-[var(--success)]",
  ambar: "bg-[var(--warning)]",
  rojo: "bg-[var(--danger)]",
  sin_corte: "bg-[color-mix(in_srgb,var(--accent-strong)_60%,transparent)]",
  no_comparable: "bg-[color-mix(in_srgb,var(--accent-strong)_60%,transparent)]",
  inactivo: "bg-[color-mix(in_srgb,var(--accent-strong)_60%,transparent)]",
};

export const CLASE_SCORE_BARRA_BASE =
  "bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)]";

/** Longitud de la micro-barra respecto a la escala máxima de la nota. */
export function porcentajeNota(nota: number, escalaMaxima: number): number {
  if (!Number.isFinite(nota) || !Number.isFinite(escalaMaxima) || escalaMaxima <= 0) return 0;
  return Math.max(3, Math.min(100, (nota / escalaMaxima) * 100));
}
