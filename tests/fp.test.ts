import { describe, expect, it } from "vitest";

import { CCAA_METADATA } from "@/data/ccaa-metadata";
import {
  getCatalogoCiclos,
  getCiclosDestacados,
  getOpcionesFiltrosCatalogo,
  getRegistrosComunidad,
  getResumenCatalogo,
  getResumenesComunidades,
  getSearchIndex,
  getSugerenciasBusqueda,
  leerDatasetComunidad,
} from "@/data/repository";
import { buscarEnIndiceConTotal } from "@/lib/search";
import { ESTADO_LABEL, ESTADO_DESCRIPCION, SORT_LABEL } from "@/lib/constants";
import { ETIQUETAS_COMPARACION, TERMINOS } from "@/lib/copy";
import {
  aplicarFiltros,
  compararNotaConUsuario,
  FILTROS_VACIOS,
  getDisponibilidadFiltros,
  getEscalaParaGrado,
  getOpcionesFiltro,
  getRangoNotas,
  normalizarTexto,
  ordenarRegistros,
} from "@/lib/fp-utils";
import { comprimirRegistros, descomprimirRegistros } from "@/lib/payload";
import {
  DatasetComunidadSchema,
  RegistroAdmisionSchema,
  type RegistroAdmision,
  type RegistroFP,
} from "@/types/fp";

function crearRegistro(overrides: {
  provincia?: string;
  localidad?: string;
  centro?: string;
  codigoCentro?: string;
  ciclo?: string;
  codigoCiclo?: string;
  grado?: RegistroAdmision["ciclo"]["grado"];
  familia?: RegistroAdmision["ciclo"]["familiaProfesional"];
  modalidad?: RegistroAdmision["ciclo"]["modalidad"];
  turno?: RegistroAdmision["ciclo"]["turno"];
  via?: string;
  nota?: number | null;
  escala?: number;
  estado?: RegistroAdmision["admision"]["estado"];
  adjudicacion?: string;
} = {}): RegistroAdmision {
  const nota = overrides.nota === undefined ? 8 : overrides.nota;
  return {
    comunidadId: "galicia",
    provincia: overrides.provincia ?? "A Coruña",
    localidad: overrides.localidad ?? "Santiago de Compostela",
    centro: {
      nombre: overrides.centro ?? "IES San Clemente",
      codigoCentro: overrides.codigoCentro ?? "15015307",
      titularidad: "publico",
    },
    ciclo: {
      nombre: overrides.ciclo ?? "Desarrollo de Aplicaciones Web",
      codigoCiclo: overrides.codigoCiclo ?? "IFC303",
      grado: overrides.grado ?? "superior",
      familiaProfesional: overrides.familia ?? "Informática y Comunicaciones",
      modalidad: overrides.modalidad ?? "presencial",
      turno: overrides.turno ?? "manana",
    },
    admision: {
      curso: "2025-2026",
      adjudicacion: overrides.adjudicacion ?? "1ª adjudicación",
      viaAcceso: overrides.via ?? "Bachillerato",
      notaCorte: nota,
      escalaMaxima: overrides.escala ?? 10,
      estado: overrides.estado ?? (nota === null ? "sin_datos_publicados" : "con_corte"),
      fuente: {
        nombre: "Portal oficial de prueba",
        url: "https://example.com/fp",
        fechaActualizacion: "2025-09-12",
      },
    },
  };
}

function comoFP(registro: RegistroAdmision, id = "r-test"): RegistroFP {
  return { ...registro, id, isSampleData: false };
}

