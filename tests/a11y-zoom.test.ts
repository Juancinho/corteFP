import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { VIEWPORT_POLICY } from "@/lib/viewport";
import { esZoomActivo, ZOOM_ENTRADA, ZOOM_SALIDA } from "@/lib/zoom";

const layoutFuente = readFileSync(
  fileURLToPath(new URL("../src/app/layout.tsx", import.meta.url)),
  "utf8",
);
const globalsFuente = readFileSync(
  fileURLToPath(new URL("../src/app/globals.css", import.meta.url)),
  "utf8",
);

describe("viewport accesible (zoom móvil)", () => {
  it("no limita el zoom con maximumScale ni userScalable", () => {
    expect(VIEWPORT_POLICY).toEqual({
      width: "device-width",
      initialScale: 1,
      viewportFit: "cover",
    });
    expect("maximumScale" in VIEWPORT_POLICY).toBe(false);
    expect("userScalable" in VIEWPORT_POLICY).toBe(false);
  });

  it("layout.tsx usa la política común y no reintroduce bloqueos de zoom", () => {
    expect(layoutFuente).toContain("...VIEWPORT_POLICY");
    expect(layoutFuente).not.toMatch(/maximumScale\s*:/);
    expect(layoutFuente).not.toMatch(/userScalable\s*:/);
    expect(layoutFuente).not.toMatch(/maximum-scale|user-scalable/i);
  });

  it("fuerza 16 px en campos de texto sin depender del ancho y no usa touch-action: none", () => {
    expect(globalsFuente).toMatch(
      /input:not\(\[type="range"\]\):not\(\[type="checkbox"\]\):not\(\[type="radio"\]\),\s*select,\s*textarea\s*\{\s*font-size:\s*16px\s*!important;/,
    );
    const cssSinComentarios = globalsFuente.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(cssSinComentarios).not.toMatch(/touch-action:\s*none/);
    expect(globalsFuente).toContain('html[data-zoom="in"]');
    expect(globalsFuente).toContain("@media (max-height: 480px)");
  });
});

describe("detección de zoom por pellizco", () => {
  it("activa con histéresis y se mantiene hasta bajar del umbral de salida", () => {
    expect(esZoomActivo(1, false)).toBe(false);
    expect(esZoomActivo(ZOOM_ENTRADA - 0.01, false)).toBe(false);
    expect(esZoomActivo(ZOOM_ENTRADA, false)).toBe(true);
    expect(esZoomActivo(ZOOM_SALIDA + 0.01, true)).toBe(true);
    expect(esZoomActivo(ZOOM_SALIDA, true)).toBe(false);
  });

  it("tolera valores ausentes o no finitos sin cambiar el estado", () => {
    expect(esZoomActivo(undefined, false)).toBe(false);
    expect(esZoomActivo(null, true)).toBe(true);
    expect(esZoomActivo(Number.NaN, false)).toBe(false);
  });
});
