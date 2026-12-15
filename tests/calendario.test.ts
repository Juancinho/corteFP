import { describe, expect, it } from "vitest";

import { CCAA_METADATA } from "@/data/ccaa-metadata";
import {
  getCalendarioComunidad,
  getCalendariosComunidades,
  getResumenCalendario,
  leerCalendarioComunidad,
} from "@/data/calendario";
import {
  cursoDeAdmision,
  cursoDeAdmisionDesdeFecha,
  descripcionEvento,
  diasEntreFechas,
  esCursoAnterior,
  escaparTextoICS,
  etiquetaNiveles,
  faseEsExportable,
  fechaHoraMadrid,
  fechaMadrid,
  formatFechaCalendario,
  formatRangoFases,
  formatRangoFasesLargo,
  generarGoogleCalendarUrl,
  generarICS,
  nombreArchivoICS,
  plegarLineaICS,
  proximoHito,
  situarFase,
  sumarDiasISO,
  type FaseExportable,
} from "@/lib/calendario";
import {
  ArchivoCalendarioCcaaSchema,
  CursoCalendarioSchema,
  FaseCalendarioSchema,
  type FaseCalendario,
} from "@/types/calendario";

function faseValida(overrides: Partial<FaseCalendario> = {}): FaseCalendario {
  return FaseCalendarioSchema.parse({
    id: "2026-2027-solicitud",
    tipo: "solicitud",
    titulo: "Presentación de solicitudes",
    fechaInicio: "2026-06-25",
    fechaFin: "2026-07-02",
    ...overrides,
  });
}

