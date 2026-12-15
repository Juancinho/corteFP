import { describe, expect, it } from "vitest";

import { getIndiceCerca } from "@/data/cerca-repository";
import { getEntradasLocalidad } from "@/data/localidades-repository";
import { getRegistrosComunidad } from "@/data/repository";
import {
  buscarLocalidades,
  consultarCerca,
  localidadesMasCercanas,
  parsearIdLocalidad,
  resolverLocalidad,
  type OrigenConsulta,
} from "@/lib/cerca";
import {
  circuloGeoJson,
  distanciaKm,
  esCoordenadaEspana,
  formatearDistancia,
  nombreNaturalIne,
  parseRadioKm,
} from "@/lib/geo-cerca";

function origenDe(id: string): OrigenConsulta {
  const loc = resolverLocalidad(getEntradasLocalidad(), id);
  if (!loc) throw new Error(`Localidad de prueba inexistente: ${id}`);
  return { ...loc, tipo: loc.tipo };
}

describe("distancia y utilidades geográficas", () => {
  it("calcula la distancia ortodrómica (haversine) en kilómetros", () => {
    // Madrid (Puerta del Sol) → Barcelona (plaça de Catalunya): ~505 km en línea recta.
    const d = distanciaKm(40.4168, -3.7038, 41.3874, 2.1686);
    expect(d).toBeGreaterThan(500);
    expect(d).toBeLessThan(510);
    expect(distanciaKm(40.4168, -3.7038, 40.4168, -3.7038)).toBe(0);
    // Simetría.
    expect(distanciaKm(40.4168, -3.7038, 41.3874, 2.1686)).toBeCloseTo(
      distanciaKm(41.3874, 2.1686, 40.4168, -3.7038),
      9,
    );
    // 1 grado de latitud ≈ 111,2 km.
    expect(distanciaKm(40, -3, 41, -3)).toBeGreaterThan(110.5);
    expect(distanciaKm(40, -3, 41, -3)).toBeLessThan(111.8);
  });

  it("valida radios, coordenadas y formato de distancia", () => {
    expect(parseRadioKm("10")).toBe(10);
    expect(parseRadioKm("25")).toBe(25);
    expect(parseRadioKm("50")).toBe(50);
    expect(parseRadioKm("100")).toBe(100);
    expect(parseRadioKm("17")).toBe(25);
    expect(parseRadioKm(null)).toBe(25);
    expect(esCoordenadaEspana(40.4, -3.7)).toBe(true);
    expect(esCoordenadaEspana(48.8, 2.3)).toBe(false);
    expect(esCoordenadaEspana(28.1, -15.4)).toBe(true);
    expect(formatearDistancia(0.85)).toBe("a 850 m");
    expect(formatearDistancia(3.24)).toBe("a 3,2 km");
    expect(formatearDistancia(27.44)).toBe("a 27,4 km");
    expect(formatearDistancia(112.6)).toBe("a 113 km");
  });

  it("genera un anillo de 73 puntos para el círculo de radio", () => {
    const anillo = circuloGeoJson(40.4168, -3.7038, 25);
    expect(anillo).toHaveLength(73);
    expect(anillo[0]).toEqual(anillo[72]);
    const [lon, lat] = anillo[0]!;
    const d = distanciaKm(40.4168, -3.7038, lat, lon);
    expect(d).toBeGreaterThan(24.5);
    expect(d).toBeLessThan(25.5);
  });

  it("convierte nombres INE con coma invertida a formato natural", () => {
    expect(nombreNaturalIne("Coruña, A")).toBe("A Coruña");
    expect(nombreNaturalIne("Palmas de Gran Canaria, Las")).toBe("Las Palmas de Gran Canaria");
    expect(nombreNaturalIne("Hospitalet de Llobregat, L'")).toBe("L'Hospitalet de Llobregat");
    expect(nombreNaturalIne("Madrid")).toBe("Madrid");
  });
});

