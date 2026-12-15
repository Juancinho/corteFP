import { describe, expect, it } from "vitest";

import { getPayloadMatch } from "@/data/match-index";
import { getAllRegistrosCargados } from "@/data/repository";
import {
  calcularRangoPuntuacion,
  clasificarVia,
  getConfigBaremo,
  getUmbralCerca,
} from "@/lib/match-baremos";
import { calcularMatch, evaluarCorte, ORDEN_ESTADO } from "@/lib/match";
import {
  crearParametrosBase,
  parsearNotaTexto,
  parsearParamsMatch,
  serializarParamsMatch,
} from "@/lib/match-params";
import { comprimirMatch, descomprimirMatch } from "@/lib/payload-match";
import type { RegistroMatch } from "@/types/match";
import type { RegistroAdmision } from "@/types/fp";

function registroMatch(overrides: Partial<RegistroMatch> = {}): RegistroMatch {
  return {
    comunidadId: "galicia",
    grado: "superior",
    familiaProfesional: "Informática y Comunicaciones",
    cicloNombre: "Desarrollo de Aplicaciones Web",
    cicloCodigo: "IFC303",
    centroCodigo: "15015307",
    centroNombre: "IES San Clemente",
    localidad: "Santiago de Compostela",
    provincia: "A Coruña",
    titularidad: "publico",
    viaAcceso: "Bachillerato",
    modalidad: "presencial",
    turno: "manana",
    notaCorte: 8,
    escalaMaxima: 10,
    estado: "con_corte",
    curso: "2025-2026",
    adjudicacion: "Adjudicación publicada",
    ...overrides,
  };
}

const baseEvaluacion = {
  comunidadId: "galicia" as const,
  grado: "superior" as const,
  viaAcceso: "Bachillerato",
  estado: "con_corte" as const,
  notaCorte: 8,
  escalaMaxima: 10,
  notaMedia: 8,
};

describe("baremos y escalas autonómicas", () => {
  it("detecta baremo directo, aditivo y multiplicativo", () => {
    expect(getConfigBaremo("galicia", "superior", 10).tipo).toBe("directo");
    expect(getConfigBaremo("madrid", "superior", 28)).toMatchObject({
      tipo: "aditivo",
      bonificacionMaxima: 18,
    });
    expect(getConfigBaremo("la-rioja", "basico", 90)).toMatchObject({
      tipo: "aditivo",
      bonificacionMaxima: 80,
    });
    expect(getConfigBaremo("cataluna", "superior", 17)).toMatchObject({
      tipo: "multiplicativo",
      factorMaximo: 1.7,
    });
    expect(getUmbralCerca(17, getConfigBaremo("cataluna", "superior", 17))).toBe(0.85);
    expect(getUmbralCerca(28, getConfigBaremo("madrid", "superior", 28))).toBe(0.5);
  });

  it("calcula rangos honestos sin convertir proporcionalmente la nota", () => {
    expect(calcularRangoPuntuacion(7.5, 10, getConfigBaremo("galicia", "superior", 10))).toEqual([
      7.5, 7.5,
    ]);
    expect(calcularRangoPuntuacion(7.5, 28, getConfigBaremo("madrid", "superior", 28))).toEqual([
      7.5, 25.5,
    ]);
    expect(calcularRangoPuntuacion(8, 17, getConfigBaremo("cataluna", "superior", 17))).toEqual([
      8, 13.6,
    ]);
  });

  it("clasifica etiquetas literales y deja los cupos codificados como pendientes", () => {
    expect(clasificarVia("ESO")).toEqual(["eso"]);
    expect(clasificarVia("Bachillerato")).toEqual(["bachillerato"]);
    expect(clasificarVia("Acceso general")).toEqual(["eso"]);
    expect(clasificarVia("Titulación de acceso")).toEqual(["gs"]);
    for (const pendiente of ["Cupo A", "Cupo 1A", "Cupo 2D", "Otros Accesos 1"]) {
      expect(clasificarVia(pendiente)).toBe("pendiente");
    }
  });
});

