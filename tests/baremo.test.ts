import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  COMUNIDADES_BAREMO_PENDIENTES,
  getComunidadesConBaremo,
  getCursosBaremo,
  getReglaBaremo,
  getReglasBaremo,
} from "@/data/baremo-repository";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import {
  anioSolicitudDeCurso,
  evaluarBaremo,
  gradoPorDefecto,
  gradosDisponibles,
  maximoVia,
  opcionesAnio,
  tramoParaAnio,
} from "@/lib/baremo/motor";
import {
  construirQueryBaremo,
  construirUrlComunidadConNota,
  construirUrlDondeMeDaLaNota,
  leerEstadoBaremo,
} from "@/lib/baremo/url";
import { ReglaBaremoSchema } from "@/types/baremo";
import type { GradoBaremo, ReglaBaremo, ValoresBaremo } from "@/types/baremo-base";

const CURSO = "2026-2027";
const COMUNIDADES_FASE_1 = [
  "madrid",
  "cataluna",
  "castilla-y-leon",
  "castilla-la-mancha",
  "la-rioja",
  "ceuta",
  "melilla",
];

function regla(comunidadId: string): ReglaBaremo {
  const encontrada = getReglaBaremo(comunidadId, CURSO);
  if (!encontrada) throw new Error(`Falta la regla de ${comunidadId}`);
  return encontrada;
}

function evaluar(
  comunidadId: string,
  grado: GradoBaremo,
  viaId: string,
  valores: ValoresBaremo,
) {
  return evaluarBaremo(regla(comunidadId), grado, viaId, valores);
}

function totalOk(
  comunidadId: string,
  grado: GradoBaremo,
  viaId: string,
  valores: ValoresBaremo,
): number {
  const resultado = evaluar(comunidadId, grado, viaId, valores);
  expect(resultado.estado, JSON.stringify(resultado.errores)).toBe("ok");
  return resultado.total;
}

describe("reglas de baremo: carga y esquema", () => {
  it("carga las siete comunidades de la fase 1 para el curso 2026-2027", () => {
    expect(getCursosBaremo()).toContain(CURSO);
    const cargadas = getComunidadesConBaremo(CURSO).map((c) => c.id);
    expect(cargadas.sort()).toEqual([...COMUNIDADES_FASE_1].sort());
    for (const id of cargadas) {
      expect(COMUNIDADES_BAREMO_PENDIENTES[id]).toBeUndefined();
    }
  });

  it("todos los JSON de data/baremo validan con Zod y citan normativa oficial", () => {
    const archivos = fs
      .readdirSync(path.join(process.cwd(), "data", "baremo", CURSO))
      .filter((nombre) => nombre.endsWith(".json"));
    expect(archivos).toHaveLength(7);

    for (const archivo of archivos) {
      const json: unknown = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), "data", "baremo", CURSO, archivo), "utf8"),
      );
      const parseo = ReglaBaremoSchema.safeParse(json);
      expect(parseo.success, `${archivo}: ${parseo.success ? "" : parseo.error.message}`).toBe(true);
      if (!parseo.success) continue;
      expect(parseo.data.estado).toBe("verificado");
      expect(parseo.data.normativa.length).toBeGreaterThan(0);
      expect(parseo.data.normativa.every((fuente) => fuente.url.startsWith("https://"))).toBe(true);
      expect(parseo.data.fechaVerificacion).toBe("2026-12-15");
    }
  });

  it("rechaza reglas sin normativa, sin grados o con componentes incoherentes", () => {
    const base = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "data", "baremo", CURSO, "madrid.json"), "utf8"),
    ) as Record<string, unknown>;
    expect(ReglaBaremoSchema.safeParse({ ...base, normativa: [] }).success).toBe(false);
    expect(ReglaBaremoSchema.safeParse({ ...base, grados: {} }).success).toBe(false);
    expect(ReglaBaremoSchema.safeParse({ ...base, id: "otra-2026-2027" }).success).toBe(false);
  });

  it("no publica reglas en estado distinto de verificado", () => {
    for (const r of getReglasBaremo(CURSO)) {
      expect(r.estado).toBe("verificado");
    }
  });

  it("cada grado declara su escala y todas sus vías tienen al menos un componente", () => {
    for (const r of getReglasBaremo(CURSO)) {
      for (const grado of gradosDisponibles(r)) {
        const rg = r.grados[grado]!;
        expect(rg.escalaMaxima).toBeGreaterThanOrEqual(10);
        expect(rg.vias.length).toBeGreaterThan(0);
        for (const via of rg.vias) {
          expect(via.componentes.length).toBeGreaterThan(0);
          expect(maximoVia(via)).toBeLessThanOrEqual(rg.escalaMaxima + 0.001);
        }
      }
    }
  });
});

