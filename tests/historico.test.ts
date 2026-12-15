import { describe, expect, it } from "vitest";

import {
  getComunidadesConHistorico,
  getHistoricoComunidad,
  getPayloadHistoricoComunidad,
  getRegistrosComunidad,
  leerHistoricoComunidad,
} from "@/data/repository";
import {
  analizarHistorico,
  claveSerie,
  getTendencia,
  resolverHistorico,
} from "@/lib/historico";
import { comprimirHistorico, descomprimirHistorico } from "@/lib/historico-payload";
import { comprimirRegistros, descomprimirRegistros } from "@/lib/payload";
import {
  DatasetHistoricoSchema,
  HistoricoItemSchema,
  RegistroAdmisionSchema,
  type DatasetHistorico,
  type HistoricoItem,
  type RegistroAdmision,
  type RegistroFP,
  type SerieHistorica,
} from "@/types/fp";

function registroBase(overrides: Partial<RegistroAdmision> = {}): RegistroAdmision {
  return {
    comunidadId: "ceuta",
    provincia: "Ceuta",
    localidad: "Ceuta",
    centro: {
      nombre: "CIFP Nº1 de Ceuta",
      codigoCentro: "EDU-D5D77AC",
      titularidad: "publico",
    },
    ciclo: {
      nombre: "Administración y Finanzas",
      codigoCiclo: "EDU-640194B",
      grado: "superior",
      familiaProfesional: "Administración y Gestión",
      modalidad: "presencial",
      turno: "manana",
    },
    admision: {
      curso: "2025-2026",
      adjudicacion: "Adjudicación publicada",
      viaAcceso: "Bachillerato",
      notaCorte: 18.81,
      escalaMaxima: 22,
      estado: "con_corte",
      fuente: {
        nombre: "Portal oficial de prueba",
        url: "https://example.com/ceuta",
        fechaActualizacion: "2026-12-15",
      },
    },
    ...overrides,
  };
}

function comoFP(registro: RegistroAdmision, id = "r-test", isSampleData = false): RegistroFP {
  return { ...registro, id, isSampleData };
}

function serie(overrides: Partial<SerieHistorica> = {}): SerieHistorica {
  return {
    id: "s-1",
    centroCodigo: "EDU-D5D77AC",
    cicloCodigo: "EDU-640194B",
    modalidad: "presencial",
    turno: "manana",
    viaAcceso: "Bachillerato",
    adjudicacion: "Adjudicación publicada",
    granularidad: "via",
    puntos: [
      { curso: "2023-2024", notaCorte: 17.5, escalaMaxima: 22, estado: "con_corte" },
      { curso: "2024-2025", notaCorte: 18.2, escalaMaxima: 22, estado: "con_corte" },
      { curso: "2025-2026", notaCorte: 18.81, escalaMaxima: 22, estado: "con_corte" },
    ],
    ...overrides,
  };
}

function dataset(series: SerieHistorica[], isSampleData = false): DatasetHistorico {
  return {
    schemaVersion: 1,
    comunidadId: "ceuta",
    isSampleData,
    series,
  };
}