describe("evaluación de un corte con la nota del estudiante", () => {
  it("escala 10: verde con margen, naranja en la banda ±0,5 y rojo por debajo", () => {
    expect(evaluarCorte({ ...baseEvaluacion, notaMedia: 8.5 }).estado).toBe("verde");
    expect(evaluarCorte({ ...baseEvaluacion, notaMedia: 8.4 }).estado).toBe("naranja");
    expect(evaluarCorte({ ...baseEvaluacion, notaMedia: 8 }).estado).toBe("naranja");
    expect(evaluarCorte({ ...baseEvaluacion, notaMedia: 7.5 }).estado).toBe("naranja");
    expect(evaluarCorte({ ...baseEvaluacion, notaMedia: 7.4 }).estado).toBe("rojo");
  });

  it("escala aditiva: usa rango [nota media, máximo del baremo] en vez de normalizar", () => {
    const madrid = {
      ...baseEvaluacion,
      comunidadId: "madrid" as const,
      escalaMaxima: 28,
      notaMedia: 7.5,
    };
    // Corte 22: el rango 7,5–25,5 lo cruza → naranja (depende de méritos)
    const depende = evaluarCorte({ ...madrid, notaCorte: 22 });
    expect(depende.estado).toBe("naranja");
    expect(depende.modo).toBe("rango");
    expect(depende.puntuacionMin).toBe(7.5);
    expect(depende.puntuacionMax).toBe(25.5);
    // Corte 5: incluso sin méritos supera con margen → verde
    expect(evaluarCorte({ ...madrid, notaCorte: 5 }).estado).toBe("verde");
    // Corte 26,1: ni con todos los méritos → rojo
    expect(evaluarCorte({ ...madrid, notaCorte: 26.1 }).estado).toBe("rojo");
  });

  it("usa la puntuación exacta de baremo cuando se conoce", () => {
    const madrid = {
      ...baseEvaluacion,
      comunidadId: "madrid" as const,
      escalaMaxima: 28,
      notaCorte: 21.44,
      notaMedia: 7.5,
    };
    expect(evaluarCorte({ ...madrid, baremoExacto: 21.4 }).estado).toBe("naranja");
    expect(evaluarCorte({ ...madrid, baremoExacto: 21.94 }).estado).toBe("verde");
    expect(evaluarCorte({ ...madrid, baremoExacto: 20.8 }).estado).toBe("rojo");
    // Un baremo fuera de escala se ignora y se vuelve al rango
    const invalido = evaluarCorte({ ...madrid, baremoExacto: 99 });
    expect(invalido.modo).toBe("rango");
  });

  it("Cataluña Grado Superior: rango ×1,7 y umbral 0,85", () => {
    const cataluna = {
      ...baseEvaluacion,
      comunidadId: "cataluna" as const,
      escalaMaxima: 17,
      notaMedia: 8,
    };
    const cerca = evaluarCorte({ ...cataluna, notaCorte: 13 });
    expect(cerca.estado).toBe("naranja");
    expect(cerca.puntuacionMax).toBe(13.6);
    expect(cerca.umbral).toBe(0.85);
    expect(evaluarCorte({ ...cataluna, notaCorte: 7 }).estado).toBe("verde");
    expect(evaluarCorte({ ...cataluna, notaCorte: 14.5 }).estado).toBe("rojo");
  });

  it("aplica el umbral de 0,5 también en escalas grandes como /90", () => {
    const rioja = {
      ...baseEvaluacion,
      comunidadId: "la-rioja" as const,
      grado: "basico" as const,
      viaAcceso: "Acceso general",
      escalaMaxima: 90,
      baremoExacto: 60,
    };
    expect(evaluarCorte({ ...rioja, notaCorte: 59.5 }).estado).toBe("verde");
    expect(evaluarCorte({ ...rioja, notaCorte: 59.51 }).estado).toBe("naranja");
    expect(evaluarCorte({ ...rioja, notaCorte: 60.5 }).estado).toBe("naranja");
    expect(evaluarCorte({ ...rioja, notaCorte: 60.51 }).estado).toBe("rojo");
  });

  it("trata vacantes como azul y prioridad/sin datos como sin comparar", () => {
    const vacantes = evaluarCorte({
      ...baseEvaluacion,
      estado: "sin_corte_vacantes",
      notaCorte: null,
    });
    expect(vacantes.estado).toBe("vacantes");
    expect(vacantes.etiqueta).toBe("Hubo vacantes");

    const prioridad = evaluarCorte({
      ...baseEvaluacion,
      estado: "por_prioridad",
      notaCorte: null,
    });
    expect(prioridad.estado).toBe("sin_comparar");
    expect(prioridad.motivo).toBe("por_prioridad");

    const sinDatos = evaluarCorte({
      ...baseEvaluacion,
      estado: "sin_datos_publicados",
      notaCorte: null,
    });
    expect(sinDatos.estado).toBe("sin_comparar");
    expect(sinDatos.motivo).toBe("sin_datos_publicados");
  });

  it("nunca compara cupos codificados sin equivalencia verificada", () => {
    const cupo = evaluarCorte({ ...baseEvaluacion, viaAcceso: "Cupo A", notaMedia: 10 });
    expect(cupo.estado).toBe("sin_comparar");
    expect(cupo.motivo).toBe("via_pendiente");
  });
});