describe("esquema Zod", () => {
  it("acepta un registro canónico válido", () => {
    expect(RegistroAdmisionSchema.safeParse(crearRegistro()).success).toBe(true);
  });

  it("rechaza con_corte sin nota numérica", () => {
    const r = crearRegistro({ nota: null, estado: "con_corte" });
    expect(RegistroAdmisionSchema.safeParse(r).success).toBe(false);
  });

  it("rechaza notas numéricas en estados sin corte", () => {
    for (const estado of ["sin_corte_vacantes", "por_prioridad", "sin_datos_publicados"] as const) {
      const r = crearRegistro({ nota: 7, estado });
      expect(RegistroAdmisionSchema.safeParse(r).success).toBe(false);
    }
  });

  it("rechaza una nota fuera de la escala máxima", () => {
    const r = crearRegistro({ nota: 12, escala: 10 });
    expect(RegistroAdmisionSchema.safeParse(r).success).toBe(false);
  });

  it("rechaza un dataset con comunidadId incoherente", () => {
    const dataset = {
      schemaVersion: 1,
      comunidadId: "madrid",
      isSampleData: false,
      registros: [crearRegistro()],
    };
    expect(DatasetComunidadSchema.safeParse(dataset).success).toBe(false);
  });

  it("acepta escalas autonómicas distintas de 10", () => {
    const dataset = DatasetComunidadSchema.safeParse({
      comunidadId: "galicia",
      registros: [crearRegistro({ nota: 21.44, escala: 28 }), crearRegistro({ nota: 68.19, escala: 70 })],
    });
    expect(dataset.success).toBe(true);
  });

  it("valida las webs del centro y del ciclo y rechaza URLs no http(s)", () => {
    const conWebs = crearRegistro();
    conWebs.centro.web = "https://www.ieslasmusas.es/";
    conWebs.ciclo.webCiclo = "https://www.ieslasmusas.es/fp/higiene-bucodental";
    expect(RegistroAdmisionSchema.safeParse(conWebs).success).toBe(true);

    const mala = crearRegistro();
    mala.centro.web = "javascript:alert(1)";
    expect(RegistroAdmisionSchema.safeParse(mala).success).toBe(false);

    const malaCiclo = crearRegistro();
    malaCiclo.ciclo.webCiclo = "no-es-una-url";
    expect(RegistroAdmisionSchema.safeParse(malaCiclo).success).toBe(false);
  });
});