describe("esquema de histórico", () => {
  it("acepta puntos con escala propia y estados no numéricos", () => {
    expect(
      HistoricoItemSchema.safeParse({
        curso: "2024-2025",
        notaCorte: 15.2,
        escalaMaxima: 17,
        estado: "con_corte",
      }).success,
    ).toBe(true);
    expect(
      HistoricoItemSchema.safeParse({
        curso: "2023-2024",
        notaCorte: null,
        escalaMaxima: 10,
        estado: "sin_solicitudes",
      }).success,
    ).toBe(true);
  });

  it("valida el histórico heredado del registro contra la escala de cada punto", () => {
    const conEscalaPropia = registroBase({
      admision: {
        ...registroBase().admision,
        escalaMaxima: 10,
        notaCorte: 8,
        historico: [
          { curso: "2024-2025", notaCorte: 15.2, escalaMaxima: 17, estado: "con_corte" },
        ],
      },
    });
    expect(RegistroAdmisionSchema.safeParse(conEscalaPropia).success).toBe(true);

    const superaEscalaPunto = registroBase({
      admision: {
        ...registroBase().admision,
        escalaMaxima: 10,
        notaCorte: 8,
        historico: [
          { curso: "2024-2025", notaCorte: 12, escalaMaxima: 10, estado: "con_corte" },
        ],
      },
    });
    expect(RegistroAdmisionSchema.safeParse(superaEscalaPunto).success).toBe(false);

    const estadoIncoherente = registroBase({
      admision: {
        ...registroBase().admision,
        historico: [
          { curso: "2024-2025", notaCorte: 12, escalaMaxima: 22, estado: "sin_solicitudes" },
        ],
      },
    });
    expect(RegistroAdmisionSchema.safeParse(estadoIncoherente).success).toBe(false);
  });

  it("rechaza series con cursos duplicados, notas fuera de escala o identidad repetida", () => {
    const duplicado = DatasetHistoricoSchema.safeParse(
      dataset([
        serie({
          puntos: [
            { curso: "2024-2025", notaCorte: 18, escalaMaxima: 22, estado: "con_corte" },
            { curso: "2024-2025", notaCorte: 18.5, escalaMaxima: 22, estado: "con_corte" },
          ],
        }),
      ]),
    );
    expect(duplicado.success).toBe(false);

    const fueraEscala = DatasetHistoricoSchema.safeParse(
      dataset([
        serie({
          puntos: [{ curso: "2024-2025", notaCorte: 25, escalaMaxima: 22, estado: "con_corte" }],
        }),
      ]),
    );
    expect(fueraEscala.success).toBe(false);

    const mismaClave = DatasetHistoricoSchema.safeParse(
      dataset([serie({ id: "s-1" }), serie({ id: "s-2" })]),
    );
    expect(mismaClave.success).toBe(false);
  });

  it("carga y valida el histórico de ejemplo de Ceuta sin inventar datos reales", () => {
    const archivo = leerHistoricoComunidad("ceuta");
    expect(archivo.estado).toBe("ok");
    if (archivo.estado !== "ok") return;
    expect(archivo.data.isSampleData).toBe(true);
    expect(archivo.data.series.length).toBeGreaterThanOrEqual(2);
    expect(getComunidadesConHistorico()).toContain("ceuta");
    expect(leerHistoricoComunidad("madrid").estado).toBe("inexistente");
    expect(getHistoricoComunidad("madrid")).toBeNull();
  });

  it("el histórico de ejemplo enlaza con registros actuales reales de Ceuta", () => {
    const historico = getHistoricoComunidad("ceuta");
    expect(historico).not.toBeNull();
    const registros = getRegistrosComunidad("ceuta");
    const admin = registros.find(
      (r) =>
        r.centro.codigoCentro === "EDU-D5D77AC" &&
        r.ciclo.codigoCiclo === "EDU-640194B" &&
        r.admision.viaAcceso === "Bachillerato",
    );
    expect(admin).toBeDefined();
    const resuelto = resolverHistorico(admin!, historico);
    expect(resuelto).not.toBeNull();
    expect(resuelto?.isSampleData).toBe(true);
    expect(resuelto?.puntos.length).toBe(4);

    const gestion = registros.find(
      (r) => r.ciclo.codigoCiclo === "EDU-02A63DF" && r.admision.viaAcceso === "ESO",
    );
    const resueltoGestion = resolverHistorico(gestion!, historico);
    const analisis = analizarHistorico(resueltoGestion?.puntos, gestion!.admision.escalaMaxima);
    expect(analisis.numericos.length).toBe(2);
    expect(analisis.variacion?.delta).toBe(-0.3);
    expect(analisis.tendencia).toBeNull();
  });
});