describe("esquema Zod del calendario", () => {
  it("aplica valores por defecto razonables a una fase válida", () => {
    const fase = faseValida();
    expect(fase.colectivo).toBe("General");
    expect(fase.niveles).toEqual([]);
    expect(fase.modalidad).toBeNull();
    expect(fase.proceso).toBe("ordinario");
    expect(fase.precision).toBe("dia_completo");
  });

  it("rechaza un curso con años no consecutivos", () => {
    const resultado = CursoCalendarioSchema.safeParse({
      curso: "2026-2028",
      estadoVerificacion: "verificado",
      fuente: {
        nombre: "Portal oficial de prueba",
        url: "https://example.gob.es/admision",
        fechaVerificacion: "2026-12-15",
      },
      fases: [faseValida()],
    });
    expect(resultado.success).toBe(false);
  });

  it("exige al menos una fase en un curso verificado", () => {
    const resultado = CursoCalendarioSchema.safeParse({
      curso: "2026-2027",
      estadoVerificacion: "verificado",
      fuente: {
        nombre: "Portal oficial de prueba",
        url: "https://example.gob.es/admision",
        fechaVerificacion: "2026-12-15",
      },
      fases: [],
    });
    expect(resultado.success).toBe(false);
  });

  it("prohíbe fechas en un curso pendiente de publicación oficial", () => {
    const resultado = CursoCalendarioSchema.safeParse({
      curso: "2027-2028",
      estadoVerificacion: "pendiente_publicacion_oficial",
      fuente: {
        nombre: "Portal oficial de prueba",
        url: "https://example.gob.es/admision",
        fechaVerificacion: "2026-12-15",
      },
      fases: [faseValida({ id: "2027-2028-solicitud" })],
    });
    expect(resultado.success).toBe(false);
  });

  it("rechaza ids de fase duplicados dentro del archivo", () => {
    const fase = faseValida();
    const resultado = ArchivoCalendarioCcaaSchema.safeParse({
      comunidadId: "madrid",
      cursos: [
        {
          curso: "2026-2027",
          estadoVerificacion: "verificado",
          fuente: {
            nombre: "Portal oficial de prueba",
            url: "https://example.gob.es/admision",
            fechaVerificacion: "2026-12-15",
          },
          fases: [fase],
        },
        {
          curso: "2027-2028",
          estadoVerificacion: "verificado",
          fuente: {
            nombre: "Portal oficial de prueba",
            url: "https://example.gob.es/admision",
            fechaVerificacion: "2026-12-15",
          },
          fases: [fase],
        },
      ],
    });
    expect(resultado.success).toBe(false);
  });

  it("valida coherencia de fechas, horas y precisión", () => {
    expect(
      FaseCalendarioSchema.safeParse({
        ...faseValida(),
        fechaFin: "2026-06-20",
      }).success,
    ).toBe(false);

    expect(FaseCalendarioSchema.safeParse({ ...faseValida(), precision: "abierta" }).success).toBe(
      false,
    );
    expect(
      FaseCalendarioSchema.safeParse({
        ...faseValida(),
        fechaFin: null,
        precision: "abierta",
      }).success,
    ).toBe(true);
    expect(
      FaseCalendarioSchema.safeParse({ ...faseValida(), fechaFin: null }).success,
    ).toBe(false);

    expect(
      FaseCalendarioSchema.safeParse({ ...faseValida(), precision: "con_hora" }).success,
    ).toBe(false);
    expect(
      FaseCalendarioSchema.safeParse({
        ...faseValida(),
        fechaFin: "2026-06-25",
        horaFin: "12:00",
      }).success,
    ).toBe(false);
    expect(
      FaseCalendarioSchema.safeParse({
        ...faseValida(),
        fechaFin: "2026-06-25",
        precision: "con_hora",
        horaFin: "12:00",
      }).success,
    ).toBe(true);
    expect(
      FaseCalendarioSchema.safeParse({
        ...faseValida(),
        fechaFin: "2026-06-25",
        precision: "con_hora",
        horaInicio: "12:00",
        horaFin: "11:00",
      }).success,
    ).toBe(false);
  });

  it("exige redacción de precisión en fechas aproximadas y rechaza horas inválidas", () => {
    expect(
      FaseCalendarioSchema.safeParse({
        ...faseValida(),
        precision: "aproximada",
      }).success,
    ).toBe(false);
    expect(
      FaseCalendarioSchema.safeParse({
        ...faseValida(),
        precision: "aproximada",
        notaPrecision: "Antes del 23 de septiembre",
      }).success,
    ).toBe(true);

    expect(
      FaseCalendarioSchema.safeParse({
        ...faseValida(),
        fechaFin: "2026-06-25",
        precision: "con_hora",
        horaFin: "25:00",
      }).success,
    ).toBe(false);
  });

  it("solo admite URLs https y slugs de fase en minúsculas", () => {
    const datos = {
      comunidadId: "madrid",
      cursos: [
        {
          curso: "2026-2027",
          estadoVerificacion: "verificado",
          fuente: {
            nombre: "Portal oficial de prueba",
            url: "http://example.gob.es/admision",
            fechaVerificacion: "2026-12-15",
          },
          fases: [faseValida()],
        },
      ],
    };
    expect(ArchivoCalendarioCcaaSchema.safeParse(datos).success).toBe(false);
    expect(FaseCalendarioSchema.safeParse({ ...faseValida(), id: "Fase_1" }).success).toBe(false);
  });

  it("rechaza niveles duplicados en una fase", () => {
    expect(
      FaseCalendarioSchema.safeParse({ ...faseValida(), niveles: ["medio", "medio"] }).success,
    ).toBe(false);
  });
});