describe("geocodificación offline de localidades y códigos postales", () => {
  const entradas = getEntradasLocalidad();

  it("incluye los municipios INE con coordenadas, entidades y códigos postales", () => {
    const municipios = entradas.filter((e) => e.tipo === "municipio");
    const cps = entradas.filter((e) => e.tipo === "cp");
    expect(municipios.length).toBeGreaterThan(7800);
    expect(cps.length).toBeGreaterThan(9000);
    expect(entradas.every((e) => Number.isFinite(e.lat) && Number.isFinite(e.lon))).toBe(true);
  });

  it("resuelve Madrid, provincias y nombres cooficiales", () => {
    const madrid = buscarLocalidades(entradas, "madrid", 5);
    expect(madrid[0]?.id).toBe("m-28079");
    expect(madrid[0]?.tipo).toBe("municipio");
    expect(madrid[0]?.lat).toBeGreaterThan(40.3);
    expect(madrid[0]?.lat).toBeLessThan(40.55);

    const vitoria = buscarLocalidades(entradas, "vitoria", 5);
    expect(vitoria[0]?.id).toBe("m-01059");
    expect(vitoria[0]?.nombre).toBe("Vitoria-Gasteiz");

    const coruna = buscarLocalidades(entradas, "a coruña", 5);
    expect(coruna[0]?.nombre).toBe("A Coruña");
  });

  it("resuelve códigos postales exactos y por prefijo", () => {
    const cp = buscarLocalidades(entradas, "28001", 5);
    expect(cp[0]?.id).toBe("cp-28001");
    expect(cp[0]?.nombre).toContain("Madrid");
    expect(cp[0]?.tipo).toBe("cp");

    const prefijo = buscarLocalidades(entradas, "2800", 5);
    expect(prefijo.length).toBeGreaterThan(0);
    expect(prefijo.every((l) => l.tipo === "cp")).toBe(true);

    const inexistente = buscarLocalidades(entradas, "00000", 5);
    expect(inexistente.some((l) => l.id === "cp-00000")).toBe(false);
  });

  it("tolera acentos y mayúsculas, y no devuelve nada con menos de 2 caracteres", () => {
    expect(buscarLocalidades(entradas, "ALCALÁ DE HENARES", 5)[0]?.nombre).toBe("Alcalá de Henares");
    expect(buscarLocalidades(entradas, "a", 5)).toEqual([]);
    expect(buscarLocalidades(entradas, "zzzzzz", 5)).toEqual([]);
  });

  it("resuelve por id estable y encuentra el municipio más cercano a unas coordenadas", () => {
    expect(parsearIdLocalidad("m-28079")).toEqual({ tipo: "municipio", valor: "28079" });
    expect(parsearIdLocalidad("cp-28001")).toEqual({ tipo: "cp", valor: "28001" });
    expect(parsearIdLocalidad("otro")).toBeNull();
    expect(resolverLocalidad(entradas, "m-28079")?.nombre).toBe("Madrid");
    expect(resolverLocalidad(entradas, "no-existe")).toBeNull();

    const cercanos = localidadesMasCercanas(entradas, 40.4168, -3.7038, 3);
    expect(cercanos[0]?.id).toBe("m-28079");
  });
});