describe("análisis histórico", () => {
  it("ordena por curso y exige 2 puntos consecutivos de la misma escala para variación", () => {
    const puntos: HistoricoItem[] = [
      { curso: "2025-2026", notaCorte: 8.4, escalaMaxima: 10, estado: "con_corte" },
      { curso: "2024-2025", notaCorte: 8.1, escalaMaxima: 10, estado: "con_corte" },
    ];
    const analisis = analizarHistorico(puntos);
    expect(analisis.puntos.map((p) => p.curso)).toEqual(["2024-2025", "2025-2026"]);
    expect(analisis.variacion?.delta).toBe(0.3);
    expect(analisis.variacion?.cursoAnterior).toBe("2024-2025");
    expect(analisis.tendencia).toBeNull();
    expect(analisis.minimoParaLinea).toBe(true);
    expect(analisis.minimoParaTendencia).toBe(false);
    expect(getTendencia(puntos)?.delta).toBe(0.3);
  });

  it("con un solo punto no dibuja línea ni calcula variación", () => {
    const analisis = analizarHistorico([
      { curso: "2025-2026", notaCorte: 8.4, escalaMaxima: 10 },
    ]);
    expect(analisis.numericos).toHaveLength(1);
    expect(analisis.minimoParaLinea).toBe(false);
    expect(analisis.variacion).toBeNull();
    expect(analisis.tendencia).toBeNull();
  });

  it("exige 3 cursos consecutivos en la misma escala para hablar de tendencia", () => {
    const tres = analizarHistorico([
      { curso: "2022-2023", notaCorte: 7.8, escalaMaxima: 10 },
      { curso: "2023-2024", notaCorte: 8.1, escalaMaxima: 10 },
      { curso: "2024-2025", notaCorte: 8.4, escalaMaxima: 10 },
    ]);
    expect(tres.tendencia).toEqual({
      direccion: "sube",
      delta: 0.3,
      cursos: 3,
      escalaMaxima: 10,
    });

    const cuatro = analizarHistorico(
      serie().puntos.map((p) => ({ ...p, notaCorte: 18, escalaMaxima: 22 })),
    );
    expect(cuatro.tendencia?.cursos).toBe(3);
  });

  it("no conecta cursos con huecos ni calcula variación entre cursos no consecutivos", () => {
    const analisis = analizarHistorico([
      { curso: "2022-2023", notaCorte: 8.0, escalaMaxima: 10 },
      { curso: "2024-2025", notaCorte: 8.6, escalaMaxima: 10 },
    ]);
    expect(analisis.tramos).toHaveLength(2);
    expect(analisis.huecos).toEqual([
      { cursoAnterior: "2022-2023", curso: "2024-2025", aniosSaltados: 1 },
    ]);
    expect(analisis.variacion).toBeNull();
    expect(analisis.minimoParaLinea).toBe(false);
  });

  it("rompe la serie cuando cambia la escala y avisa del cambio", () => {
    const analisis = analizarHistorico([
      { curso: "2023-2024", notaCorte: 9.1, escalaMaxima: 10 },
      { curso: "2024-2025", notaCorte: 15.2, escalaMaxima: 17 },
      { curso: "2025-2026", notaCorte: 15.6, escalaMaxima: 17 },
    ]);
    expect(analisis.normalizado).toBe(true);
    expect(analisis.escalaUnica).toBeNull();
    expect(analisis.tramos).toHaveLength(2);
    expect(analisis.tramos[0]?.puntos).toHaveLength(1);
    expect(analisis.tramos[1]?.puntos).toHaveLength(2);
    expect(analisis.cambiosEscala).toEqual([
      { cursoAnterior: "2023-2024", escalaAnterior: 10, curso: "2024-2025", escala: 17 },
    ]);
    // La variación solo usa el último tramo, en la misma escala (17).
    expect(analisis.variacion?.delta).toBe(0.4);
    expect(analisis.variacion?.escalaMaxima).toBe(17);
    expect(analisis.tendencia).toBeNull();
  });

  it("conserva puntos no numéricos sin convertirlos en notas ni romper la serie con ceros", () => {
    const analisis = analizarHistorico([
      { curso: "2023-2024", notaCorte: null, escalaMaxima: 10, estado: "sin_corte_vacantes" },
      { curso: "2024-2025", notaCorte: 8.2, escalaMaxima: 10, estado: "con_corte" },
      { curso: "2025-2026", notaCorte: 8.5, escalaMaxima: 10, estado: "con_corte" },
    ]);
    expect(analisis.puntos).toHaveLength(3);
    expect(analisis.numericos).toHaveLength(2);
    expect(analisis.puntos[0]?.notaCorte).toBeNull();
    expect(analisis.puntos[0]?.estado).toBe("sin_corte_vacantes");
    expect(analisis.variacion?.delta).toBe(0.3);
  });
});