describe("comparación con «Mi nota»", () => {
  const base = comoFP(crearRegistro({ nota: 8 }));

  it("marca verde cuando supera el último corte en 0,5 o más", () => {
    const r = compararNotaConUsuario(base, 8.5, 10, true);
    expect(r.estado).toBe("verde");
    expect(r.diferencia).toBe(0.5);
    expect(r.etiqueta).toBe(ETIQUETAS_COMPARACION.verde);
    expect(r.etiqueta).not.toMatch(/entras/i);
    expect(r.detalle).toContain("último corte publicado");
    expect(r.detalle).toContain("+0,50");
  });

  it("marca ámbar en la banda de ±0,5 y distingue la coincidencia exacta", () => {
    expect(compararNotaConUsuario(base, 8.4, 10, true).estado).toBe("ambar");
    const exacto = compararNotaConUsuario(base, 8, 10, true);
    expect(exacto.estado).toBe("ambar");
    expect(exacto.detalle).toContain("coincide con el último corte publicado");
    expect(exacto.detalle).not.toContain("por encima");
    expect(compararNotaConUsuario(base, 7.5, 10, true).estado).toBe("ambar");
    expect(compararNotaConUsuario(base, 7.5, 10, true).detalle).toContain("por debajo");
  });

  it("marca rojo cuando la nota queda más de 0,5 por debajo del último corte", () => {
    const r = compararNotaConUsuario(base, 7.4, 10, true);
    expect(r.estado).toBe("rojo");
    expect(r.diferencia).toBe(-0.6);
    expect(r.etiqueta).toBe(ETIQUETAS_COMPARACION.rojo);
    expect(r.detalle).toContain("por debajo del último corte publicado");
    expect(r.detalle).not.toMatch(/por encima/);
  });

  it("permanece inactivo si no se activa la comparación", () => {
    const r = compararNotaConUsuario(base, 7, 10, false);
    expect(r.estado).toBe("inactivo");
    expect(r.detalle).toContain("último corte publicado");
  });

  it("no inventa comparación para registros sin corte y usa el glosario", () => {
    const sinCorte = comoFP(crearRegistro({ nota: null, estado: "sin_corte_vacantes" }));
    const r = compararNotaConUsuario(sinCorte, 9, 10, true);
    expect(r.estado).toBe("sin_corte");
    expect(r.etiqueta).toBe("Plazas vacantes");
    expect(r.detalle).toContain("curso de referencia");
    const prioridad = compararNotaConUsuario(
      comoFP(crearRegistro({ nota: null, estado: "por_prioridad" })),
      9,
      10,
      true,
    );
    expect(prioridad.etiqueta).toBe("Por prioridad");
    const sinDatos = compararNotaConUsuario(
      comoFP(crearRegistro({ nota: null, estado: "sin_datos_publicados" })),
      9,
      10,
      true,
    );
    expect(sinDatos.etiqueta).toBe(TERMINOS.sinDatosPublicadosCap);
  });

  it("no convierte linealmente una nota de otra escala: la marca como no comparable", () => {
    const madrid = comoFP(crearRegistro({ nota: 16, escala: 20 }));
    const r = compararNotaConUsuario(madrid, 8, 10, true);
    expect(r.estado).toBe("no_comparable");
    expect(r.diferencia).toBeNull();
    expect(r.etiqueta).toBe("Otra escala");
  });

  it("mantiene el glosario en constantes visibles", () => {
    expect(SORT_LABEL.nota).toBe("Último corte publicado");
    expect(ESTADO_LABEL.con_corte).toBe("Con último corte publicado");
    expect(ESTADO_LABEL.sin_corte_vacantes).toBe("Plazas vacantes · sin corte publicado");
    expect(ESTADO_LABEL.por_prioridad).toBe("Por prioridad");
    expect(ESTADO_LABEL.sin_datos_publicados).toBe("Sin datos publicados");
    expect(ESTADO_DESCRIPCION.con_corte).toContain("Último corte publicado");
    expect(ESTADO_DESCRIPCION.sin_corte_vacantes).toContain("Plazas vacantes");
    expect(ESTADO_DESCRIPCION.por_prioridad).toContain("Por prioridad");
  });
});