describe("índice de centros y consulta por radio", () => {
  const indice = getIndiceCerca();

  it("cubre los 2.694 centros con precisión honesta", () => {
    expect(indice.cobertura.centros).toBe(2694);
    expect(indice.cobertura.conUbicacion).toBe(2679);
    expect(indice.cobertura.exactos).toBe(184);
    expect(indice.cobertura.sinUbicacion).toBe(15);
    expect(
      indice.cobertura.conUbicacion +
        indice.cobertura.sinUbicacion,
    ).toBe(indice.cobertura.centros);
    expect(indice.centros).toHaveLength(2694);
    expect(indice.sinUbicacion).toHaveLength(15);
    expect(indice.centros.every((c) => c.of.length > 0)).toBe(true);

    const conUbicacion = indice.centros.filter((c) => c.lat !== null);
    expect(conUbicacion).toHaveLength(2679);
    expect(conUbicacion.every((c) => c.pr === "centro" || c.pr === "municipio" || c.pr === "entidad")).toBe(true);

    // Galicia conserva las coordenadas exactas publicadas por la Xunta.
    const galiciaExacta = indice.centros.filter((c) => c.c === "galicia" && c.pr === "centro");
    expect(galiciaExacta).toHaveLength(184);
    // El resto de centros con ubicación usan centroide de municipio o entidad.
    expect(indice.centros.some((c) => c.c === "madrid" && c.pr === "municipio")).toBe(true);
  });

  it("filtra por radio en línea recta y ordena por distancia", () => {
    const origen = origenDe("m-28079"); // Madrid
    const r = consultarCerca(indice, { origen, radioKm: 10 });
    expect(r.totales.centrosEnRadio).toBeGreaterThan(10);
    expect(r.centros.every((c) => c.distanciaKm <= 10)).toBe(true);
    for (let i = 1; i < r.centros.length; i += 1) {
      expect(r.centros[i - 1]!.distanciaKm).toBeLessThanOrEqual(r.centros[i]!.distanciaKm);
    }
    expect(r.centros.every((c) => c.ofertas.length > 0)).toBe(true);
    expect(r.origen.nombre).toBe("Madrid");
    expect(r.cobertura.centros).toBe(2694);

    // Radio mayor incluye más centros.
    const r50 = consultarCerca(indice, { origen, radioKm: 50 });
    expect(r50.totales.centrosEnRadio).toBeGreaterThan(r.totales.centrosEnRadio);
  });

  it("cruza límites de comunidad autónoma (Alcalá de Henares → Guadalajara y Madrid)", () => {
    const alcala = buscarLocalidades(getEntradasLocalidad(), "alcala de henares", 1)[0]!;
    expect(alcala.provincia).toBe("Madrid");
    const r = consultarCerca(indice, {
      origen: { ...alcala, tipo: alcala.tipo },
      radioKm: 25,
      porPagina: 30,
    });
    const comunidades = new Set(r.centros.map((c) => c.comunidadId));
    expect(comunidades.has("madrid")).toBe(true);
    // Guadalajara capital está a ~22 km en línea recta de Alcalá de Henares.
    expect(comunidades.has("castilla-la-mancha")).toBe(true);
    expect(r.centros.every((c) => c.distanciaKm <= 25)).toBe(true);
    expect(r.centros.some((c) => c.comunidadId === "castilla-la-mancha")).toBe(true);
  });

  it("acepta códigos postales como origen", () => {
    const cp = origenDe("cp-28001");
    expect(cp.tipo).toBe("cp");
    const r = consultarCerca(indice, { origen: cp, radioKm: 10 });
    expect(r.totales.centrosEnRadio).toBeGreaterThan(0);
    expect(r.origen.tipo).toBe("cp");
  });

  it("aplica filtros de grado y familia sin romper la lista de centros", () => {
    const origen = origenDe("m-28079");
    const r = consultarCerca(indice, { origen, radioKm: 25, grado: "basico" });
    expect(r.totales.centrosEnRadio).toBeGreaterThan(0);
    expect(r.centros.every((c) => c.ofertas.every((o) => o.grado === "basico"))).toBe(true);
    expect(r.centros.every((c) => c.ofertasTotal === c.ofertas.length)).toBe(true);

    const todos = consultarCerca(indice, { origen, radioKm: 25 });
    const familia = consultarCerca(indice, { origen, radioKm: 25, familia: "Sanidad", porPagina: 30 });
    expect(familia.centros.every((c) => c.ofertas.every((o) => o.familiaProfesional === "Sanidad"))).toBe(true);
    expect(familia.totales.centrosEnRadio).toBeLessThanOrEqual(todos.totales.centrosEnRadio);
    expect(familia.totales.centrosEnRadio).toBeGreaterThan(0);
  });

  it("pagina por centros y conserva el total", () => {
    const origen = origenDe("m-28079");
    const p1 = consultarCerca(indice, { origen, radioKm: 50, porPagina: 5, pagina: 1 });
    const p2 = consultarCerca(indice, { origen, radioKm: 50, porPagina: 5, pagina: 2 });
    expect(p1.centros).toHaveLength(5);
    expect(p1.totales.centrosMostrados).toBe(5);
    expect(p1.totales.hayMas).toBe(true);
    expect(p2.totales.centrosMostrados).toBe(5);
    expect(p2.centros[0]!.codigoCentro).not.toBe(p1.centros[0]!.codigoCentro);
    expect(p1.totales.centrosEnRadio).toBe(p2.totales.centrosEnRadio);
    // Página fuera de rango se limita a la última.
    const ultima = consultarCerca(indice, { origen, radioKm: 50, porPagina: 5, pagina: 9999 });
    expect(ultima.totales.pagina).toBe(p1.totales.paginas);
  });

  it("mantiene escalas autonómicas originales en las ofertas", () => {
    const origen = origenDe("m-28079");
    const r = consultarCerca(indice, { origen, radioKm: 25 });
    const ofertas = r.centros.flatMap((c) => c.ofertas);
    expect(ofertas.every((o) => o.escalaMaxima >= 10 && o.escalaMaxima <= 100)).toBe(true);
    // En Madrid conviven escalas 16 (Grado Básico) y 28 (GM/GS).
    expect(new Set(ofertas.map((o) => o.escalaMaxima)).size).toBeGreaterThan(1);
  });

  it("cada oferta enlaza a un registro real de su comunidad (para «Ver ficha»)", () => {
    const origen = origenDe("m-28079");
    const r = consultarCerca(indice, { origen, radioKm: 25, porPagina: 30 });
    let comprobadas = 0;
    const idsPorComunidad = new Map<string, Set<string>>();
    for (const centro of r.centros) {
      let ids = idsPorComunidad.get(centro.comunidadId);
      if (!ids) {
        ids = new Set(getRegistrosComunidad(centro.comunidadId).map((reg) => reg.id));
        idsPorComunidad.set(centro.comunidadId, ids);
      }
      for (const oferta of centro.ofertas) {
        expect(ids.has(oferta.registroId), `${centro.nombre} · ${oferta.ciclo}`).toBe(true);
        comprobadas += 1;
      }
    }
    expect(comprobadas).toBeGreaterThan(20);
  });

  it("no incluye centros sin coordenadas en el filtro por radio", () => {
    const origen = origenDe("m-28079");
    const r = consultarCerca(indice, { origen, radioKm: 100, porPagina: 30 });
    const sinUbicacion = indice.centros.filter((c) => c.lat === null);
    expect(sinUbicacion).toHaveLength(15);
    const codigosSinUbicacion = new Set(sinUbicacion.map((c) => `${c.c}|${c.id}`));
    expect(
      r.centros.some((c) => codigosSinUbicacion.has(`${c.comunidadId}|${c.codigoCentro}`)),
    ).toBe(false);
    expect(r.centros.every((c) => Number.isFinite(c.distanciaKm) && c.distanciaKm <= 100)).toBe(true);
    expect(r.avisos.sinUbicacionEnCatalogo).toBe(15);
  });
});