describe("Madrid", () => {
  it("Grado Medio: suma nota media, año, Madrid, Técnico Básico e idioma", () => {
    expect(
      totalOk("madrid", "medio", "via-a", {
        notaMedia: "8,42",
        anio: "2026",
        madrid: "si",
        tecnicoBasico: "si",
        bilingue: "no",
      }),
    ).toBe(21.42);
    expect(
      totalOk("madrid", "medio", "via-a", {
        notaMedia: "8,42",
        anio: "2026",
        madrid: "si",
        tecnicoBasico: "si",
        bilingue: "c2",
      }),
    ).toBe(26.42);
    const resultado = evaluar("madrid", "medio", "via-a", {
      notaMedia: "10",
      anio: "2026",
      madrid: "si",
      tecnicoBasico: "si",
      bilingue: "c2",
    });
    expect(resultado.total).toBe(28);
    expect(resultado.pasos).toHaveLength(5);
    expect(resultado.maximoVia).toBe(28);
  });

  it("Grado Medio: el año puntúa 5, 4 o 2 (no por cada año)", () => {
    const base = { notaMedia: "6", madrid: "no", tecnicoBasico: "no", bilingue: "no" };
    expect(totalOk("madrid", "medio", "via-a", { ...base, anio: "2026" })).toBe(11);
    expect(totalOk("madrid", "medio", "via-a", { ...base, anio: "2025" })).toBe(10);
    expect(totalOk("madrid", "medio", "via-a", { ...base, anio: "2024" })).toBe(8);
    expect(totalOk("madrid", "medio", "via-a", { ...base, anio: "2021" })).toBe(8);
  });

  it("Grado Superior: 3 puntos por una sola vinculación y 2/4/5 por idioma", () => {
    const valores = {
      notaMedia: "8,00",
      anio: "2025",
      madrid: "no",
      vinculo: "modalidad",
      bilingue: "b2",
    };
    const resultado = evaluar("madrid", "superior", "via-a-b-c", valores);
    expect(resultado.estado).toBe("ok");
    expect(resultado.total).toBe(17);
    expect(resultado.pasos).toHaveLength(5);
    expect(
      totalOk("madrid", "superior", "via-a-b-c", {
        notaMedia: "10",
        anio: "2026",
        madrid: "si",
        vinculo: "tecnico",
        bilingue: "c2",
      }),
    ).toBe(28);
  });

  it("Grado Básico: no usa nota media; curso de ESO y edad (máx. 16)", () => {
    expect(totalOk("madrid", "basico", "gb", { cursoEso: "3eso", edad: "16-1" })).toBe(14);
    expect(totalOk("madrid", "basico", "gb", { cursoEso: "2eso", edad: "17-1" })).toBe(11);
    expect(totalOk("madrid", "basico", "gb", { cursoEso: "3eso", edad: "17-1" })).toBe(16);
  });
});