describe("resolución de serie por registro", () => {
  it("prefiere la serie de la misma vía y no mezcla centros ni vías distintas", () => {
    const base = dataset([
      serie({
        id: "via",
        granularidad: "via",
        puntos: [{ curso: "2024-2025", notaCorte: 18.2, escalaMaxima: 22 }],
      }),
      serie({
        id: "centro-ciclo-turno",
        granularidad: "centro-ciclo-turno",
        viaAcceso: null,
        adjudicacion: null,
        puntos: [{ curso: "2024-2025", notaCorte: 17.9, escalaMaxima: 22 }],
      }),
    ]);
    const registro = comoFP(registroBase());
    expect(resolverHistorico(registro, base)?.id).toBe("via");

    const otraVia = comoFP(
      registroBase({
        admision: { ...registroBase().admision, viaAcceso: "ESO" },
      }),
    );
    const resueltoOtraVia = resolverHistorico(otraVia, base);
    expect(resueltoOtraVia?.id).toBe("centro-ciclo-turno");
    expect(resueltoOtraVia?.granularidad).toBe("centro-ciclo-turno");

    const otroCentro = comoFP(
      registroBase({
        centro: { ...registroBase().centro, codigoCentro: "EDU-OTRO" },
      }),
    );
    expect(resolverHistorico(otroCentro, base)).toBeNull();
  });

  it("cae al histórico heredado del registro si no hay sidecar", () => {
    const legado = registroBase({
      admision: {
        ...registroBase().admision,
        historico: [{ curso: "2024-2025", notaCorte: 18.2, escalaMaxima: 22 }],
      },
    });
    const fp = comoFP(legado);
    const resuelto = resolverHistorico(fp, dataset([]));
    expect(resuelto?.puntos).toHaveLength(2);
    expect(resuelto?.puntos.map((p) => p.curso)).toEqual(["2024-2025", "2025-2026"]);
    expect(resuelto?.granularidad).toBe("via");
  });

  it("añade el curso actual del registro a la serie de la misma vía sin duplicarlo", () => {
    const legado = registroBase({
      admision: {
        ...registroBase().admision,
        curso: "2025-2026",
        historico: [{ curso: "2024-2025", notaCorte: 18.2, escalaMaxima: 22 }],
      },
    });
    const resuelto = resolverHistorico(comoFP(legado), dataset([]));
    expect(resuelto?.puntos.map((p) => p.curso)).toEqual(["2024-2025", "2025-2026"]);
    expect(resuelto?.puntos[1]).toMatchObject({
      notaCorte: 18.81,
      escalaMaxima: 22,
      estado: "con_corte",
    });
  });

  it("no mezcla el curso actual en series agregadas de granularidad inferior", () => {
    const base = dataset([
      serie({
        id: "centro-ciclo-turno",
        granularidad: "centro-ciclo-turno",
        viaAcceso: null,
        adjudicacion: null,
        puntos: [{ curso: "2024-2025", notaCorte: 17.9, escalaMaxima: 22 }],
      }),
    ]);
    const resuelto = resolverHistorico(comoFP(registroBase()), base);
    expect(resuelto?.puntos.map((p) => p.curso)).toEqual(["2024-2025"]);
  });

  it("la clave de serie ignora el curso y normaliza acentos y mayúsculas", () => {
    const a = claveSerie({
      centroCodigo: "EDU-D5D77AC",
      cicloCodigo: "EDU-640194B",
      modalidad: "presencial",
      turno: "manana",
      viaAcceso: "Bachillerato",
      adjudicacion: "Adjudicación publicada",
    });
    const b = claveSerie({
      centroCodigo: "edu-d5d77ac",
      cicloCodigo: "edu-640194b",
      modalidad: "presencial",
      turno: "manana",
      viaAcceso: "bachillerato",
      adjudicacion: "adjudicacion publicada",
    });
    expect(a).toBe(b);
  });
});

