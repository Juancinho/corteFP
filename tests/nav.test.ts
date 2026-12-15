import { describe, expect, it } from "vitest";

import { CCAA_METADATA } from "@/data/ccaa-metadata";
import { FAMILIAS_BASE } from "@/data/familias-base";
import { FAMILIAS_META } from "@/data/familias";
import {
  agruparPorNotas,
  etiquetaContadorComparador,
  getComunidadActiva,
  getSeccionActiva,
  hrefComunidad,
  hrefFamilia,
  MI_LISTA_DISPONIBLE,
  NAV_PRINCIPAL,
  RUTA_MI_LISTA,
} from "@/lib/nav";
import { COMUNIDAD_IDS, FAMILIA_EMERGENTE, FAMILIAS_PROFESIONALES } from "@/types/fp-base";

describe("navegación principal", () => {
  it("define Mapa en lugar de Inicio y el orden Mapa · Comunidades · Ciclos · Comparar", () => {
    expect(NAV_PRINCIPAL.map((enlace) => enlace.id)).toEqual([
      "mapa",
      "comunidades",
      "ciclos",
      "comparar",
    ]);
    expect(NAV_PRINCIPAL.map((enlace) => enlace.label)).toEqual([
      "Mapa",
      "Comunidades",
      "Ciclos",
      "Comparar",
    ]);
    expect(NAV_PRINCIPAL.some((enlace) => enlace.label === "Inicio")).toBe(false);
    expect(NAV_PRINCIPAL[0]?.href).toBe("/");
    expect(NAV_PRINCIPAL[0]?.desplegable).toBeUndefined();
    expect(NAV_PRINCIPAL.find((e) => e.id === "comunidades")?.desplegable).toBe(true);
    expect(NAV_PRINCIPAL.find((e) => e.id === "ciclos")?.desplegable).toBe(true);
    expect(NAV_PRINCIPAL.find((e) => e.id === "comparar")?.href).toBe("/comparar");
  });

  it("resuelve la sección activa para las rutas con sección y deja el resto sin cápsula", () => {
    expect(getSeccionActiva("/")).toBe("mapa");
    expect(getSeccionActiva("/comunidades")).toBe("comunidades");
    expect(getSeccionActiva("/comunidades/madrid")).toBe("comunidades");
    expect(getSeccionActiva("/comunidades/madrid/")).toBe("comunidades");
    expect(getSeccionActiva("/ciclos")).toBe("ciclos");
    expect(getSeccionActiva("/ciclos/")).toBe("ciclos");
    expect(getSeccionActiva("/comparar")).toBe("comparar");
    expect(getSeccionActiva("/comparar/")).toBe("comparar");
    expect(getSeccionActiva("/fuentes")).toBeNull();
    expect(getSeccionActiva("/mi-lista")).toBeNull();
    expect(getSeccionActiva("/comunidadesx")).toBeNull();
    expect(getSeccionActiva(null)).toBeNull();
    expect(getSeccionActiva(undefined)).toBeNull();
  });

  it("identifica la comunidad abierta solo en /comunidades/<slug> válido", () => {
    expect(getComunidadActiva("/comunidades/madrid")).toBe("madrid");
    expect(getComunidadActiva("/comunidades/castilla-y-leon/")).toBe("castilla-y-leon");
    expect(getComunidadActiva("/comunidades")).toBeNull();
    expect(getComunidadActiva("/comunidades/madrid/otra")).toBeNull();
    expect(getComunidadActiva("/comunidades/inexistente")).toBeNull();
    expect(getComunidadActiva("/comunidades/%E0%A4%A")).toBeNull();
    expect(getComunidadActiva(null)).toBeNull();
  });

  it("construye el enlace al catálogo filtrado por familia con codificación segura", () => {
    for (const familia of FAMILIAS_BASE) {
      const href = hrefFamilia(familia.nombre);
      expect(href.startsWith("/ciclos?familia=")).toBe(true);
      const params = new URLSearchParams(href.split("?")[1]);
      expect(params.get("familia")).toBe(familia.nombre);
    }
    expect(hrefComunidad("castilla-y-leon")).toBe("/comunidades/castilla-y-leon");
  });

  it("mantiene «Mi lista» preparado sin enlazar a una ruta inexistente por defecto", () => {
    expect(RUTA_MI_LISTA).toBe("/mi-lista");
    expect(MI_LISTA_DISPONIBLE).toBe(false);
  });

  it("compone el nombre accesible del comparador con su contador", () => {
    expect(etiquetaContadorComparador(0, 4)).toBe("Comparar");
    expect(etiquetaContadorComparador(1, 4)).toBe(
      "Comparar, 1 de 4 elemento seleccionado",
    );
    expect(etiquetaContadorComparador(3, 4)).toBe(
      "Comparar, 3 de 4 elementos seleccionados",
    );
    expect(etiquetaContadorComparador(9, 4)).toBe(
      "Comparar, 4 de 4 elementos seleccionados",
    );
  });
});

describe("datos para los desplegables de Comunidades y Ciclos", () => {
  it("agrupa los 19 territorios en 16 con notas y 3 sin listado público", () => {
    const { conNotas, sinNotas } = agruparPorNotas(CCAA_METADATA);
    expect(conNotas).toHaveLength(16);
    expect(sinNotas.map((t) => t.id)).toEqual(["asturias", "extremadura", "pais-vasco"]);
    expect([...conNotas, ...sinNotas].map((t) => t.id).sort()).toEqual([...COMUNIDAD_IDS].sort());
    expect(CCAA_METADATA).toHaveLength(COMUNIDAD_IDS.length);
  });

  it("todas las comunidades tienen silueta SVG con viewBox y trazado", () => {
    for (const meta of CCAA_METADATA) {
      expect(meta.silueta.viewBox).toMatch(/^0 0 \d+ \d+$/);
      expect(meta.silueta.path.length).toBeGreaterThan(10);
    }
  });

  it("las 27 familias base conservan orden, nombres, colores e iconos de FAMILIAS_META", () => {
    expect(FAMILIAS_BASE).toHaveLength(27);
    expect(FAMILIAS_BASE.map((f) => f.nombre)).toEqual([...FAMILIAS_PROFESIONALES]);
    expect(FAMILIAS_BASE.filter((f) => !f.consolidada).map((f) => f.nombre)).toEqual([
      FAMILIA_EMERGENTE,
    ]);
    expect(new Set(FAMILIAS_BASE.map((f) => f.id)).size).toBe(27);

    expect(FAMILIAS_META).toHaveLength(FAMILIAS_BASE.length);
    FAMILIAS_BASE.forEach((base, indice) => {
      const meta = FAMILIAS_META[indice];
      expect(meta).toMatchObject({
        id: base.id,
        nombre: base.nombre,
        color: base.color,
        consolidada: base.consolidada,
      });
      expect(typeof meta.icono).toBe("object");
    });
  });
});
