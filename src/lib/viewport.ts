import type { Viewport } from "next";

/**
 * Política de viewport de CorteFP.
 *
 * No incluye `maximumScale` ni `userScalable: false`: la página debe poder
 * ampliarse con gestos de zoom (WCAG 2.2 · 1.4.4 Resize Text y 1.4.10 Reflow).
 * El resto de la experiencia móvil (safe-area, 16 px en campos, touch-action)
 * vive en `globals.css` y en los componentes de layout.
 */
export const VIEWPORT_POLICY = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
} as const satisfies Omit<Viewport, "themeColor">;