describe("Cataluña", () => {
  it("Grado Medio: la nota de acceso es la media sobre 10 sin puntos extra", () => {
    const resultado = evaluar("cataluna", "medio", "eso", { notaMedia: "8,35" });
    expect(resultado.estado).toBe("ok");
    expect(resultado.total).toBe(8.35);
    expect(resultado.escalaMaxima).toBe(10);
    expect(resultado.pasos).toHaveLength(1);
  });

  it("Grado Superior: multiplica por 1,7 solo si la modalidad o familia es preferente", () => {
    expect(
      totalOk("cataluna", "superior", "bachillerato", { notaMedia: "6,50", preferente: "si" }),
    ).toBe(11.05);
    expect(
      totalOk("cataluna", "superior", "bachillerato", { notaMedia: "6,50", preferente: "no" }),
    ).toBe(6.5);
    expect(
      totalOk("cataluna", "superior", "tecnico-gm", { notaMedia: "7,25", preferente: "si" }),
    ).toBe(12.33);
    const resultado = evaluar("cataluna", "superior", "bachillerato", {
      notaMedia: "10",
      preferente: "si",
    });
    expect(resultado.total).toBe(17);
    expect(resultado.maximoVia).toBe(17);
    expect(resultado.escalaMaxima).toBe(17);
  });

  it("Grado Superior: prueba y Técnico Superior no aplican el multiplicador", () => {
    expect(totalOk("cataluna", "superior", "prueba", { notaMedia: "7,40" })).toBe(7.4);
    expect(totalOk("cataluna", "superior", "tecnico-superior", { notaMedia: "8,10" })).toBe(8.1);
  });
});

describe("La Rioja", () => {
  it("Grado Medio: año (70/60/50/40) + nota; vías de prueba y técnico", () => {
    const base = { notaMedia: "8" };
    expect(totalOk("la-rioja", "medio", "eso-basico", { ...base, anio: "2026" })).toBe(78);
    expect(totalOk("la-rioja", "medio", "eso-basico", { ...base, anio: "2025" })).toBe(68);
    expect(totalOk("la-rioja", "medio", "eso-basico", { ...base, anio: "2024" })).toBe(58);
    expect(totalOk("la-rioja", "medio", "eso-basico", { ...base, anio: "2023" })).toBe(48);
    expect(totalOk("la-rioja", "medio", "eso-basico", { ...base, anio: "2019" })).toBe(48);
    expect(totalOk("la-rioja", "medio", "prueba-gm", { notaMedia: "7,5" })).toBe(37.5);
    expect(totalOk("la-rioja", "medio", "prueba-gs", { notaMedia: "7,5" })).toBe(27.5);
    expect(totalOk("la-rioja", "medio", "pau25", { notaMedia: "7,5" })).toBe(17.5);
    const tecnico = evaluar("la-rioja", "medio", "tecnico", { notaMedia: "8" });
    expect(tecnico.total).toBe(8);
    expect(tecnico.maximoVia).toBe(10);
    expect(tecnico.avisos.join(" ")).toContain("máximo alcanzable es 10,00");
  });

  it("Grado Superior: año (60/50/40/30) + nota; vías de prueba y Técnico Superior", () => {
    const base = { notaMedia: "8" };
    expect(totalOk("la-rioja", "superior", "bachiller-tecnico", { ...base, anio: "2026" })).toBe(68);
    expect(totalOk("la-rioja", "superior", "bachiller-tecnico", { ...base, anio: "2025" })).toBe(58);
    expect(totalOk("la-rioja", "superior", "bachiller-tecnico", { ...base, anio: "2024" })).toBe(48);
    expect(totalOk("la-rioja", "superior", "bachiller-tecnico", { ...base, anio: "2023" })).toBe(38);
    expect(totalOk("la-rioja", "superior", "prueba-gs", { notaMedia: "7" })).toBe(27);
    expect(totalOk("la-rioja", "superior", "pau25", { notaMedia: "7" })).toBe(17);
    expect(totalOk("la-rioja", "superior", "tecnico-superior", { notaMedia: "8,5" })).toBe(8.5);
  });

  it("Grado Básico: bloque único de 80 a 10 + nota (máx. 90)", () => {
    expect(totalOk("la-rioja", "basico", "gb", { perfil: "17-3-rioja", notaMedia: "8,5" })).toBe(88.5);
    expect(totalOk("la-rioja", "basico", "gb", { perfil: "15-2-otra", notaMedia: "8,5" })).toBe(18.5);
    expect(totalOk("la-rioja", "basico", "gb", { perfil: "17-3-rioja", notaMedia: "10" })).toBe(90);
  });
});