describe("rangos, filtros y orden", () => {
  it("normaliza el rango solo cuando conviven escalas", () => {
    const mismo = getRangoNotas([crearRegistro({ nota: 8.2 }), crearRegistro({ nota: 6.4, via: "ESO" })]);
    expect(mismo).toEqual({ min: 6.4, max: 8.2, escalaMaxima: 10, normalizado: false });

    const mixto = getRangoNotas([
      crearRegistro({ nota: 8, escala: 10 }),
      crearRegistro({ nota: 16, escala: 20 }),
    ]);
    expect(mixto).toMatchObject({ min: 8, max: 8, escalaMaxima: 10, normalizado: true });
  });

  it("filtra de forma combinada y sin distinguir acentos", () => {
    const registros: RegistroFP[] = [
      comoFP(crearRegistro({ codigoCiclo: "IFC303", via: "Bachillerato" }), "a"),
      comoFP(
        crearRegistro({
          provincia: "Pontevedra",
          localidad: "Vigo",
          centro: "IES Castelao",
          codigoCentro: "36006765",
          ciclo: "Administración y Finanzas",
          codigoCiclo: "ADG301",
          familia: "Administración y Gestión",
          grado: "superior",
          via: "FP Grado Medio",
        }),
        "b",
      ),
      comoFP(
        crearRegistro({
          provincia: "Lugo",
          localidad: "Lugo",
          centro: "CIFP Politécnico",
          codigoCentro: "27006574",
          ciclo: "Sistemas Microinformáticos y Redes",
          codigoCiclo: "IFC201",
          grado: "medio",
          via: "ESO",
          turno: "tarde",
        }),
        "c",
      ),
    ];

    expect(normalizarTexto("Administración y Gestión")).toBe("administracion y gestion");
    expect(aplicarFiltros(registros, { ...FILTROS_VACIOS, q: "administracion" })).toHaveLength(1);
    expect(
      aplicarFiltros(registros, { ...FILTROS_VACIOS, grado: "medio", turno: "tarde" }),
    ).toHaveLength(1);
    expect(
      aplicarFiltros(registros, { ...FILTROS_VACIOS, provincia: "Pontevedra", viaAcceso: "Bachillerato" }),
    ).toHaveLength(0);
  });

  it("ordena por nota dejando siempre las filas sin corte al final", () => {
    const registros = [
      comoFP(crearRegistro({ nota: 6, codigoCiclo: "A" }), "a"),
      comoFP(crearRegistro({ nota: null, codigoCiclo: "B" }), "b"),
      comoFP(crearRegistro({ nota: 9, codigoCiclo: "C" }), "c"),
    ];
    expect(ordenarRegistros(registros, "nota", "desc").map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(ordenarRegistros(registros, "nota", "asc").map((r) => r.id)).toEqual(["a", "c", "b"]);
  });

  it("elige la escala del grado seleccionado cuando el archivo mezcla baremos", () => {
    const opciones = {
      escalaPredominante: 26,
      escalasPorGrado: { superior: 26 as const, medio: 16 as const },
    };
    expect(getEscalaParaGrado(opciones, "medio")).toBe(16);
    expect(getEscalaParaGrado(opciones, "superior")).toBe(26);
    expect(getEscalaParaGrado(opciones, null)).toBe(26);
  });

  it("desactiva las opciones de filtro que dejarían 0 resultados con el resto de filtros", () => {
    const registros: RegistroFP[] = [
      comoFP(crearRegistro({ codigoCiclo: "IFC303", grado: "superior" }), "a"),
      comoFP(
        crearRegistro({
          provincia: "Pontevedra",
          localidad: "Vigo",
          centro: "IES Castelao",
          codigoCentro: "36006765",
          ciclo: "Administración y Finanzas",
          codigoCiclo: "ADG301",
          familia: "Administración y Gestión",
          grado: "superior",
          via: "FP Grado Medio",
        }),
        "b",
      ),
      comoFP(
        crearRegistro({
          provincia: "Lugo",
          localidad: "Lugo",
          centro: "CIFP Politécnico",
          codigoCentro: "27006574",
          ciclo: "Sistemas Microinformáticos y Redes",
          codigoCiclo: "IFC201",
          grado: "medio",
          via: "ESO",
          turno: "tarde",
        }),
        "c",
      ),
    ];

    const disp = getDisponibilidadFiltros(registros, { ...FILTROS_VACIOS, grado: "medio" });
    // El propio grado ignora su filtro: ambos siguen disponibles para cambiar.
    expect([...disp.grados].sort()).toEqual(["medio", "superior"]);
    // El resto de dimensiones solo ofrece lo compatible con Grado Medio.
    expect([...disp.familias]).toEqual(["Informática y Comunicaciones"]);
    expect([...disp.localidades]).toEqual(["Lugo"]);
    expect([...disp.turnos]).toEqual(["tarde"]);
    expect([...disp.modalidades]).toEqual(["presencial"]);
    expect([...disp.viasAcceso]).toEqual(["ESO"]);
    expect(disp.provincias.has("Lugo")).toBe(true);
    expect(disp.provincias.has("Pontevedra")).toBe(false);
  });
});

describe("payload compacto", () => {
  it("comprime y reconstruye los registros reales sin perder información", () => {
    const registros = getRegistrosComunidad("ceuta");
    expect(registros.length).toBeGreaterThan(30);
    const payload = comprimirRegistros(registros);
    const reconstruidos = descomprimirRegistros(payload, "ceuta", false);

    expect(reconstruidos).toHaveLength(registros.length);
    expect(reconstruidos.map((r) => r.id)).toEqual(registros.map((r) => r.id));
    expect(reconstruidos[0]).toEqual(registros[0]);
    expect(JSON.stringify(payload).length).toBeLessThan(JSON.stringify(registros).length);
  });

  it("conserva la web del centro y la página del ciclo tras la compresión columnar", () => {
    const r = crearRegistro();
    r.centro.web = "https://www.centro.example/fp";
    r.ciclo.webCiclo = "https://www.centro.example/fp/daw";
    const payload = comprimirRegistros([comoFP(r)]);
    const [reconstruido] = descomprimirRegistros(payload, "galicia", false);
    expect(reconstruido!.centro.web).toBe(r.centro.web);
    expect(reconstruido!.ciclo.webCiclo).toBe(r.ciclo.webCiclo);
  });
});

describe("datos reales cargados", () => {
  const resumenes = getResumenesComunidades();
  const conDatos = resumenes.filter((r) => r.tieneDatos);

  it("carga 16 comunidades y deja 3 sin datos inventados", () => {
    expect(conDatos).toHaveLength(16);
    expect(resumenes.filter((r) => !r.tieneDatos).map((r) => r.id).sort()).toEqual([
      "asturias",
      "extremadura",
      "pais-vasco",
    ]);
  });

  it("todos los registros validan con Zod y tienen provincia y escala coherentes", () => {
    let total = 0;
    for (const resumen of conDatos) {
      const registros = getRegistrosComunidad(resumen.id);
      expect(registros.length).toBe(resumen.totalRegistros);
      for (const registro of registros) {
        expect(RegistroAdmisionSchema.safeParse(registro).success).toBe(true);
        expect(registro.provincia).not.toBe("Sin provincia");
        expect(registro.admision.notaCorte).not.toBeNull();
        expect(registro.admision.notaCorte!).toBeLessThanOrEqual(registro.admision.escalaMaxima);
        expect(registro.isSampleData).toBe(false);
      }
      total += registros.length;
    }
    expect(total).toBe(23974);
  });

  it("las opciones de filtro salen de los datos reales", () => {
    const opciones = getOpcionesFiltro(getRegistrosComunidad("castilla-y-leon"));
    expect(opciones.grados).toEqual(["medio", "superior"]);
    expect(opciones.escalasPorGrado.medio).toBe(16);
    expect(opciones.escalasPorGrado.superior).toBe(26);
    expect(opciones.provincias).toContain("León");
    expect(opciones.viasAcceso.length).toBeGreaterThan(0);
  });

  it("calcula ciclos destacados a partir de los centros reales", () => {
    const destacados = getCiclosDestacados(5);
    expect(destacados).toHaveLength(5);
    expect(destacados[0]!.centros).toBeGreaterThan(100);
    expect(destacados[0]!.comunidades.length).toBeGreaterThan(5);
  });

  it("resume los tres ciclos con más centros de cada comunidad para el panel del mapa", () => {
    const madrid = resumenes.find((r) => r.id === "madrid")!;
    expect(madrid.destacados).toHaveLength(3);
    expect(madrid.destacados[0]!.centros).toBeGreaterThanOrEqual(madrid.destacados[1]!.centros);
    expect(madrid.destacados[1]!.centros).toBeGreaterThanOrEqual(madrid.destacados[2]!.centros);
    expect(madrid.destacados.every((c) => c.codigoCiclo && c.nombre && c.centros > 0)).toBe(true);
    const asturias = resumenes.find((r) => r.id === "asturias")!;
    expect(asturias.destacados).toEqual([]);
  });
});

describe("catálogo oficial completo de TodoFP", () => {
  const catalogo = getCatalogoCiclos();
  const resumen = getResumenCatalogo();

  it("incluye los 224 ciclos oficiales de las 27 familias y los 4 niveles", () => {
    expect(catalogo).toHaveLength(224);
    expect(new Set(catalogo.map((c) => c.id)).size).toBe(224);
    expect(resumen.familias).toBe(27);
    expect(resumen.porGrado).toEqual({
      basico: { total: 28, conNotas: 23 },
      medio: { total: 64, conNotas: 62 },
      superior: { total: 94, conNotas: 91 },
      especializacion: { total: 38, conNotas: 14 },
    });
    expect(resumen.conNotas + resumen.sinNotas).toBe(224);
    expect(catalogo.every((c) => c.urlTodoFp.startsWith("https://www.todofp.es/"))).toBe(true);
  });

  it("cubre también Inteligencia Artificial y Data y el resto de ciclos sin notas", () => {
    const iad = catalogo.filter((c) => c.familiaProfesional === "Inteligencia Artificial y Data");
    expect(iad).toHaveLength(2);
    expect(iad.every((c) => !c.disponible)).toBe(true);
    expect(iad.map((c) => c.nombreCorto).join(" ")).toContain("Aprendizaje automático");

    const sinNotas = catalogo.filter((c) => !c.disponible);
    expect(sinNotas).toHaveLength(resumen.sinNotas);
    expect(sinNotas.every((c) => c.comunidades.length === 0 && c.totalRegistros === 0)).toBe(true);
  });

  it("marca disponibilidad real en los ciclos con notas y enlaza a una comunidad válida", () => {
    const conNotas = catalogo.filter((c) => c.disponible);
    expect(conNotas).toHaveLength(190);
    for (const ciclo of conNotas) {
      expect(ciclo.totalRegistros).toBeGreaterThan(0);
      expect(ciclo.totalCentros).toBeGreaterThan(0);
      expect(ciclo.comunidadPrincipal).toBeDefined();
      expect(ciclo.consulta).toBeTruthy();
      expect(ciclo.comunidades[0]!.registros).toBeGreaterThanOrEqual(
        ciclo.comunidades[ciclo.comunidades.length - 1]!.registros,
      );
    }
    const daw = catalogo.find((c) => c.grado === "superior" && c.nombreCorto === "Desarrollo de Aplicaciones Web");
    expect(daw?.disponible).toBe(true);
    expect(daw?.comunidades.length).toBeGreaterThanOrEqual(10);
  });

  it("el buscador global encuentra todos los ciclos oficiales sin notas", () => {
    const indice = getSearchIndex();
    const sinNotas = catalogo.filter((c) => !c.disponible);
    const hrefs = new Set(indice.filter((i) => i.tipo === "ciclo").map((i) => i.href));
    for (const ciclo of sinNotas) {
      expect(hrefs.has(`/ciclos?q=${encodeURIComponent(ciclo.nombreCorto)}#catalogo`)).toBe(true);
    }
  });

  it("expone filtros compactos de comunidad, provincia, localidad, modalidad, turno y vía", () => {
    const opciones = getOpcionesFiltrosCatalogo();
    expect(opciones.comunidades).toHaveLength(16);
    expect(opciones.provincias.length).toBeGreaterThan(0);
    expect(opciones.localidades.length).toBeGreaterThan(0);
    expect(opciones.modalidades.length).toBeGreaterThan(0);
    expect(opciones.turnos.length).toBeGreaterThan(0);
    expect(opciones.viasAcceso.length).toBeGreaterThan(0);

    const conNotas = catalogo.filter((c) => c.disponible);
    for (const ciclo of conNotas) {
      expect(ciclo.provinciasIdx.length).toBeGreaterThan(0);
      expect(ciclo.localidadesIdx.length).toBeGreaterThan(0);
      expect(ciclo.modalidades.length).toBeGreaterThan(0);
      expect(ciclo.turnos.length).toBeGreaterThan(0);
      expect(ciclo.viasAcceso.length).toBeGreaterThan(0);
      const idsComunidad = new Set(ciclo.comunidades.map((c) => c.id));
      expect(
        ciclo.provinciasIdx.every((i) => {
          const provincia = opciones.provincias[i];
          return provincia !== undefined && idsComunidad.has(provincia.comunidadId);
        }),
      ).toBe(true);
      expect(
        ciclo.localidadesIdx.every((i) => {
          const localidad = opciones.localidades[i];
          return localidad !== undefined && idsComunidad.has(localidad.comunidadId);
        }),
      ).toBe(true);
      expect(ciclo.comunidades.every((c) => Boolean(c.consulta))).toBe(true);
    }

    const granada = opciones.localidades.findIndex(
      (l) => l.comunidadId === "andalucia" && l.provincia === "Granada" && l.nombre === "Granada",
    );
    expect(granada).toBeGreaterThanOrEqual(0);
    expect(catalogo.some((c) => c.disponible && c.localidadesIdx.includes(granada))).toBe(true);
  });
});

describe("búsqueda bajo demanda", () => {
  it("las sugerencias iniciales son ligeras y no descargan el índice completo", () => {
    const { items, total } = getSugerenciasBusqueda();
    expect(total).toBe(getSearchIndex().length);
    expect(items.length).toBeLessThan(25);
    expect(Buffer.byteLength(JSON.stringify({ items, total }))).toBeLessThan(12_000);
    expect(items.some((i) => i.tipo === "ciclo")).toBe(true);
    expect(items.some((i) => i.tipo === "comunidad")).toBe(true);
    expect(items.some((i) => i.tipo === "familia")).toBe(true);
  });

  it("filtra en servidor, ordena por relevancia y devuelve el total de coincidencias", () => {
    const indice = getSearchIndex();
    const { items, total } = buscarEnIndiceConTotal(indice, "enfermeria", 6);
    expect(items.length).toBeLessThanOrEqual(6);
    expect(total).toBeGreaterThanOrEqual(10);
    expect(items[0]!.titulo.toLowerCase()).toContain("enfermer");
    expect(buscarEnIndiceConTotal(indice, "zzzzzz", 6).total).toBe(0);
  });
});

describe("fuentes oficiales", () => {
  const resumenes = getResumenesComunidades();
  const conDatos = resumenes.filter((r) => r.tieneDatos);
  const sinDatos = resumenes.filter((r) => !r.tieneDatos);
  const esOficial = (url: string) => {
    const host = new URL(url).hostname;
    return url.startsWith("https://") && !host.includes("educaweb.");
  };

  it("los 19 territorios enlazan a portales oficiales de FP y de admisión", () => {
    expect(CCAA_METADATA).toHaveLength(19);
    for (const meta of CCAA_METADATA) {
      expect(esOficial(meta.portalOficial.url), meta.id).toBe(true);
      expect(esOficial(meta.portalAdmision.url), meta.id).toBe(true);
      expect(meta.portalAdmision.nombre.length, meta.id).toBeGreaterThan(8);
      expect(new Set([meta.portalOficial.url, meta.portalAdmision.url]).size, meta.id).toBe(2);
    }
    const urls = CCAA_METADATA.flatMap((m) => [m.portalOficial.url, m.portalAdmision.url]);
    expect(new Set(urls).size).toBe(38);
  });

  it("los 3 territorios sin notas explican por qué y no inventan cifras", () => {
    expect(conDatos.every((r) => r.notasPublicas)).toBe(true);
    expect(sinDatos.map((r) => r.id).sort()).toEqual(["asturias", "extremadura", "pais-vasco"]);
    for (const resumen of sinDatos) {
      expect(resumen.notasPublicas).toBe(false);
      expect(esOficial(resumen.urlAdmision)).toBe(true);
      expect(resumen.totalRegistros).toBe(0);
      const meta = CCAA_METADATA.find((m) => m.id === resumen.id)!;
      expect(meta.motivoSinNotas).toBeTruthy();
    }
  });

  it("cada registro enlaza a la página o documento oficial de su comunidad y conserva el origen de la recopilación", () => {
    let registrosRevisados = 0;
    let documentosOficialesEspecificos = 0;
    for (const resumen of conDatos) {
      const meta = CCAA_METADATA.find((m) => m.id === resumen.id)!;
      expect(resumen.urlAdmision).toBe(meta.portalAdmision.url);
      const archivo = leerDatasetComunidad(resumen.id);
      expect(archivo.estado).toBe("ok");
      if (archivo.estado !== "ok") continue;
      expect(archivo.data.fuenteGeneral?.url).toBe(meta.portalAdmision.url);
      expect(archivo.data.origenCompilacion?.url).toMatch(/^https:\/\/www\.educaweb\.com\//);
      const hostOficial = new URL(meta.portalAdmision.url).hostname;
      for (const registro of archivo.data.registros) {
        const fuente = registro.admision.fuente;
        expect(esOficial(fuente.url), `${resumen.id}: ${registro.centro.nombre}`).toBe(true);
        expect(new URL(fuente.url).hostname, `${resumen.id}: ${registro.centro.nombre}`).toBe(hostOficial);
        expect(fuente.nombre.length).toBeGreaterThan(8);
        if (fuente.url !== meta.portalAdmision.url) {
          expect(fuente.nombre, `${resumen.id}: ${registro.centro.nombre}`).not.toBe(meta.portalAdmision.nombre);
          documentosOficialesEspecificos += 1;
        } else {
          expect(fuente.nombre).toBe(meta.portalAdmision.nombre);
        }
        registrosRevisados += 1;
      }
    }
    expect(registrosRevisados).toBe(23974);
    expect(documentosOficialesEspecificos).toBe(561);
  });

  it("incorpora Grado Básico y Cursos de Especialización desde documentos oficiales con su escala propia", () => {
    const aragon = getRegistrosComunidad("aragon").filter((r) => r.ciclo.grado === "basico");
    const madrid = getRegistrosComunidad("madrid").filter((r) => r.ciclo.grado === "basico");
    const rioja = getRegistrosComunidad("la-rioja").filter((r) => r.ciclo.grado === "basico");
    const clm = getRegistrosComunidad("castilla-la-mancha").filter(
      (r) => r.ciclo.grado === "especializacion",
    );
    expect(aragon).toHaveLength(119);
    expect(madrid).toHaveLength(333);
    expect(rioja).toHaveLength(81);
    expect(clm).toHaveLength(28);
    expect(new Set(aragon.map((r) => r.admision.escalaMaxima))).toEqual(new Set([10]));
    expect(new Set(madrid.map((r) => r.admision.escalaMaxima))).toEqual(new Set([16]));
    expect(new Set(rioja.map((r) => r.admision.escalaMaxima))).toEqual(new Set([90]));
    expect(new Set(clm.map((r) => r.admision.escalaMaxima))).toEqual(new Set([22]));
    expect(aragon.every((r) => r.admision.curso === "2025-2026")).toBe(true);
    expect(madrid.every((r) => r.admision.curso === "2025-2026")).toBe(true);
    expect(rioja.every((r) => r.admision.curso === "2025-2026")).toBe(true);
    expect(clm.every((r) => r.admision.curso === "2026-2027")).toBe(true);
    expect(clm.every((r) => r.admision.adjudicacion === "Adjudicación definitiva")).toBe(true);
    expect([...aragon, ...madrid, ...rioja, ...clm].every((r) => r.admision.notaCorte !== null)).toBe(true);
    const resumenClm = resumenes.find((r) => r.id === "castilla-la-mancha")!;
    expect(resumenClm.curso).toContain("2025-2026");
    expect(resumenClm.curso).toContain("2026-2027");
    const catalogo = getCatalogoCiclos();
    const basicoSinNotas = catalogo.filter((c) => c.grado === "basico" && !c.disponible);
    expect(basicoSinNotas).toHaveLength(5);
    expect(basicoSinNotas.map((c) => c.nombreCorto)).toContain("Alojamiento y Lavandería");
    expect(catalogo.find((c) => c.grado === "basico" && c.nombreCorto === "Tapicería y Cortinaje")?.disponible).toBe(true);
    expect(catalogo.find((c) => c.grado === "basico" && c.nombreCorto === "Cocina y Restauración")?.disponible).toBe(true);
  });

  it("las comunidades sin notas no tienen dataset inventado", () => {
    for (const resumen of sinDatos) {
      expect(leerDatasetComunidad(resumen.id).estado).toBe("inexistente");
    }
  });
});
