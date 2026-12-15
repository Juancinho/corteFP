/**
 * Umbrales con histéresis para detectar zoom por pellizco en móvil a partir de
 * `window.visualViewport.scale`. Se exige algo más de 1,2× para activar el modo
 * ampliado y se mantiene hasta bajar de 1,05×, evitando parpadeos de layout en
 * los gestos de pellizco.
 */
export const ZOOM_ENTRADA = 1.2;
export const ZOOM_SALIDA = 1.05;

export function esZoomActivo(
  escala: number | null | undefined,
  activo: boolean,
): boolean {
  if (typeof escala !== "number" || !Number.isFinite(escala)) return activo;
  return activo ? escala > ZOOM_SALIDA : escala >= ZOOM_ENTRADA;
}