describe("Ceuta y Melilla", () => {
  it("Grado Medio: 22 = nota + año (5/3) + ciudad (5) + Técnico Básico (2)", () => {
    for (const comunidad of ["ceuta", "melilla"]) {
      expect(
        totalOk(comunidad, "medio", "via-a", {
          notaMedia: "7,50",
          anio: "2024",
          ciudad: "si",
          tecnicoBasico: "si",
        }),
      ).toBe(19.5);
      expect(
        totalOk(comunidad, "medio", "via-a", {
          notaMedia: "7,50",
          anio: "2023",
          ciudad: "si",
          tecnicoBasico: "si",
        }),
      ).toBe(17.5);
      expect(
        totalOk(comunidad, "medio", "via-a", {
          notaMedia: "7,50",
          anio: "2021",
          ciudad: "no",
          tecnicoBasico: "no",
        }),
      ).toBe(10.5);
      const prueba = evaluar(comunidad, "medio", "via-bc", {
        notaMedia: "7,50",
        anio: "2026",
        ciudad: "si",
      });
      expect(prueba.total).toBe(17.5);
      expect(prueba.maximoVia).toBe(20);
      expect(prueba.avisos.join(" ")).toContain("máximo alcanzable es 20,00");
    }
  });

  it("Grado Superior: 22 = nota + año (5/3) + ciudad (5) + vinculación (2)", () => {
    for (const comunidad of ["ceuta", "melilla"]) {
      expect(
        totalOk(comunidad, "superior", "via-a-b-c", {
          notaMedia: "8",
          anio: "2025",
          ciudad: "si",
          vinculo: "tecnico",
        }),
      ).toBe(20);
      expect(
        totalOk(comunidad, "superior", "via-a-b-c", {
          notaMedia: "8",
          anio: "2022",
          ciudad: "no",
          vinculo: "ninguna",
        }),
      ).toBe(11);
    }
  });
});

describe("Castilla-La Mancha", () => {
  it("Grado Medio y Superior: nota media + 12 en CLM o 2 fuera (escala 22)", () => {
    for (const grado of ["medio", "superior"] as const) {
      expect(
        totalOk("castilla-la-mancha", grado, "titulacion", { notaMedia: "7,10", clm: "si" }),
      ).toBe(19.1);
      expect(
        totalOk("castilla-la-mancha", grado, "titulacion", { notaMedia: "7,10", clm: "no" }),
      ).toBe(9.1);
      expect(
        totalOk("castilla-la-mancha", grado, "prueba", { notaMedia: "6,25", clm: "si" }),
      ).toBe(18.25);
    }
  });

  it("Cursos de Especialización: misma fórmula sobre 22", () => {
    expect(
      totalOk("castilla-la-mancha", "especializacion", "titulacion", {
        notaMedia: "8,25",
        clm: "si",
      }),
    ).toBe(20.25);
    expect(
      totalOk("castilla-la-mancha", "especializacion", "titulacion", {
        notaMedia: "8,25",
        clm: "no",
      }),
    ).toBe(10.25);
  });

  it("bloquea el uso como «Mi nota» en GM/GS por el desajuste de escala de los cortes", () => {
    const r = regla("castilla-la-mancha");
    expect(r.grados.medio?.integracionNota?.permitida).toBe(false);
    expect(r.grados.superior?.integracionNota?.permitida).toBe(false);
    expect(r.grados.medio?.integracionNota?.motivo).toContain("escala 10");
    expect(r.grados.especializacion?.integracionNota).toBeUndefined();
  });
});