describe("agrupación, filtros y orden de resultados", () => {
  const registros: RegistroMatch[] = [
    registroMatch({ centroCodigo: "C1", centroNombre: "IES Alfa", notaCorte: 8 }),
    registroMatch({
      centroCodigo: "C2",
      centroNombre: "IES Beta",
      cicloNombre: "Desarrollo de Aplicaciones Web (bilingüe)",
      notaCorte: 8.4,
    }),
    registroMatch({
      centroCodigo: "C3",
      centroNombre: "IES Gamma",
      cicloNombre: "Administración y Finanzas",
      familiaProfesional: "Administración y Gestión",
      notaCorte: 7,
    }),
    registroMatch({
      comunidadId: "madrid",
      centroCodigo: "M1",
      centroNombre: "IES Madrid",
      cicloNombre: "Desarrollo de Aplicaciones Web",
      notaCorte: 22,
      escalaMaxima: 28,
    }),
    registroMatch({
      comunidadId: "andalucia",
      centroCodigo: "A1",
      centroNombre: "IES Andalucía",
      cicloNombre: "Desarrollo de Aplicaciones Web",
      viaAcceso: "Cupo A",
      notaCorte: 7,
    }),
    registroMatch({
      comunidadId: "galicia",
      centroCodigo: "C4",
      centroNombre: "IES Vacantes",
      cicloNombre: "Sistemas Microinformáticos y Redes",
      grado: "medio",
      viaAcceso: "ESO",
      estado: "sin_corte_vacantes",
      notaCorte: null,
    }),
    registroMatch({
      comunidadId: "galicia",
      centroCodigo: "C5",
      centroNombre: "IES Otra vía",
      cicloNombre: "Comercio Internacional",
      viaAcceso: "ESO",
      notaCorte: 6,
    }),
  ];

  it("agrupa variantes del mismo ciclo y separa cupos pendientes", () => {
    const resultado = calcularMatch(
      registros,
      { nota: 8, origen: "bachillerato", grado: "superior", comunidades: ["galicia", "madrid", "andalucia"] },
      null,
    );
    // Galicia: DAE (2 centros agrupados) + Administración y Finanzas; Madrid: DAE; Andalucía va a pendientes.
    expect(resultado.comparables).toHaveLength(3);
    expect(resultado.pendientes).toHaveLength(1);
    expect(resultado.pendientes[0]!.comunidadId).toBe("andalucia");
    expect(resultado.pendientes[0]!.estado).toBe("sin_comparar");
    expect(resultado.pendientes.every((g) => g.estado === "sin_comparar")).toBe(true);

    const daeGalicia = resultado.comparables.find(
      (g) => g.comunidadId === "galicia" && g.cicloNombre === "Desarrollo de Aplicaciones Web",
    )!;
    expect(daeGalicia.totalCentros).toBe(2);
    expect(daeGalicia.opciones).toHaveLength(2);
    expect(daeGalicia.corteMin).toBe(8);
    expect(daeGalicia.corteMax).toBe(8.4);
    expect(daeGalicia.escalaMaxima).toBe(10);
    // Elige la mejor opción del grupo (IES Alfa, corte 8 → naranja por 0)
    expect(daeGalicia.estado).toBe("naranja");
  });

  it("filtra por grado, familia y comunidad, y excluye vías de otro origen", () => {
    const soloMedio = calcularMatch(
      registros,
      { nota: 8, origen: "eso", grado: "medio", comunidades: ["galicia"] },
      null,
    );
    expect(soloMedio.comparables).toHaveLength(1);
    expect(soloMedio.comparables[0]!.cicloNombre).toBe("Sistemas Microinformáticos y Redes");
    expect(soloMedio.comparables[0]!.estado).toBe("vacantes");

    const porFamilia = calcularMatch(
      registros,
      { nota: 8, origen: "bachillerato", grado: "superior", comunidades: ["galicia"] },
      "Administración y Gestión",
    );
    expect(porFamilia.comparables).toHaveLength(1);
    expect(porFamilia.comparables[0]!.cicloNombre).toBe("Administración y Finanzas");

    // Origen ESO en Grado Superior: no hay vía Bachillerato equivalente y no debe compararla
    const origenIncompatible = calcularMatch(
      registros.filter((r) => r.comunidadId === "galicia" && r.viaAcceso === "Bachillerato"),
      { nota: 9, origen: "eso", grado: "superior", comunidades: ["galicia"] },
      null,
    );
    expect(origenIncompatible.comparables).toHaveLength(0);
    expect(origenIncompatible.pendientes).toHaveLength(0);

    const sinComunidades = calcularMatch(
      registros,
      { nota: 8, origen: "bachillerato", grado: "superior", comunidades: [] },
      null,
    );
    expect(sinComunidades.comparables).toHaveLength(0);
  });

  it("ordena verde → vacantes → naranja → rojo y usa el baremo exacto cuando se aporta", () => {
    const resultado = calcularMatch(
      registros,
      {
        nota: 8,
        origen: "bachillerato",
        grado: "superior",
        comunidades: ["galicia", "madrid"],
        baremos: { madrid: 8.4 },
      },
      null,
    );
    // Galicia DAE naranja, Administración verde (8 vs 7 → +1), Madrid DAE con baremo 8.4 vs 22 → rojo
    expect(resultado.conteo).toMatchObject({ verde: 1, naranja: 1, rojo: 1, vacantes: 0 });
    const estados = resultado.comparables.map((g) => g.estado);
    expect(estados).toEqual(["verde", "naranja", "rojo"]);
    expect(resultado.comparables[0]!.cicloNombre).toBe("Administración y Finanzas");
    expect(ORDEN_ESTADO.verde).toBeLessThan(ORDEN_ESTADO.vacantes);
    expect(ORDEN_ESTADO.vacantes).toBeLessThan(ORDEN_ESTADO.naranja);
    expect(ORDEN_ESTADO.naranja).toBeLessThan(ORDEN_ESTADO.rojo);
  });

  it("devuelve vacío si no hay nota", () => {
    const resultado = calcularMatch(
      registros,
      { nota: null, origen: "bachillerato", grado: "superior", comunidades: ["galicia"] },
      null,
    );
    expect(resultado.comparables).toHaveLength(0);
    expect(resultado.pendientes).toHaveLength(0);
  });
});

