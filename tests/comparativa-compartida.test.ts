import { describe, expect, it } from "vitest";

import { GET } from "@/app/api/comparativa/route";
import { CCAA_METADATA, getCcaaMeta } from "@/data/ccaa-metadata";
import { getRegistrosComunidad } from "@/data/repository";
import {
  COMPARE_SHARE_PARAM,
  MAX_SHARE_TOKEN_LENGTH,
  claveDesdeRegistro,
  claveNormalizada,
  codificarComparativa,
  crearUrlComparativa,
  decodificarComparativa,
  leerTokenCompartido,
  serializarClaves,
  type ClaveRegistroCompartida,
} from "@/lib/comparativa-compartida";
import {
  resolverComparativaCompartida,
  type RespuestaComparativaCompartida,
} from "@/lib/comparativa-resolver";
import type { RegistroFP } from "@/types/fp";

function crearFP(
  opciones: {
    id?: string;
    curso?: string;
    via?: string;
    adjudicacion?: string;
    nota?: number;
  } = {},
): RegistroFP {
  return {
    id: opciones.id ?? "r-test",
    isSampleData: false,
    comunidadId: "galicia",
    provincia: "A Coruña",
    localidad: "Santiago de Compostela",
    centro: {
      nombre: "IES de prueba",
      codigoCentro: "15015307",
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
      curso: opciones.curso ?? "2025-2026",
      adjudicacion: opciones.adjudicacion ?? "Adjudicación publicada",
      viaAcceso: opciones.via ?? "Bachillerato",
      notaCorte: opciones.nota ?? 8,
      escalaMaxima: 10,
      estado: "con_corte",
      fuente: {
        nombre: "Portal oficial de prueba",
        url: "https://example.com/fp",
        fechaActualizacion: "2025-09-12",
      },
    },
  };
}

function tokenConJson(version: string, valor: unknown): string {
  return `${version}.${Buffer.from(JSON.stringify(valor), "utf8").toString("base64url")}`;
}

function tupla(clave: ClaveRegistroCompartida): string[] {
  return [
    clave.comunidadId,
    clave.codigoCentro,
    clave.codigoCiclo,
    clave.modalidad,
    clave.turno,
    clave.curso,
    clave.adjudicacion,
    clave.viaAcceso,
  ];
}