describe("Castilla y León", () => {
  it("Grado Medio: ESO (máx. 14) y Técnico Básico con preferencia (máx. 16)", () => {
    expect(
      totalOk("castilla-y-leon", "medio", "eso", {
        notaMedia: "8",
        familiaNumerosa: "si",
        ubicacion: "cyl",
      }),
    ).toBe(12);
    expect(
      totalOk("castilla-y-leon", "medio", "tecnico-basico", {
        notaMedia: "8",
        familiaNumerosa: "si",
        gbPreferente: "si",
        ubicacion: "cyl",
      }),
    ).toBe(14);
    expect(
      totalOk("castilla-y-leon", "medio", "tecnico-basico", {
        notaMedia: "10",
        familiaNumerosa: "si",
        gbPreferente: "si",
        ubicacion: "cyl",
      }),
    ).toBe(16);
    expect(
      totalOk("castilla-y-leon", "medio", "tecnico", {
        notaMedia: "8",
        familiaNumerosa: "no",
        ubicacion: "limitrofe",
      }),
    ).toBe(9);
  });

  it("Grado Superior: Bachillerato o Técnico con modalidad, materia, GM, familia y territorio", () => {
    expect(
      totalOk("castilla-y-leon", "superior", "bachiller-tecnico", {
        notaMedia: "7,25",
        modalidad: "si",
        materia: "si",
        gm: "si",
        familiaNumerosa: "si",
        ubicacion: "cyl",
      }),
    ).toBe(23.25);
    expect(
      totalOk("castilla-y-leon", "superior", "bachiller-tecnico", {
        notaMedia: "7,25",
        modalidad: "no",
        materia: "no",
        gm: "no",
        familiaNumerosa: "no",
        ubicacion: "limitrofe",
      }),
    ).toBe(8.25);
    expect(
      totalOk("castilla-y-leon", "superior", "bachiller-tecnico", {
        notaMedia: "10",
        modalidad: "si",
        materia: "si",
        gm: "si",
        familiaNumerosa: "si",
        ubicacion: "cyl",
      }),
    ).toBe(26);
  });

  it("Grado Superior: vías de prueba y Técnico Superior (máx. 14)", () => {
    const prueba = evaluar("castilla-y-leon", "superior", "prueba", {
      notaMedia: "8",
      familiaNumerosa: "si",
      ubicacion: "limitrofe",
    });
    expect(prueba.total).toBe(11);
    expect(prueba.maximoVia).toBe(14);
    expect(
      totalOk("castilla-y-leon", "superior", "tecnico-superior", {
        notaMedia: "8,5",
        familiaNumerosa: "no",
        ubicacion: "otra",
      }),
    ).toBe(8.5);
  });

  it("Grado Básico no está incluido: no se inventa baremo numérico", () => {
    const r = regla("castilla-y-leon");
    expect(r.grados.basico).toBeUndefined();
    const resultado = evaluarBaremo(r, "basico", null, {});
    expect(resultado.estado).toBe("no_aplicable");
  });
});