describe("estado en URL", () => {
  const opciones = {
    comunidadesConDatos: ["galicia", "madrid", "baleares"] as const,
    familiaSlugs: ["informatica-comunicaciones", "sanidad"] as const,
  };

  it("parsea la nota con coma o punto y rechaza valores fuera de rango", () => {
    expect(parsearNotaTexto("7,8")).toBe(7.8);
    expect(parsearNotaTexto("7.8")).toBe(7.8);
    expect(parsearNotaTexto(" 10 ")).toBe(10);
    expect(parsearNotaTexto("0")).toBe(0);
    expect(parsearNotaTexto("")).toBeNull();
    expect(parsearNotaTexto("10,1")).toBeNull();
    expect(parsearNotaTexto("-1")).toBeNull();
    expect(parsearNotaTexto("abc")).toBeNull();
  });

  it("lee parámetros válidos e ignora desconocidos", () => {
    const parsed = parsearParamsMatch(
      "nota=7.8&origen=eso&grado=medio&familia=sanidad&ccaa=madrid,andalucia,inventada&baremos=madrid:21.4,galicia:xx&estado=verde",
      opciones,
    );
    expect(parsed).toMatchObject({
      notaTexto: "7,8",
      origen: "eso",
      grado: "medio",
      familiaSlug: "sanidad",
      comunidades: ["madrid", "andalucia"],
      baremos: { madrid: 21.4 },
      estadoFiltro: "verde",
    });

    const invalido = parsearParamsMatch("nota=99&origen=marciano&grado=doctorado&familia=x&ccaa=ninguna", opciones);
    expect(invalido.notaTexto).toBeUndefined();
    expect(invalido.origen).toBeUndefined();
    expect(invalido.grado).toBeUndefined();
    expect(invalido.familiaSlug).toBeUndefined();
    expect(invalido.comunidades).toEqual([]);
  });

  it("serializa omitiendo valores por defecto y conserva el resto", () => {
    const base = crearParametrosBase(opciones.comunidadesConDatos);
    expect(serializarParamsMatch(base, opciones)).toBe("");

    const conNota = { ...base, notaTexto: "7,8", origen: "eso" as const, grado: "medio" as const };
    expect(serializarParamsMatch(conNota, opciones)).toBe(
      "nota=7.8&origen=eso&grado=medio",
    );

    const personalizado = {
      ...base,
      notaTexto: "8,25",
      comunidades: ["madrid" as const],
      baremos: { madrid: 21.4, galicia: 7 },
      estadoFiltro: "verde" as const,
      familiaSlug: "sanidad",
    };
    const qs = serializarParamsMatch(personalizado, opciones);
    const parsed = parsearParamsMatch(qs, opciones);
    expect(parsed.notaTexto).toBe("8,25");
    expect(parsed.comunidades).toEqual(["madrid"]);
    expect(parsed.baremos).toEqual({ madrid: 21.4, galicia: 7 });
    expect(parsed.estadoFiltro).toBe("verde");
    expect(parsed.familiaSlug).toBe("sanidad");

    const vacia = serializarParamsMatch({ ...base, comunidades: [] }, opciones);
    expect(vacia).toBe("ccaa=ninguna");
  });
});