describe("comparativa compartida: códec del enlace", () => {
  it("codifica y decodifica registros reales sin perder la clave funcional", () => {
    const muestra = [
      getRegistrosComunidad("madrid")[0]!,
      getRegistrosComunidad("la-rioja")[10]!,
      getRegistrosComunidad("castilla-la-mancha")[0]!,
    ];
    const token = codificarComparativa(muestra);

    expect(token.startsWith("1.")).toBe(true);
    expect(/^[A-Za-z0-9_-]+$/.test(token.slice(2))).toBe(true);
    expect(token).not.toContain("=");

    const decodificado = decodificarComparativa(token);
    expect(decodificado.ok).toBe(true);
    if (!decodificado.ok) return;
    expect(decodificado.descartadas).toBe(0);
    expect(decodificado.claves).toEqual(muestra.map(claveDesdeRegistro));
    expect(serializarClaves(decodificado.claves)).toBe(token);
  });

  it("construye URLs canónicas y lee el parámetro c sin confundirlo con otros", () => {
    const token = codificarComparativa([crearFP()]);
    expect(crearUrlComparativa(token, "https://cortefp.example/")).toBe(
      `https://cortefp.example/comparar?${COMPARE_SHARE_PARAM}=${token}`,
    );
    expect(leerTokenCompartido(`?${COMPARE_SHARE_PARAM}=${token}`)).toBe(token);
    expect(leerTokenCompartido(`?otro=1&${COMPARE_SHARE_PARAM}=${token}`)).toBe(token);
    expect(leerTokenCompartido("")).toBeNull();
    expect(leerTokenCompartido("?otro=1")).toBeNull();
    expect(leerTokenCompartido(`?${COMPARE_SHARE_PARAM}=%20%20`)).toBeNull();
  });

  it("conserva tildes y campos largos (adjudicación y vía de acceso)", () => {
    const registro = crearFP({
      adjudicacion: "Adjudicación definitiva",
      via: "Titulación de acceso",
    });
    const token = codificarComparativa([registro]);
    const decodificado = decodificarComparativa(token);
    expect(decodificado.ok).toBe(true);
    if (!decodificado.ok) return;
    expect(decodificado.claves[0]).toMatchObject({
      adjudicacion: "Adjudicación definitiva",
      viaAcceso: "Titulación de acceso",
    });
  });

  it("rechaza versiones no soportadas, tokens inválidos y valores demasiado largos", () => {
    const token = codificarComparativa([crearFP()]);
    expect(decodificarComparativa(`2.${token.slice(2)}`)).toEqual({
      ok: false,
      motivo: "version_no_soportada",
    });
    expect(decodificarComparativa("1.$$$")).toEqual({ ok: false, motivo: "invalido" });
    expect(decodificarComparativa(tokenConJson("1", { a: 1 }))).toEqual({
      ok: false,
      motivo: "invalido",
    });
    expect(
      decodificarComparativa(
        `1.${Buffer.from("{json roto", "utf8").toString("base64url")}`,
      ),
    ).toEqual({ ok: false, motivo: "invalido" });
    expect(decodificarComparativa("")).toEqual({ ok: false, motivo: "invalido" });
    expect(decodificarComparativa(`1.${"A".repeat(MAX_SHARE_TOKEN_LENGTH)}`)).toEqual({
      ok: false,
      motivo: "demasiado_largo",
    });
  });

  it("deduplica, descarta tuplas inválidas y limita a 4 opciones conservando el orden", () => {
    const base = claveDesdeRegistro(crearFP());
    const claves = [0, 1, 2, 3, 4].map((i) => ({
      ...base,
      codigoCentro: `1501530${i}`,
    }));
    const conDuplicadoEInvalida = [
      tupla(claves[0]!),
      tupla(claves[0]!),
      tupla(claves[1]!),
      [base.comunidadId, base.codigoCentro, base.codigoCiclo, "online", base.turno],
      tupla(claves[2]!),
      tupla(claves[3]!),
      tupla(claves[4]!),
    ];

    const decodificado = decodificarComparativa(tokenConJson("1", conDuplicadoEInvalida));
    expect(decodificado.ok).toBe(true);
    if (!decodificado.ok) return;
    expect(decodificado.claves.map((c) => c.codigoCentro)).toEqual([
      "15015300",
      "15015301",
      "15015302",
      "15015303",
    ]);
    // duplicado + tupla inválida + quinta opción válida descartada
    expect(decodificado.descartadas).toBe(3);
    expect(serializarClaves(decodificado.claves)).toBe(
      serializarClaves([claves[0]!, claves[1]!, claves[2]!, claves[3]!]),
    );
    expect(serializarClaves([base, base])).toBe(serializarClaves([base]));
    expect(claveNormalizada(base)).toContain("galicia");
  });

  it("todos los registros actuales se codifican dentro del límite de longitud", () => {
    const tokensPorLongitud: { longitud: number; clave: ClaveRegistroCompartida }[] = [];
    let total = 0;
    for (const meta of CCAA_METADATA) {
      for (const registro of getRegistrosComunidad(meta.id)) {
        total += 1;
        const clave = claveDesdeRegistro(registro);
        tokensPorLongitud.push({
          longitud: codificarComparativa([registro]).length,
          clave,
        });
      }
    }
    expect(total).toBeGreaterThan(20000);
    tokensPorLongitud.sort((a, b) => b.longitud - a.longitud);
    const peores = tokensPorLongitud.slice(0, 4).map((item) => item.clave);
    const tokenCuatro = serializarClaves(peores);
    expect(tokenCuatro.length).toBeLessThanOrEqual(MAX_SHARE_TOKEN_LENGTH);
    const decodificado = decodificarComparativa(tokenCuatro);
    expect(decodificado.ok).toBe(true);
    if (decodificado.ok) expect(decodificado.claves).toEqual(peores);
  });
});

describe("comparativa compartida: resolución de claves", () => {
  it("resuelve coincidencias exactas en datos reales de varias comunidades", () => {
    const muestra = [
      getRegistrosComunidad("andalucia")[100]!,
      getRegistrosComunidad("madrid")[50]!,
      getRegistrosComunidad("castilla-la-mancha")[10]!,
      getRegistrosComunidad("ceuta")[0]!,
    ];
    const claves = muestra.map(claveDesdeRegistro);
    const llamadas: string[] = [];
    const resultados = resolverComparativaCompartida(claves, {
      cargarRegistros: (id) => {
        llamadas.push(id);
        return getRegistrosComunidad(id);
      },
      nombreComunidad: (id) => getCcaaMeta(id)?.nombre ?? id,
    });

    expect(llamadas).toHaveLength(4);
    expect(resultados).toHaveLength(4);
    resultados.forEach((resultado, indice) => {
      expect(resultado.estado).toBe("exacto");
      expect(resultado.item?.registro.id).toBe(muestra[indice]!.id);
      expect(resultado.item?.comunidadId).toBe(muestra[indice]!.comunidadId);
      expect(resultado.item?.comunidadNombre).toBe(
        getCcaaMeta(muestra[indice]!.comunidadId)!.nombre,
      );
    });
  });

  it("resuelve al curso más reciente cuando la misma oferta cambia de curso", () => {
    const registros = [
      crearFP({ id: "r-2425", curso: "2024-2025", via: "ESO" }),
      crearFP({ id: "r-2627", curso: "2026-2027" }),
    ];
    let cargas = 0;
    const opciones = {
      cargarRegistros: () => {
        cargas += 1;
        return registros;
      },
      nombreComunidad: () => "Galicia",
    };

    const resultados = resolverComparativaCompartida(
      [
        claveDesdeRegistro(crearFP({ curso: "2025-2026" })),
        claveDesdeRegistro(crearFP({ curso: "2026-2027" })),
        claveDesdeRegistro(crearFP({ curso: "2022-2023", via: "ESO" })),
        claveDesdeRegistro(crearFP({ via: "Ciclo formativo" })),
      ],
      opciones,
    );

    expect(cargas).toBe(1);
    // La clave de 2025-2026 no es exacta en los datos de prueba: sube a 2026-2027.
    expect(resultados[0]?.estado).toBe("actualizado");
    expect(resultados[0]?.cursoSolicitado).toBe("2025-2026");
    expect(resultados[0]?.cursoActual).toBe("2026-2027");
    expect(resultados[0]?.item?.registro.id).toBe("r-2627");
    // La clave de 2026-2027 sí existe: aunque haya otra vía en 2024-2025, es exacta.
    expect(resultados[1]?.estado).toBe("exacto");
    expect(resultados[1]?.item?.registro.id).toBe("r-2627");
    // La vía ESO solo existe en un curso anterior: mejor esfuerzo con el más reciente disponible.
    expect(resultados[2]?.estado).toBe("actualizado");
    expect(resultados[2]?.cursoActual).toBe("2024-2025");
    expect(resultados[2]?.item?.registro.id).toBe("r-2425");
    // Vía inexistente: no se sustituye por otra fila.
    expect(resultados[3]).toEqual({ estado: "no_disponible", cursoSolicitado: "2025-2026" });
  });

  it("marca no disponible si la comunidad no tiene datos", () => {
    const resultados = resolverComparativaCompartida([claveDesdeRegistro(crearFP())], {
      cargarRegistros: () => [],
      nombreComunidad: () => "Sin datos",
    });
    expect(resultados).toEqual([{ estado: "no_disponible", cursoSolicitado: "2025-2026" }]);
  });
});