describe("motor: estados incompletos, validación y máximos", () => {
  it("devuelve incompleto con la lista de campos que faltan y su máximo de vía", () => {
    const resultado = evaluar("madrid", "superior", "via-a-b-c", { notaMedia: "8" });
    expect(resultado.estado).toBe("incompleto");
    expect(resultado.faltan).toEqual(["anio", "madrid", "vinculo", "bilingue"]);
    expect(resultado.pasos).toHaveLength(1);
    expect(resultado.total).toBe(8);
    expect(resultado.maximoVia).toBe(28);
  });

  it("valida nota fuera de rango, texto no numérico y año futuro", () => {
    const fuera = evaluar("madrid", "superior", "via-a-b-c", { notaMedia: "11" });
    expect(fuera.estado).toBe("incompleto");
    expect(fuera.errores.notaMedia).toContain("entre 0 y 10");

    const texto = evaluar("madrid", "superior", "via-a-b-c", { notaMedia: "ocho" });
    expect(texto.errores.notaMedia).toContain("nota válida");

    const futuro = evaluar("madrid", "superior", "via-a-b-c", { notaMedia: "8", anio: "2027" });
    expect(futuro.errores.anio).toContain("posterior a 2026");
  });

  it("acepta coma decimal y redondea la nota a dos decimales", () => {
    const resultado = evaluar("cataluna", "medio", "eso", { notaMedia: "8,425" });
    expect(resultado.estado).toBe("ok");
    expect(resultado.total).toBe(8.43);
  });

  it("no permite sumar por encima de la escala máxima", () => {
    const r = regla("madrid");
    const grado = r.grados.superior!;
    const alterada: ReglaBaremo = {
      ...r,
      grados: {
        ...r.grados,
        superior: {
          ...grado,
          vias: grado.vias.map((via) => ({
            ...via,
            componentes: via.componentes.map((componente) =>
              componente.tipo === "opcion"
                ? { ...componente, opciones: componente.opciones.map((o) => ({ ...o, puntos: 20 })) }
                : componente,
            ),
          })),
        },
      },
    };
    const resultado = evaluarBaremo(alterada, "superior", "via-a-b-c", {
      notaMedia: "10",
      anio: "2026",
      madrid: "si",
      vinculo: "tecnico",
      bilingue: "c2",
    });
    expect(resultado.total).toBe(28);
    expect(resultado.avisos.join(" ")).toContain("se aplica el máximo");
  });

  it("los máximos de vía coinciden con los anexos oficiales verificados", () => {
    expect(maximoVia(regla("madrid").grados.superior!.vias[0]!)).toBe(28);
    expect(maximoVia(regla("madrid").grados.basico!.vias[0]!)).toBe(16);
    expect(maximoVia(regla("cataluna").grados.superior!.vias[0]!)).toBe(17);
    expect(maximoVia(regla("cataluna").grados.medio!.vias[0]!)).toBe(10);
    expect(maximoVia(regla("la-rioja").grados.medio!.vias[0]!)).toBe(80);
    expect(maximoVia(regla("la-rioja").grados.superior!.vias[0]!)).toBe(70);
    expect(maximoVia(regla("la-rioja").grados.basico!.vias[0]!)).toBe(90);
    expect(maximoVia(regla("ceuta").grados.medio!.vias[0]!)).toBe(22);
    expect(maximoVia(regla("melilla").grados.superior!.vias[0]!)).toBe(22);
    expect(maximoVia(regla("castilla-la-mancha").grados.superior!.vias[0]!)).toBe(22);
    expect(maximoVia(regla("castilla-y-leon").grados.medio!.vias[1]!)).toBe(16);
    expect(maximoVia(regla("castilla-y-leon").grados.superior!.vias[0]!)).toBe(26);
  });

  it("los grados por defecto y el año de solicitud son coherentes con el curso", () => {
    expect(gradoPorDefecto(regla("madrid"))).toBe("superior");
    expect(gradosDisponibles(regla("castilla-la-mancha"))).toEqual([
      "medio",
      "superior",
      "especializacion",
    ]);
    expect(anioSolicitudDeCurso("2026-2027")).toBe(2026);

    const antiguedad = regla("la-rioja").grados.superior!.vias[0]!.componentes.find(
      (c) => c.tipo === "antiguedad",
    );
    expect(antiguedad?.tipo).toBe("antiguedad");
    if (antiguedad?.tipo === "antiguedad") {
      expect(tramoParaAnio(antiguedad, 2026, 2026)?.puntos).toBe(60);
      expect(tramoParaAnio(antiguedad, 2019, 2026)?.puntos).toBe(30);
      expect(tramoParaAnio(antiguedad, 2027, 2026)).toBeNull();
    }
    const opciones = opcionesAnio(2026);
    expect(opciones[0]).toEqual({ valor: "2026", etiqueta: "2026 (mismo año de la solicitud)" });
    expect(opciones[opciones.length - 1]).toEqual({ valor: "2019", etiqueta: "2019 o antes" });
  });
});

