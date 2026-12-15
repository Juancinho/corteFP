import { describe, expect, it } from "vitest";

import { GET } from "@/app/api/busqueda/route";
import { ALIAS_CICLOS, ALIAS_GRADOS } from "@/data/alias-ciclos";
import { getCatalogoCiclos, getRegistrosComunidad, getSearchIndex } from "@/data/repository";
import { nombreCortoOficial } from "@/lib/catalogo";
import {
  aplicarFiltros,
  FILTROS_VACIOS,
  getDisponibilidadFiltros,
  normalizarTexto,
} from "@/lib/fp-utils";
import { analizarConsulta } from "@/lib/search-aliases";
import { buscarEnIndiceConTotal } from "@/lib/search";
import type { SearchIndexItem } from "@/types/fp";

const tituloCortoDe = (titulo: string): string => normalizarTexto(nombreCortoOficial(titulo));
const haystackDe = (item: SearchIndexItem): string =>
  normalizarTexto(`${item.titulo} ${item.subtitulo} ${item.keywords}`);

describe("diccionario de siglas y abreviaturas de FP", () => {
  it("todas las claves están normalizadas y no se repiten entre ciclos y grados", () => {
    const claves = [
      ...ALIAS_CICLOS.flatMap((def) => def.claves),
      ...ALIAS_GRADOS.flatMap((def) => def.claves),
    ];
    expect(new Set(claves).size).toBe(claves.length);
    for (const clave of claves) expect(normalizarTexto(clave)).toBe(clave);
  });

  it("cada alias de ciclo apunta a un único ciclo oficial del catálogo", () => {
    const catalogo = getCatalogoCiclos();
    for (const def of ALIAS_CICLOS) {
      const objetivo = normalizarTexto(def.nombreCorto);
      const coincidencias = catalogo.filter(
        (ciclo) => ciclo.grado === def.grado && normalizarTexto(ciclo.nombreCorto) === objetivo,
      );
      expect(coincidencias, `${def.alias} → ${def.nombreCorto} (${def.grado})`).toHaveLength(1);
    }
  });

  it("los alias de nivel apuntan a grados existentes", () => {
    const grados = new Set(ALIAS_GRADOS.map((def) => def.grado));
    expect(grados).toEqual(new Set(["superior", "medio", "basico"]));
  });
});