describe("históricos oficiales reales", () => {
  it("carga Baleares como datos reales, con solo el curso anterior y sin mezclar el ejemplo", () => {
    const historico = getHistoricoComunidad("baleares");
    expect(historico).not.toBeNull();
    expect(historico?.isSampleData).toBe(false);
    expect(historico!.series.length).toBeGreaterThan(300);
    expect(historico!.series.every((s) => s.granularidad === "via")).toBe(true);
    expect(
      historico!.series.every(
        (s) =>
          s.puntos.length === 1 &&
          s.puntos[0]?.curso === "2024-2025" &&
          s.puntos[0]?.escalaMaxima === 10 &&
          ["con_corte", "sin_solicitudes"].includes(s.puntos[0]?.estado ?? ""),
      ),
    ).toBe(true);
    expect(
      historico!.series.every((s) => s.puntos.every((p) => p.fuente?.url.includes("caib.es"))),
    ).toBe(true);

    const registros = getRegistrosComunidad("baleares");
    const conSerie = registros.filter((r) => {
      const resuelto = resolverHistorico(r, historico);
      return resuelto && !resuelto.isSampleData && resuelto.granularidad === "via";
    });
    expect(conSerie.length).toBeGreaterThan(300);
    const ejemplo = conSerie.find((r) =>
      resolverHistorico(r, historico)?.puntos.some((p) => p.notaCorte !== null),
    );
    const resuelto = resolverHistorico(ejemplo!, historico);
    expect(resuelto?.isSampleData).toBe(false);
    // El punto 2025-2026 lo aporta el registro actual, no el archivo histórico.
    expect(resuelto?.puntos.map((p) => p.curso)).toEqual(["2024-2025", "2025-2026"]);
    expect(resuelto?.puntos[1]?.fuente?.url).toContain("caib.es");
  });

  it("carga Cantabria con varios cursos reales y no rellena el hueco de 2023-2024", () => {
    const historico = getHistoricoComunidad("cantabria");
    expect(historico).not.toBeNull();
    expect(historico?.isSampleData).toBe(false);
    expect(historico!.series.length).toBeGreaterThan(200);
    const cursos = new Set(
      historico!.series.flatMap((s) => s.puntos.map((p) => p.curso)),
    );
    expect(cursos.has("2021-2022")).toBe(true);
    expect(cursos.has("2022-2023")).toBe(true);
    expect(cursos.has("2024-2025")).toBe(true);
    // 2023-24 solo se publicó en intervalos, no como nota exacta: no se inventa.
    expect(cursos.has("2023-2024")).toBe(false);
    expect(
      historico!.series.every((s) => s.puntos.every((p) => p.escalaMaxima === 10)),
    ).toBe(true);

    const registros = getRegistrosComunidad("cantabria");
    const conVariosCursos = registros.filter(
      (r) => (resolverHistorico(r, historico)?.puntos.length ?? 0) >= 3,
    );
    expect(conVariosCursos.length).toBeGreaterThan(150);
    const conHueco = conVariosCursos.find((r) => {
      const resuelto = resolverHistorico(r, historico);
      if (!resuelto) return false;
      const analisis = analizarHistorico(resuelto.puntos, r.admision.escalaMaxima);
      return analisis.huecos.length > 0 && resuelto.puntos.some((p) => p.curso === "2024-2025");
    });
    expect(conHueco).toBeDefined();
    const analisis = analizarHistorico(
      resolverHistorico(conHueco!, historico)!.puntos,
      conHueco!.admision.escalaMaxima,
    );
    expect(analisis.huecos.some((h) => h.cursoAnterior === "2022-2023" && h.curso === "2024-2025")).toBe(true);
    // No se conecta 2024-25 con 2022-23: son tramos distintos.
    expect(analisis.tramos.length).toBeGreaterThanOrEqual(2);
  });

  it("los históricos reales y el ejemplo de Ceuta conviven sin mezclarse", () => {
    const comunidades = getComunidadesConHistorico();
    expect(comunidades).toEqual(expect.arrayContaining(["baleares", "cantabria", "ceuta"]));
    expect(getHistoricoComunidad("ceuta")?.isSampleData).toBe(true);
    for (const slug of ["baleares", "cantabria"] as const) {
      const dataset = getHistoricoComunidad(slug)!;
      const payload = getPayloadHistoricoComunidad(slug)!;
      expect(payload.v).toBe(1);
      expect(payload.isSampleData).toBe(false);
      expect(descomprimirHistorico(payload).series.length).toBe(dataset.series.length);
    }
  });
});