describe("URL y contratos de integración", () => {
  it("lee y escribe el estado del formulario en la query string", () => {
    const r = regla("madrid");
    const grado = r.grados.medio!;
    const via = grado.vias[0]!;
    const valores = {
      notaMedia: "8,42",
      anio: "2026",
      madrid: "si",
      tecnicoBasico: "no",
      bilingue: "c1",
    };
    const qs = construirQueryBaremo("medio", grado, via, valores);
    expect(qs).toContain("grado=medio");
    expect(qs).toContain("via=via-a");
    expect(leerEstadoBaremo(`?${qs}`, r)).toEqual({ grado: "medio", viaId: "via-a", valores });
  });

  it("cae a los valores por defecto si la URL trae grado o vía inválidos", () => {
    const r = regla("madrid");
    const estado = leerEstadoBaremo("?grado=inventado&via=no-existe&nota=8", r);
    expect(estado.grado).toBe("superior");
    expect(estado.viaId).toBe("via-a-b-c");
    expect(estado.valores).toEqual({ notaMedia: "8" });
  });

  it("construye las URLs de comunidad y de «¿Dónde me da la nota?»", () => {
    const comunidad = construirUrlComunidadConNota({
      comunidadId: "madrid",
      grado: "superior",
      total: 21.42,
    });
    expect(comunidad).toBe("/comunidades/madrid?grado=superior&nota=21.42&origen=calculadora");

    const donde = new URL(
      construirUrlDondeMeDaLaNota({
        comunidadId: "madrid",
        grado: "superior",
        total: 21.42,
        escala: 28,
        reglaId: "madrid-2026-2027",
        curso: "2026-2027",
      }),
      "https://cortefp.example",
    );
    expect(donde.pathname).toBe("/donde-me-da-la-nota");
    expect(donde.searchParams.get("comunidad")).toBe("madrid");
    expect(donde.searchParams.get("grado")).toBe("superior");
    expect(donde.searchParams.get("nota")).toBe("21.42");
    expect(donde.searchParams.get("escala")).toBe("28");
    expect(donde.searchParams.get("origen")).toBe("calculadora");
    expect(donde.searchParams.get("regla")).toBe("madrid-2026-2027");
  });
});

describe("explicaciones de baremo en las fichas de comunidad", () => {
  it("cada comunidad con regla verificada resume todas sus escalas máximas", () => {
    for (const id of COMUNIDADES_FASE_1) {
      const meta = getCcaaMeta(id);
      expect(meta, `falta metadata de ${id}`).toBeDefined();
      const reglaComunidad = regla(id);
      for (const [grado, datos] of Object.entries(reglaComunidad.grados)) {
        if (!datos) continue;
        expect(datos.resumen, `${id}/${grado} sin resumen`).toBeTruthy();
        expect(
          meta!.sistemaBaremo,
          `${id} no menciona la escala ${datos.escalaMaxima} de ${grado}`,
        ).toContain(String(datos.escalaMaxima));
      }
    }
  });

  it("corrige los componentes y tramos que antes estaban mal explicados", () => {
    const laRioja = getCcaaMeta("la-rioja")!.sistemaBaremo;
    expect(laRioja).toContain("60/50/40/30");
    expect(laRioja).toContain("70/60/50/40");
    expect(laRioja).toContain("bloque");
    expect(laRioja).not.toContain("hasta 60 o 70");

    for (const id of ["ceuta", "melilla"]) {
      const texto = getCcaaMeta(id)!.sistemaBaremo;
      expect(texto).toContain("empadronado");
      expect(texto).toContain("2024, 2025 o 2026");
      expect(texto).not.toMatch(/8 por año/);
    }

    const madrid = getCcaaMeta("madrid")!.sistemaBaremo;
    expect(madrid).toContain("5, 4 o 2");
    expect(madrid).toContain("no suma por cada año");
    expect(madrid).toContain("C2");
    expect(madrid).toContain("23");

    const clm = getCcaaMeta("castilla-la-mancha")!.sistemaBaremo;
    expect(clm).toContain("22 puntos");
    expect(clm).toContain("escala 10");
    expect(clm).toContain("Especialización");
  });
});