describe("búsqueda global con siglas", () => {
  it("cada sigla de ciclo exacta devuelve solo los ciclos oficiales correspondientes", () => {
    const indice = getSearchIndex();
    for (const def of ALIAS_CICLOS) {
      const clave = normalizarTexto(def.nombreCorto);
      const esperados = indice.filter(
        (item) =>
          item.tipo === "ciclo" &&
          item.grado === def.grado &&
          tituloCortoDe(item.titulo).includes(clave),
      );
      expect(esperados.length, def.alias).toBeGreaterThan(0);

      const variantes = [
        def.alias,
        def.alias.toLowerCase(),
        `  ${def.alias.toLowerCase()}  `,
        `${def.alias},`,
      ];
      for (const variante of variantes) {
        const { items, total, interpretacion } = buscarEnIndiceConTotal(indice, variante, 40);
        expect(total, `${def.alias} con «${variante}»`).toBe(esperados.length);
        expect(items.length).toBe(Math.min(esperados.length, 40));
        expect(
          items.every(
            (item) =>
              item.tipo === "ciclo" &&
              item.grado === def.grado &&
              tituloCortoDe(item.titulo).includes(clave),
          ),
          `${def.alias} con «${variante}»`,
        ).toBe(true);
        expect(interpretacion?.[0]).toMatchObject({
          alias: def.alias,
          etiqueta: def.nombreCorto,
          tipo: "ciclo",
        });
      }
    }
  });

  it("reconoce ejemplos concretos: DAM, DAW, ASIR, TCAE y SMR", () => {
    const indice = getSearchIndex();
    const cuentaCiclos = (nombre: string): number =>
      indice.filter(
        (item) =>
          item.tipo === "ciclo" &&
          tituloCortoDe(item.titulo).includes(normalizarTexto(nombre)),
      ).length;

    const dam = buscarEnIndiceConTotal(indice, "DAM", 40);
    expect(dam.total).toBe(cuentaCiclos("Desarrollo de Aplicaciones Multiplataforma"));
    expect(dam.total).toBeGreaterThan(0);
    expect(
      dam.items.every((item) =>
        item.titulo.includes("Desarrollo de Aplicaciones Multiplataforma"),
      ),
    ).toBe(true);
    expect(dam.interpretacion).toEqual([
      {
        alias: "DAM",
        etiqueta: "Desarrollo de Aplicaciones Multiplataforma",
        tipo: "ciclo",
      },
    ]);

    const daw = buscarEnIndiceConTotal(indice, "DAW", 40);
    expect(daw.total).toBe(cuentaCiclos("Desarrollo de Aplicaciones Web"));
    expect(daw.items.every((item) => item.titulo.includes("Desarrollo de Aplicaciones Web"))).toBe(
      true,
    );

    const asir = buscarEnIndiceConTotal(indice, "asir", 40);
    expect(asir.total).toBe(cuentaCiclos("Administración de Sistemas Informáticos en Red"));
    expect(
      asir.items.every((item) =>
        item.titulo.includes("Administración de Sistemas Informáticos en Red"),
      ),
    ).toBe(true);

    const tcae = buscarEnIndiceConTotal(indice, "TCAE", 40);
    expect(tcae.total).toBe(cuentaCiclos("Cuidados Auxiliares de Enfermería"));
    expect(
      tcae.items.every((item) => item.titulo.includes("Cuidados Auxiliares de Enfermería")),
    ).toBe(true);

    const smr = buscarEnIndiceConTotal(indice, "smr", 40);
    expect(smr.total).toBe(cuentaCiclos("Sistemas Microinformáticos y Redes"));
    expect(
      smr.items.every((item) => item.titulo.includes("Sistemas Microinformáticos y Redes")),
    ).toBe(true);
  });

  it("tolera acentos, mayúsculas, espacios, signos e iniciales separadas", () => {
    const indice = getSearchIndex();
    const dam = buscarEnIndiceConTotal(indice, "DAM", 40);
    expect(buscarEnIndiceConTotal(indice, "  dám  ", 40).total).toBe(dam.total);
    expect(buscarEnIndiceConTotal(indice, "D.A.M.", 40).total).toBe(dam.total);
    expect(buscarEnIndiceConTotal(indice, "d a m", 40).total).toBe(dam.total);

    const daw = buscarEnIndiceConTotal(indice, "D.A.W.", 40);
    expect(daw.interpretacion?.[0]?.alias).toBe("DAW");
    expect(daw.items.every((item) => item.titulo.includes("Desarrollo de Aplicaciones Web"))).toBe(true);

    const tcae = buscarEnIndiceConTotal(indice, "T.C.A.E.", 40);
    expect(tcae.interpretacion?.[0]?.alias).toBe("TCAE");
    expect(tcae.total).toBeGreaterThan(0);

    const gs = buscarEnIndiceConTotal(indice, "g.s.", 40);
    expect(gs.interpretacion?.[0]).toMatchObject({ alias: "GS", etiqueta: "Grado Superior", tipo: "grado" });
    expect(gs.items.every((item) => item.grado === "superior")).toBe(true);
  });

  it("no activa siglas por coincidencia parcial ni por subcadena", () => {
    expect(analizarConsulta("da").usaAlias).toBe(false);
    expect(analizarConsulta("dawx").usaAlias).toBe(false);
    expect(analizarConsulta("damn").usaAlias).toBe(false);
    const indice = getSearchIndex();
    expect(buscarEnIndiceConTotal(indice, "dawx", 40).total).toBe(0);
  });

  it("combina varias siglas de ciclo en OR y los términos libres en AND", () => {
    const indice = getSearchIndex();
    const dam = buscarEnIndiceConTotal(indice, "DAM", 40);
    const daw = buscarEnIndiceConTotal(indice, "DAW", 40);
    const unionEsperada = indice.filter(
      (item) =>
        item.tipo === "ciclo" &&
        (tituloCortoDe(item.titulo).includes("desarrollo de aplicaciones multiplataforma") ||
          tituloCortoDe(item.titulo).includes("desarrollo de aplicaciones web")),
    ).length;

    for (const consulta of ["DAM/DAW", "dam daw", "DAM o DAW", "D.A.W. o D.A.M."]) {
      const resultado = buscarEnIndiceConTotal(indice, consulta, 40);
      expect(resultado.total, consulta).toBe(unionEsperada);
      // Las dobles titulaciones DAM + DAW cuentan una sola vez en la unión.
      expect(resultado.total, consulta).toBeLessThanOrEqual(dam.total + daw.total);
      expect(
        resultado.items.every(
          (item) =>
            item.tipo === "ciclo" &&
            (item.titulo.includes("Desarrollo de Aplicaciones Multiplataforma") ||
              item.titulo.includes("Desarrollo de Aplicaciones Web")),
        ),
        consulta,
      ).toBe(true);
      expect(resultado.interpretacion?.map((item) => item.alias).sort()).toEqual(["DAM", "DAW"]);
    }

    const damMadrid = buscarEnIndiceConTotal(indice, "DAM Madrid", 40);
    expect(damMadrid.total).toBeGreaterThan(0);
    expect(
      damMadrid.items.every(
        (item) =>
          item.titulo.includes("Desarrollo de Aplicaciones Multiplataforma") &&
          haystackDe(item).includes("madrid"),
      ),
    ).toBe(true);
    expect(buscarEnIndiceConTotal(indice, "madrid dam", 40).total).toBe(damMadrid.total);
    expect(buscarEnIndiceConTotal(indice, "DAM GM", 40).total).toBe(0);
    expect(buscarEnIndiceConTotal(indice, "DAM GS", 40).total).toBe(dam.total);
  });

  it("interpreta GS, GM, GB y sus variantes como filtro de grado sin ruido de «Acceso GS»", () => {
    const indice = getSearchIndex();
    const gs = buscarEnIndiceConTotal(indice, "GS", 40);
    const esperadosSuperior = indice.filter((item) => item.tipo === "ciclo" && item.grado === "superior");
    expect(gs.total).toBe(esperadosSuperior.length);
    expect(esperadosSuperior.length).toBeGreaterThan(0);
    expect(gs.items.every((item) => item.tipo === "ciclo" && item.grado === "superior")).toBe(true);
    expect(gs.items.some((item) => normalizarTexto(item.titulo).includes("acceso gs"))).toBe(false);
    expect(buscarEnIndiceConTotal(indice, "CFGS", 40).total).toBe(gs.total);

    const gm = buscarEnIndiceConTotal(indice, "GM", 40);
    expect(gm.total).toBeGreaterThan(0);
    expect(gm.items.every((item) => item.tipo === "ciclo" && item.grado === "medio")).toBe(true);
    expect(buscarEnIndiceConTotal(indice, "CFGM", 40).total).toBe(gm.total);

    const gb = buscarEnIndiceConTotal(indice, "GB", 40);
    expect(gb.total).toBeGreaterThan(0);
    expect(gb.items.every((item) => item.tipo === "ciclo" && item.grado === "basico")).toBe(true);
    expect(buscarEnIndiceConTotal(indice, "CFGB", 40).total).toBe(gb.total);
    expect(buscarEnIndiceConTotal(indice, "FPB", 40).total).toBe(gb.total);

    const gsInformatica = buscarEnIndiceConTotal(indice, "GS informática", 40);
    expect(gsInformatica.total).toBeGreaterThan(0);
    expect(
      gsInformatica.items.every(
        (item) =>
          item.grado === "superior" && haystackDe(item).includes("informatica"),
      ),
    ).toBe(true);
  });
});