describe("datos reales del calendario", () => {
  const vistas = getCalendariosComunidades();

  it("carga las 3 comunidades piloto verificadas y deja las demás sin fechas inventadas", () => {
    expect(vistas).toHaveLength(19);
    const conCalendario = vistas.filter((v) => v.tieneCalendario).map((v) => v.id).sort();
    expect(conCalendario).toEqual(["castilla-la-mancha", "castilla-y-leon", "madrid"]);

    const sinArchivo = vistas.filter((v) => !v.tieneCalendario);
    expect(sinArchivo).toHaveLength(16);
    expect(sinArchivo.every((v) => v.cursos.length === 0)).toBe(true);

    const asturias = getCalendarioComunidad("asturias");
    expect(asturias.tieneCalendario).toBe(false);
    expect(leerCalendarioComunidad("asturias").estado).toBe("inexistente");
  });

  it("resume la cobertura real sin inflar cifras", () => {
    const resumen = getResumenCalendario();
    expect(resumen.territorios).toBe(19);
    expect(resumen.conCalendario).toBe(3);
    expect(resumen.conPendiente).toBe(3);
    expect(resumen.fasesVerificadas).toBe(39);
    expect(resumen.ultimaVerificacion).toBe("2026-12-15");
  });

  it("ordena los cursos del más reciente al más antiguo y deja pendientes sin fases", () => {
    for (const vista of vistas.filter((v) => v.tieneCalendario)) {
      const cursos = vista.cursos.map((c) => c.curso);
      expect(cursos).toEqual([...cursos].sort((a, b) => b.localeCompare(a, "es")));
      const pendientes = vista.cursos.filter(
        (c) => c.estadoVerificacion === "pendiente_publicacion_oficial",
      );
      expect(pendientes).toHaveLength(1);
      expect(pendientes[0]!.curso).toBe("2027-2028");
      expect(pendientes[0]!.fases).toHaveLength(0);
    }
  });

  it("cada fuente usa https y un dominio oficial de la comunidad o boletín permitido", () => {
    const hostsOficialesExtra = new Set(["bocyl.jcyl.es", "docm.jccm.es", "dogv.gva.es"]);
    for (const vista of vistas.filter((v) => v.tieneCalendario)) {
      const meta = CCAA_METADATA.find((m) => m.id === vista.id)!;
      const hostsPortal = new Set([
        new URL(meta.portalAdmision.url).hostname,
        new URL(meta.portalOficial.url).hostname,
      ]);
      const archivo = leerCalendarioComunidad(vista.id);
      expect(archivo.estado).toBe("ok");
      if (archivo.estado !== "ok") continue;

      for (const curso of archivo.data.cursos) {
        const urls = [
          curso.fuente.url,
          ...(curso.fuente.documentoUrl ? [curso.fuente.documentoUrl] : []),
          ...curso.fases.flatMap((f) => (f.fuente ? [f.fuente.url] : [])),
        ];
        for (const url of urls) {
          expect(url.startsWith("https://"), url).toBe(true);
          const host = new URL(url).hostname;
          expect(
            hostsPortal.has(host) || hostsOficialesExtra.has(host),
            `${vista.id}: host no oficial ${host}`,
          ).toBe(true);
        }
        expect(curso.fuente.fechaVerificacion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it("las fases especiales de los datos piloto están bien tipadas", () => {
    const cyl = getCalendarioComunidad("castilla-y-leon").cursos.find(
      (c) => c.curso === "2026-2027",
    )!;
    const conHora = cyl.fases.filter((f) => f.precision === "con_hora");
    expect(conHora.length).toBeGreaterThanOrEqual(3);
    expect(conHora.every((f) => f.horaInicio || f.horaFin)).toBe(true);

    const aproximada = cyl.fases.find((f) => f.precision === "aproximada");
    expect(aproximada?.notaPrecision).toBeTruthy();

    const abierta = cyl.fases.find((f) => f.precision === "abierta");
    expect(abierta?.fechaFin).toBeNull();

    const madrid = getCalendarioComunidad("madrid").cursos.find((c) => c.curso === "2026-2027")!;
    expect(madrid.fuente.documentoUrl).toBeUndefined();
    expect(madrid.fechaUltimaModificacionOficial).toBe("2026-07-31");

    const clm = getCalendarioComunidad("castilla-la-mancha").cursos.find(
      (c) => c.curso === "2026-2027",
    )!;
    expect(clm.fuente.documentoUrl).toContain("docm.jccm.es");
    expect(clm.fases.some((f) => f.proceso === "lista_espera")).toBe(true);
  });
});

describe("fechas, zona horaria de Madrid y curso objetivo", () => {
  it("calcula la hora de Madrid en invierno, verano y cerca de medianoche", () => {
    expect(fechaHoraMadrid(new Date("2026-01-15T23:30:00Z"))).toBe("2026-01-16T00:30");
    expect(fechaHoraMadrid(new Date("2026-07-02T22:30:00Z"))).toBe("2026-07-03T00:30");
    expect(fechaHoraMadrid(new Date("2026-07-02T10:00:00Z"))).toBe("2026-07-02T12:00");
    expect(fechaMadrid(new Date("2026-12-15T12:00:00Z"))).toBe("2026-12-15");
  });

  it("cambia de curso objetivo el 1 de octubre en hora de Madrid", () => {
    expect(cursoDeAdmisionDesdeFecha("2026-09-30")).toBe("2026-2027");
    expect(cursoDeAdmisionDesdeFecha("2026-10-01")).toBe("2027-2028");
    expect(cursoDeAdmisionDesdeFecha("2027-01-15")).toBe("2027-2028");
    // 30 sep 2026 23:59 en Madrid → aún curso 2026-2027
    expect(cursoDeAdmision(new Date("2026-09-30T21:59:00Z"))).toBe("2026-2027");
    // 1 oct 2026 00:30 en Madrid → ya curso 2027-2028
    expect(cursoDeAdmision(new Date("2026-09-30T22:30:00Z"))).toBe("2027-2028");
    expect(cursoDeAdmision(new Date("2026-12-15T12:00:00Z"))).toBe("2027-2028");
  });

  it("compara cursos y suma días naturales sin verse afectado por el cambio de hora", () => {
    expect(esCursoAnterior("2026-2027", "2027-2028")).toBe(true);
    expect(esCursoAnterior("2027-2028", "2027-2028")).toBe(false);
    expect(esCursoAnterior("2028-2029", "2027-2028")).toBe(false);

    expect(sumarDiasISO("2026-03-28", 2)).toBe("2026-03-30");
    expect(sumarDiasISO("2026-10-24", 2)).toBe("2026-10-26");
    expect(sumarDiasISO("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDiasISO("2028-02-28", 1)).toBe("2028-02-29");
    expect(diasEntreFechas("2026-06-25", "2026-07-02")).toBe(7);
    expect(diasEntreFechas("2026-03-28", "2026-03-30")).toBe(2);
    expect(diasEntreFechas("2026-10-24", "2026-10-26")).toBe(2);
  });
});

describe("estado temporal de las fases y próximo hito", () => {
  const solicitud = faseValida();

  it("distingue próximo, abierto, último día y finalizado", () => {
    expect(situarFase(solicitud, "2026-06-24", "10:00")).toMatchObject({
      estado: "proximo",
      diasHastaInicio: 1,
      esUltimoDia: false,
    });
    // Una fase de día completo empieza a las 00:00 del primer día.
    expect(situarFase(solicitud, "2026-06-25", "00:00")).toMatchObject({
      estado: "abierto",
      diasHastaInicio: 0,
      esUltimoDia: false,
    });
    expect(situarFase(solicitud, "2026-06-25", "10:00")).toMatchObject({
      estado: "abierto",
      diasHastaFin: 7,
      esUltimoDia: false,
    });
    expect(situarFase(solicitud, "2026-07-02", "23:59")).toMatchObject({
      estado: "abierto",
      diasHastaFin: 0,
      esUltimoDia: true,
    });
    expect(situarFase(solicitud, "2026-07-03", "00:00")).toMatchObject({
      estado: "finalizado",
      esUltimoDia: false,
    });
  });

  it("aplica la hora límite de cierre y de apertura en el día indicado", () => {
    const cierre = faseValida({
      id: "cierre-con-hora",
      fechaInicio: "2026-07-20",
      fechaFin: "2026-07-20",
      precision: "con_hora",
      horaFin: "12:00",
    });
    expect(situarFase(cierre, "2026-07-20", "09:00")).toMatchObject({
      estado: "abierto",
      esUltimoDia: true,
    });
    expect(situarFase(cierre, "2026-07-20", "11:59").estado).toBe("abierto");
    expect(situarFase(cierre, "2026-07-20", "12:00").estado).toBe("finalizado");
    expect(situarFase(cierre, "2026-07-20", "12:01").estado).toBe("finalizado");

    const apertura = faseValida({
      id: "apertura-con-hora",
      fechaInicio: "2026-07-20",
      fechaFin: "2026-07-20",
      precision: "con_hora",
      horaInicio: "12:00",
    });
    expect(situarFase(apertura, "2026-07-20", "11:00")).toMatchObject({
      estado: "proximo",
      diasHastaInicio: 0,
    });
    expect(situarFase(apertura, "2026-07-20", "12:00")).toMatchObject({
      estado: "abierto",
      esUltimoDia: true,
    });
  });

  it("trata las fases abiertas sin cierre publicado como abiertas desde su inicio", () => {
    const abierta = faseValida({
      id: "fuera-de-plazo",
      fechaInicio: "2026-09-28",
      fechaFin: null,
      precision: "abierta",
    });
    expect(situarFase(abierta, "2026-09-27", "23:00").estado).toBe("proximo");
    expect(situarFase(abierta, "2026-09-28", "09:00")).toMatchObject({
      estado: "abierto",
      sinCierrePublicado: true,
      diasHastaFin: null,
      esUltimoDia: false,
    });
    expect(situarFase(abierta, "2027-02-01", "09:00").estado).toBe("abierto");
  });

  it("elige el plazo abierto que cierra antes y, si no hay, el siguiente en empezar", () => {
    const fases = [
      faseValida({
        id: "abierta-1",
        titulo: "Abierta hasta el 10",
        fechaInicio: "2026-07-01",
        fechaFin: "2026-07-10",
      }),
      faseValida({
        id: "abierta-2",
        titulo: "Abierta hasta el 5",
        fechaInicio: "2026-06-30",
        fechaFin: "2026-07-05",
      }),
      faseValida({
        id: "futura",
        titulo: "Empieza el 12",
        fechaInicio: "2026-07-12",
        fechaFin: "2026-07-15",
      }),
      faseValida({
        id: "pasada",
        titulo: "Ya pasó",
        fechaInicio: "2026-06-01",
        fechaFin: "2026-06-10",
      }),
    ];

    const hito = proximoHito(fases, "2026-07-02", "10:00");
    expect(hito?.modo).toBe("abierto");
    expect(hito?.fase.id).toBe("abierta-2");
    expect(hito?.situacion.diasHastaFin).toBe(3);

    const sinAbiertas = proximoHito(
      fases.filter((f) => f.id === "futura" || f.id === "pasada"),
      "2026-07-02",
      "10:00",
    );
    expect(sinAbiertas?.modo).toBe("proximo");
    expect(sinAbiertas?.fase.id).toBe("futura");
    expect(sinAbiertas?.situacion.diasHastaInicio).toBe(10);

    expect(proximoHito([], "2026-07-02", "10:00")).toBeNull();
    expect(
      proximoHito(fases.filter((f) => f.id === "pasada"), "2026-07-02", "10:00"),
    ).toBeNull();
  });

  it("solo permite exportar fases verificadas, no caducadas y del curso objetivo", () => {
    const cursoVerificado = { curso: "2026-2027", estadoVerificacion: "verificado" as const };
    const cursoPendiente = {
      curso: "2027-2028",
      estadoVerificacion: "pendiente_publicacion_oficial" as const,
    };
    const abierta = situarFase(solicitud, "2026-07-02", "10:00");
    const pasada = situarFase(solicitud, "2026-07-03", "10:00");

    expect(faseEsExportable(cursoVerificado, "2026-2027", abierta)).toBe(true);
    expect(faseEsExportable(cursoVerificado, "2026-2027", pasada)).toBe(false);
    expect(faseEsExportable(cursoVerificado, "2027-2028", abierta)).toBe(false);
    expect(faseEsExportable(cursoPendiente, "2027-2028", abierta)).toBe(false);
  });
});

describe("formato de fechas y etiquetas", () => {
  it("formatea fechas sin depender de Intl ni de la zona horaria", () => {
    expect(formatFechaCalendario("2026-07-02")).toBe("2 jul 2026");
    expect(formatFechaCalendario("2026-07-02", { largo: true })).toBe("2 de julio de 2026");
    expect(formatFechaCalendario("2026-07-02", { anio: false })).toBe("2 jul");
    expect(formatFechaCalendario("2026-01-05", { largo: true, anio: false })).toBe("5 de enero");
  });

  it("compone rangos legibles con horas, fechas abiertas y aproximadas", () => {
    expect(formatRangoFases(faseValida())).toBe("25 jun – 2 jul 2026");
    expect(
      formatRangoFases(
        faseValida({ fechaInicio: "2026-07-10", fechaFin: "2026-07-10" }),
      ),
    ).toBe("10 jul 2026");
    expect(
      formatRangoFases(
        faseValida({ fechaInicio: "2026-12-22", fechaFin: "2027-01-07" }),
      ),
    ).toBe("22 dic 2026 – 7 ene 2027");
    expect(
      formatRangoFases(
        faseValida({
          fechaInicio: "2026-07-20",
          fechaFin: "2026-07-20",
          precision: "con_hora",
          horaFin: "12:00",
        }),
      ),
    ).toBe("20 jul 2026 · hasta las 12:00 (h. peninsular)");
    expect(
      formatRangoFases(
        faseValida({ fechaInicio: "2026-09-28", fechaFin: null, precision: "abierta" }),
      ),
    ).toBe("Desde 28 sep 2026 · sin cierre publicado");

    expect(formatRangoFasesLargo(faseValida())).toBe(
      "Del 25 de junio de 2026 al 2 de julio de 2026, ambos inclusive",
    );
    expect(
      formatRangoFasesLargo(
        faseValida({ fechaInicio: "2026-07-10", fechaFin: "2026-07-10" }),
      ),
    ).toBe("10 de julio de 2026");
  });

  it("etiqueta niveles vacíos como todas las enseñanzas", () => {
    expect(etiquetaNiveles([])).toBe("Todas las enseñanzas");
    expect(etiquetaNiveles(["medio", "superior"])).toBe("Grado Medio y Grado Superior");
    expect(etiquetaNiveles(["basico", "medio", "superior"])).toBe(
      "Grado Básico, Grado Medio y Grado Superior",
    );
  });
});

describe("exportación .ics y enlace a Google Calendar", () => {
  const itemBase: FaseExportable = {
    fase: faseValida({
      titulo: "Solicitud; Grado Medio, Superior y algo más \\ con acentos: matrícula y años",
      descripcion: "Línea uno con ñ y acentos.\nLínea dos; con punto y coma, y coma.",
    }),
    comunidadId: "madrid",
    comunidadNombre: "Madrid",
    curso: "2026-2027",
    urlFuente: "https://www.comunidad.madrid/educacion/admision-formacion-profesional",
    fechaVerificacion: "2026-12-15",
  };

  it("genera un VCALENDAR RFC 5545 con CRLF, UID estable y DTEND exclusivo", () => {
    const ics = generarICS([itemBase], {
      ahora: new Date("2026-12-15T10:20:30Z"),
      nombreCalendario: "CorteFP · Madrid · 2026-2027",
    });

    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    // No debe haber saltos de línea sueltos (solo CRLF).
    expect(/[^\r]\n/.test(ics)).toBe(false);
    expect(ics).toContain("VERSION:2.0");
    expect(ics).toContain("PRODID:-//CorteFP//Calendario de admision FP//ES");
    expect(ics).toContain("DTSTAMP:20261215T102030Z");
    expect(ics).toContain("UID:madrid-2026-2027-solicitud@cortefp");
    expect(ics).toContain("DTSTART;VALUE=DATE:20260625");
    // El 2 de julio es el último día incluido; DTEND es el 3 de julio (exclusivo).
    expect(ics).toContain("DTEND;VALUE=DATE:20260703");
    expect(ics).toContain("TRANSP:TRANSPARENT");
    expect(ics).toContain("URL:https://www.comunidad.madrid/educacion/admision-formacion-profesional");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("TRIGGER;RELATED=END:-P1D");
  });

  it("escapa caracteres especiales y conserva UTF-8 plegando a 75 octetos", () => {
    const ics = generarICS([itemBase], { ahora: new Date("2026-12-15T10:20:30Z") });
    const lineas = ics.split("\r\n").filter(Boolean);
    const encoder = new TextEncoder();
    for (const linea of lineas) {
      expect(encoder.encode(linea).length).toBeLessThanOrEqual(75);
    }

    // Al desplegar líneas debe recuperarse el texto escapado correctamente.
    const desplegado = ics.replace(/\r\n[ \t]/g, "");
    expect(desplegado).toContain("Solicitud\\; Grado Medio\\, Superior");
    expect(desplegado).toContain("matrícula y años");
    expect(desplegado).toContain("Línea uno con ñ y acentos.\\nLínea dos\\; con punto y coma\\, y coma.");

    expect(escaparTextoICS("a;b,c\\d\ne")).toBe("a\\;b\\,c\\\\d\\ne");
    const plegada = plegarLineaICS(`DESCRIPTION:${"á".repeat(80)}`);
    expect(plegada.split("\r\n").every((l, i) => (i === 0 ? l.length : l.startsWith(" ")))).toBe(
      true,
    );
    expect(encoder.encode(plegada.split("\r\n")[0]!).length).toBeLessThanOrEqual(75);
  });

  it("incluye avisos distintos para fases de varios días y de un solo día", () => {
    const varios = generarICS([itemBase], { ahora: new Date("2026-12-15T10:00:00Z") });
    expect((varios.match(/BEGIN:VALARM/g) ?? []).length).toBe(2);

    const unDia = generarICS(
      [
        {
          ...itemBase,
          fase: faseValida({ fechaInicio: "2026-07-10", fechaFin: "2026-07-10" }),
        },
      ],
      { ahora: new Date("2026-12-15T10:00:00Z") },
    );
    expect(unDia).toContain("DTSTART;VALUE=DATE:20260710");
    expect(unDia).toContain("DTEND;VALUE=DATE:20260711");
    expect((unDia.match(/BEGIN:VALARM/g) ?? []).length).toBe(1);
  });

  it("describe fechas aproximadas y abiertas sin inventar un cierre", () => {
    const aproximada: FaseExportable = {
      ...itemBase,
      fase: faseValida({
        id: "aproximada",
        precision: "aproximada",
        notaPrecision: "Antes del 23 de septiembre de 2026",
      }),
    };
    expect(descripcionEvento(aproximada)).toContain(
      "Fecha aproximada: Antes del 23 de septiembre de 2026",
    );

    const abierta: FaseExportable = {
      ...itemBase,
      fase: faseValida({
        id: "abierta",
        fechaFin: null,
        precision: "abierta",
      }),
    };
    const ics = generarICS([abierta], { ahora: new Date("2026-12-15T10:00:00Z") });
    expect(ics).toContain("DTSTART;VALUE=DATE:20260625");
    expect(ics).toContain("DTEND;VALUE=DATE:20260626");
    expect(ics.replace(/\r\n[ \t]/g, "")).toContain("Sin fecha de cierre publicada");
  });

  it("genera un ICS válido con todas las fases reales exportables de Madrid", () => {
    const madrid = getCalendarioComunidad("madrid");
    const curso = madrid.cursos.find((c) => c.curso === "2026-2027")!;
    const items: FaseExportable[] = curso.fases.map((fase) => ({
      fase,
      comunidadId: madrid.id,
      comunidadNombre: madrid.nombre,
      curso: curso.curso,
      urlFuente: curso.fuente.url,
      fechaVerificacion: curso.fuente.fechaVerificacion,
    }));
    const ics = generarICS(items, { ahora: new Date("2026-12-15T10:00:00Z") });
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(curso.fases.length);
    expect(new Set(ics.match(/UID:[^\r]+/g) ?? []).size).toBe(curso.fases.length);
  });

  it("crea el enlace de Google Calendar con fechas de fin exclusivo y detalles escapados", () => {
    const url = generarGoogleCalendarUrl(itemBase);
    expect(url.startsWith("https://calendar.google.com/calendar/render?")).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("action")).toBe("TEMPLATE");
    expect(params.get("dates")).toBe("20260625/20260703");
    expect(params.get("text")).toContain("Madrid");
    expect(params.get("details")).toContain(itemBase.urlFuente);
    expect(params.get("details")).toContain("Fecha de verificación: 15/12/2026");

    const unDia = generarGoogleCalendarUrl({
      ...itemBase,
      fase: faseValida({ fechaInicio: "2026-07-10", fechaFin: "2026-07-10" }),
    });
    expect(new URL(unDia).searchParams.get("dates")).toBe("20260710/20260711");
  });

  it("genera nombres de archivo seguros y sin acentos", () => {
    expect(nombreArchivoICS("calendario-madrid-2026-2027")).toBe(
      "cortefp-calendario-madrid-2026-2027.ics",
    );
    expect(nombreArchivoICS("Ávila y ñ")).toBe("cortefp-avila-y-n.ics");
  });
});