describe("comparativa compartida: ruta /api/comparativa", () => {
  it("devuelve 200 con los registros resueltos y cabeceras cacheables", async () => {
    const muestra = [
      getRegistrosComunidad("andalucia")[100]!,
      getRegistrosComunidad("madrid")[50]!,
      getRegistrosComunidad("la-rioja")[0]!,
    ];
    const token = codificarComparativa(muestra);
    const respuesta = await GET(
      new Request(
        `http://localhost/api/comparativa?${COMPARE_SHARE_PARAM}=${encodeURIComponent(token)}`,
      ),
    );

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("cache-control")).toContain("s-maxage=3600");
    const cuerpo = (await respuesta.json()) as RespuestaComparativaCompartida;
    expect(cuerpo.v).toBe(1);
    expect(cuerpo.canonical).toBe(token);
    expect(cuerpo.descartadas).toBe(0);
    expect(cuerpo.resultados).toHaveLength(3);
    cuerpo.resultados.forEach((resultado, indice) => {
      expect(resultado.estado).toBe("exacto");
      expect(resultado.item?.registro.id).toBe(muestra[indice]!.id);
      expect(resultado.item?.comunidadNombre).toBe(
        getCcaaMeta(muestra[indice]!.comunidadId)!.nombre,
      );
    });
  });

  it("devuelve parciales y descartes sin fallar si una opción ya no existe", async () => {
    const real = getRegistrosComunidad("madrid")[0]!;
    const base = claveDesdeRegistro(real);
    const inexistente = {
      ...base,
      codigoCentro: "00000000",
    };
    const token = tokenConJson("1", [
      tupla(base),
      tupla(base),
      tupla(inexistente),
      ["no-es-una-tupla"],
    ]);
    const respuesta = await GET(
      new Request(
        `http://localhost/api/comparativa?${COMPARE_SHARE_PARAM}=${encodeURIComponent(token)}`,
      ),
    );
    expect(respuesta.status).toBe(200);
    const cuerpo = (await respuesta.json()) as RespuestaComparativaCompartida;
    expect(cuerpo.resultados.map((resultado) => resultado.estado)).toEqual([
      "exacto",
      "no_disponible",
    ]);
    expect(cuerpo.descartadas).toBe(2);
    expect(cuerpo.canonical).toBe(serializarClaves([base, inexistente]));
  });

  it("responde 400 con errores claros para enlaces inválidos", async () => {
    const sinParametro = await GET(new Request("http://localhost/api/comparativa"));
    expect(sinParametro.status).toBe(400);
    expect(sinParametro.headers.get("cache-control")).toBe("no-store");
    expect(await sinParametro.json()).toEqual({ error: "invalido" });

    const version = await GET(new Request("http://localhost/api/comparativa?c=2.abc"));
    expect(version.status).toBe(400);
    expect(await version.json()).toEqual({ error: "version_no_soportada" });

    const largo = await GET(
      new Request(`http://localhost/api/comparativa?c=1.${"A".repeat(MAX_SHARE_TOKEN_LENGTH)}`),
    );
    expect(largo.status).toBe(400);
    expect(await largo.json()).toEqual({ error: "demasiado_largo" });

    const vacio = await GET(
      new Request(
        `http://localhost/api/comparativa?c=${encodeURIComponent(tokenConJson("1", []))}`,
      ),
    );
    expect(vacio.status).toBe(200);
    const cuerpo = (await vacio.json()) as RespuestaComparativaCompartida;
    expect(cuerpo.resultados).toEqual([]);
  });
});