describe("payload histórico compacto", () => {
  it("comprime y reconstruye el histórico de ejemplo conservando puntos y escalas", () => {
    const original = getHistoricoComunidad("ceuta")!;
    const payload = getPayloadHistoricoComunidad("ceuta")!;
    expect(payload.v).toBe(1);
    expect(payload.comunidadId).toBe("ceuta");
    expect(payload.isSampleData).toBe(true);
    expect(JSON.stringify(payload).length).toBeLessThan(JSON.stringify(original).length);

    const reconstruido = descomprimirHistorico(payload);
    expect(reconstruido.series).toHaveLength(original.series.length);
    expect(reconstruido.isSampleData).toBe(true);
    const primera = reconstruido.series[0]!;
    expect(primera.centroCodigo).toBe(original.series[0]!.centroCodigo);
    expect(primera.cicloCodigo).toBe(original.series[0]!.cicloCodigo);
    expect(primera.viaAcceso).toBe(original.series[0]!.viaAcceso);
    expect(primera.granularidad).toBe("via");
    expect(primera.puntos).toEqual(original.series[0]!.puntos);
    expect(reconstruido.series[1]!.puntos[0]).toMatchObject({
      curso: "2023-2024",
      notaCorte: null,
      estado: "sin_corte_vacantes",
    });
  });

  it("conserva fuentes por punto, nulls y escalas distintas tras comprimir", () => {
    const original = dataset(
      [
        serie({
          id: "mixta",
          puntos: [
            {
              curso: "2023-2024",
              notaCorte: 9.1,
              escalaMaxima: 10,
              estado: "con_corte",
              fuente: {
                nombre: "Fuente A",
                url: "https://example.com/a",
                fechaActualizacion: "2024-09-01",
              },
            },
            {
              curso: "2024-2025",
              notaCorte: 15.2,
              escalaMaxima: 17,
              estado: "con_corte",
              fuente: {
                nombre: "Fuente B",
                url: "https://example.com/b",
                fechaActualizacion: "2025-09-01",
              },
            },
            {
              curso: "2025-2026",
              notaCorte: null,
              escalaMaxima: 17,
              estado: "sin_solicitudes",
            },
          ],
        }),
        serie({
          id: "sin-centro",
          centroCodigo: null,
          granularidad: "ciclo",
          viaAcceso: null,
          adjudicacion: null,
          puntos: [{ curso: "2024-2025", notaCorte: 8, escalaMaxima: 10 }],
        }),
      ],
      true,
    );
    const payload = comprimirHistorico(original);
    const reconstruido = descomprimirHistorico(payload);
    expect(reconstruido.series[0]!.puntos).toEqual(original.series[0]!.puntos);
    expect(reconstruido.series[1]!.centroCodigo).toBeNull();
    expect(reconstruido.series[1]!.viaAcceso).toBeNull();
    expect(reconstruido.series[1]!.adjudicacion).toBeNull();
    expect(reconstruido.series[1]!.granularidad).toBe("ciclo");
    expect(reconstruido.isSampleData).toBe(true);
  });

  it("el payload de registros v2 sigue siendo compatible con históricos enriquecidos", () => {
    const registro = comoFP(
      registroBase({
        admision: {
          ...registroBase().admision,
          historico: [
            { curso: "2024-2025", notaCorte: 18.2, escalaMaxima: 22, estado: "con_corte" },
          ],
        },
      }),
    );
    const payload = comprimirRegistros([registro]);
    expect(payload.v).toBe(2);
    const [reconstruido] = descomprimirRegistros(payload, "ceuta", false);
    expect(reconstruido?.admision.historico).toEqual(registro.admision.historico);
  });
});