describe("la API de búsqueda expone la interpretación de las siglas", () => {
  it("responde con resultados de ciclo e interpretación para DAM", async () => {
    const res = await GET(new Request("http://localhost/api/busqueda?q=DAM"));
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      items: SearchIndexItem[];
      total: number;
      modo: string;
      interpretacion?: { alias: string; etiqueta: string; tipo: string }[];
    };
    expect(data.modo).toBe("busqueda");
    expect(data.total).toBeGreaterThan(0);
    expect(data.items.length).toBeGreaterThan(0);
    expect(data.items.every((item) => item.tipo === "ciclo")).toBe(true);
    expect(data.interpretacion?.[0]).toEqual({
      alias: "DAM",
      etiqueta: "Desarrollo de Aplicaciones Multiplataforma",
      tipo: "ciclo",
    });
  });

  it("sin consulta mantiene las sugerencias curadas sin interpretación", async () => {
    const res = await GET(new Request("http://localhost/api/busqueda"));
    const data = (await res.json()) as { modo: string; items: SearchIndexItem[]; interpretacion?: unknown };
    expect(data.modo).toBe("sugerencias");
    expect(data.items.length).toBeLessThan(25);
    expect(data.interpretacion).toBeUndefined();
  });
});

describe("los filtros locales también reconocen las siglas", () => {
  it("aplicarFiltros y getDisponibilidadFiltros equiparan DAM con el nombre oficial", () => {
    const registros = getRegistrosComunidad("madrid");
    const porSigla = aplicarFiltros(registros, { ...FILTROS_VACIOS, q: "DAM" });
    const porNombre = aplicarFiltros(registros, {
      ...FILTROS_VACIOS,
      q: "Desarrollo de Aplicaciones Multiplataforma",
    });
    expect(porSigla.length).toBeGreaterThan(0);
    expect(porSigla.length).toBe(porNombre.length);
    expect(
      porSigla.every((r) => normalizarTexto(r.ciclo.nombre).includes("desarrollo de aplicaciones multiplataforma")),
    ).toBe(true);

    const porGrado = aplicarFiltros(registros, { ...FILTROS_VACIOS, q: "GS" });
    const soloSuperior = aplicarFiltros(registros, { ...FILTROS_VACIOS, grado: "superior" });
    expect(porGrado.length).toBeGreaterThan(0);
    expect(porGrado.length).toBe(soloSuperior.length);
    expect(porGrado.every((r) => r.ciclo.grado === "superior")).toBe(true);

    const disponibilidadSigla = getDisponibilidadFiltros(registros, { ...FILTROS_VACIOS, q: "DAM" });
    const disponibilidadNombre = getDisponibilidadFiltros(registros, {
      ...FILTROS_VACIOS,
      q: "Desarrollo de Aplicaciones Multiplataforma",
    });
    expect(disponibilidadSigla.provincias).toEqual(disponibilidadNombre.provincias);
    expect(disponibilidadSigla.familias).toEqual(disponibilidadNombre.familias);
  });
});