describe("índice compacto y datos reales", () => {
  it("comprime y reconstruye los 23.974 registros reales sin perder campos", () => {
    const payload = getPayloadMatch();
    const originales = getAllRegistrosCargados();
    expect(payload.v).toBe(1);
    expect(payload.filas).toHaveLength(originales.length);
    expect(JSON.stringify(payload).length).toBeLessThan(JSON.stringify(originales).length);

    const reconstruidos = descomprimirMatch(payload);
    expect(reconstruidos).toHaveLength(originales.length);
    const primero = reconstruidos[0]!;
    const original = originales[0]!;
    expect(primero.comunidadId).toBe(original.comunidadId);
    expect(primero.cicloNombre).toBe(original.ciclo.nombre);
    expect(primero.centroNombre).toBe(original.centro.nombre);
    expect(primero.viaAcceso).toBe(original.admision.viaAcceso);
    expect(primero.notaCorte).toBe(original.admision.notaCorte);
    expect(primero.escalaMaxima).toBe(original.admision.escalaMaxima);
    expect(primero.estado).toBe(original.admision.estado);

    // Invariante actual: cada comunidad+grado usa una única escala.
    const escalas = new Map<string, Set<number>>();
    for (const r of reconstruidos) {
      const k = `${r.comunidadId}|${r.grado}`;
      const set = escalas.get(k) ?? new Set<number>();
      set.add(r.escalaMaxima);
      escalas.set(k, set);
    }
    expect([...escalas.values()].every((s) => s.size === 1)).toBe(true);
  });

  it("comprime estados no numéricos y vías codificadas en registros sintéticos", () => {
    const sintetico: RegistroAdmision = {
      comunidadId: "andalucia",
      provincia: "Sevilla",
      localidad: "Sevilla",
      centro: {
        nombre: "IES Prueba",
        codigoCentro: "41000001",
        titularidad: "publico",
      },
      ciclo: {
        nombre: "Desarrollo de Aplicaciones Web",
        codigoCiclo: "IFC303",
        grado: "superior",
        familiaProfesional: "Informática y Comunicaciones",
        modalidad: "presencial",
        turno: "manana",
      },
      admision: {
        curso: "2025-2026",
        adjudicacion: "Adjudicación publicada",
        viaAcceso: "Cupo A",
        notaCorte: null,
        escalaMaxima: 10,
        estado: "sin_corte_vacantes",
        fuente: {
          nombre: "Portal oficial de prueba",
          url: "https://example.com/fp",
          fechaActualizacion: "2025-09-12",
        },
      },
    };
    const payload = comprimirMatch([{ ...sintetico, id: "r-test", isSampleData: false }]);
    const [recuperado] = descomprimirMatch(payload);
    expect(recuperado).toMatchObject({
      comunidadId: "andalucia",
      viaAcceso: "Cupo A",
      notaCorte: null,
      estado: "sin_corte_vacantes",
    });
  });

  it("calcula coincidencias sobre datos reales con vías literales y cupos pendientes", () => {
    const registros = descomprimirMatch(getPayloadMatch());

    const galicia = calcularMatch(
      registros,
      { nota: 8, origen: "bachillerato", grado: "superior", comunidades: ["galicia"] },
      null,
    );
    expect(galicia.comparables.length).toBeGreaterThan(50);
    expect(galicia.pendientes).toHaveLength(0);
    expect(galicia.comparables.every((g) => g.estado !== "sin_comparar")).toBe(true);

    const andalucia = calcularMatch(
      registros,
      { nota: 8, origen: "bachillerato", grado: "superior", comunidades: ["andalucia"] },
      null,
    );
    expect(andalucia.comparables).toHaveLength(0);
    expect(andalucia.pendientes.length).toBeGreaterThan(50);
    expect(andalucia.pendientes.every((g) => g.estado === "sin_comparar")).toBe(true);

    const madridSinBaremo = calcularMatch(
      registros,
      { nota: 8, origen: "bachillerato", grado: "superior", comunidades: ["madrid"] },
      null,
    );
    expect(madridSinBaremo.comparables.length).toBeGreaterThan(50);
    expect(
      madridSinBaremo.comparables.every((g) =>
        g.opciones.every((o) => o.evaluacion.modo === "rango"),
      ),
    ).toBe(true);

    const madridConBaremo = calcularMatch(
      registros,
      {
        nota: 8,
        origen: "bachillerato",
        grado: "superior",
        comunidades: ["madrid"],
        baremos: { madrid: 18 },
      },
      null,
    );
    expect(
      madridConBaremo.comparables.every((g) => g.opciones.every((o) => o.evaluacion.modo === "exacto")),
    ).toBe(true);

    const balearesMedio = calcularMatch(
      registros,
      { nota: 8, origen: "eso", grado: "medio", comunidades: ["baleares"] },
      null,
    );
    expect(balearesMedio.comparables.length).toBeGreaterThan(20);
    expect(balearesMedio.pendientes).toHaveLength(0);
  });
});
