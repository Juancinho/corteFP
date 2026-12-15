import { describe, expect, it } from "vitest";

import { getAllRegistrosCargados, getRegistrosPorClavesPreferencia } from "@/data/repository";
import { buildRegistroId, compararNotaConUsuario } from "@/lib/fp-utils";
import {
  CLAVE_PREFERENCIA_REGEX,
  MAX_CLAVES_URL,
  MAX_LISTA,
  agregarPreferencia,
  calcularMargen,
  codificarListaUrl,
  construirIndicePreferencias,
  crearPreferencia,
  decodificarListaUrl,
  depurarNotas,
  elegirRegistroVigente,
  fusionarPreferencias,
  getBaseClavePreferencia,
  getClaveNota,
  getClavePreferencia,
  getEscalaDeClaveNota,
  getEtiquetaClaveNota,
  getNotasUsadas,
  leerListaGuardada,
  moverElemento,
  serializarLista,
  validarNota,
} from "@/lib/lista-preferencias";
import { esRegistroAdmision, esObjeto } from "@/lib/registro-validacion";
import type { RegistroAdmision, RegistroFP } from "@/types/fp";
import type { PreferenciaItem } from "@/types/lista";

function crearRegistro(overrides: {
  comunidadId?: RegistroAdmision["comunidadId"];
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
  curso?: string;
  adjudicacion?: string;
  localidad?: string;
} = {}): RegistroAdmision {
  const nota = overrides.nota === undefined ? 8 : overrides.nota;
  return {
    comunidadId: overrides.comunidadId ?? "galicia",
    provincia: "A Coruña",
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
      curso: overrides.curso ?? "2025-2026",
      adjudicacion: overrides.adjudicacion ?? "Adjudicación publicada",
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

function comoFP(registro: RegistroAdmision, id = "r-test", isSampleData = false): RegistroFP {
  return { ...registro, id, isSampleData };
}

function preferencia(registro: RegistroAdmision, capturadoEl = "2026-12-15"): PreferenciaItem {
  return crearPreferencia(comoFP(registro), "Galicia", capturadoEl);
}

describe("clave de preferencia", () => {
  it("es determinista, normaliza y cumple el formato compacto", () => {
    const a = crearRegistro();
    const b = crearRegistro({ via: "  BACHILLERATO  ", centro: "Otro nombre" });
    expect(getClavePreferencia(a)).toBe(getClavePreferencia(b));
    expect(getClavePreferencia(a)).toMatch(CLAVE_PREFERENCIA_REGEX);
    expect(getClavePreferencia(a)).toHaveLength(16);
    expect(getBaseClavePreferencia(a)).toContain("galicia|15015307|ifc303|superior|presencial|manana|bachillerato");
  });

  it("no cambia con el curso, la adjudicación, la nota ni la fuente", () => {
    const base = getClavePreferencia(crearRegistro());
    expect(getClavePreferencia(crearRegistro({ curso: "2026-2027" }))).toBe(base);
    expect(getClavePreferencia(crearRegistro({ adjudicacion: "Adjudicación definitiva" }))).toBe(base);
    expect(getClavePreferencia(crearRegistro({ nota: 9.5 }))).toBe(base);
    expect(getClavePreferencia(crearRegistro({ nota: null, estado: "sin_corte_vacantes" }))).toBe(base);
  });

  it("cambia con comunidad, centro, ciclo, grado, modalidad, turno o vía", () => {
    const base = getClavePreferencia(crearRegistro());
    const variantes: RegistroAdmision[] = [
      crearRegistro({ comunidadId: "madrid" }),
      crearRegistro({ codigoCentro: "15015308" }),
      crearRegistro({ codigoCiclo: "IFC304" }),
      crearRegistro({ grado: "medio" }),
      crearRegistro({ modalidad: "dual" }),
      crearRegistro({ turno: "tarde" }),
      crearRegistro({ via: "ESO" }),
    ];
    for (const variante of variantes) {
      expect(getClavePreferencia(variante)).not.toBe(base);
    }
  });

  it("produce 23.974 claves únicas con los datos reales", () => {
    const registros = getAllRegistrosCargados();
    expect(registros.length).toBe(23974);
    const claves = new Set(registros.map((registro) => getClavePreferencia(registro)));
    expect(claves.size).toBe(registros.length);
    for (const clave of claves) expect(clave).toMatch(CLAVE_PREFERENCIA_REGEX);
  });

  it("conserva el id actual de registro para enlaces ?registro=", () => {
    const registro = comoFP(crearRegistro(), "r-test");
    const item = crearPrefenciaSeguro(registro);
    expect(item.id).toBe(buildRegistroId(registro));
    expect(item.registro.id).toBe(buildRegistroId(registro));
  });
});

function crearPrefenciaSeguro(registro: RegistroFP): PreferenciaItem {
  return crearPreferencia(registro, "Galicia", "2026-12-15");
}

describe("lista: agregar, fusionar y mover", () => {
  it("añade al final y actualiza en su posición si la clave ya existe", () => {
    const a = preferencia(crearRegistro({ codigoCiclo: "A" }));
    const b = preferencia(crearRegistro({ codigoCiclo: "B" }));
    const primera = agregarPreferencia([], a);
    expect(primera.estado).toBe("anadida");
    const segunda = agregarPreferencia(primera.items, b);
    expect(segunda.items.map((item) => item.clave)).toEqual([a.clave, b.clave]);

    const bOtroCurso = preferencia(crearRegistro({ codigoCiclo: "B", curso: "2026-2027" }));
    const actualizada = agregarPreferencia(segunda.items, bOtroCurso);
    expect(actualizada.estado).toBe("actualizada");
    expect(actualizada.items.map((item) => item.clave)).toEqual([a.clave, b.clave]);
    expect(actualizada.items[1]!.registro.admision.curso).toBe("2026-2027");
  });

  it("rechaza añadir cuando la lista está llena", () => {
    const llena = Array.from({ length: MAX_LISTA }, (_, i) =>
      preferencia(crearRegistro({ codigoCiclo: `C${i}` })),
    );
    const nueva = preferencia(crearRegistro({ codigoCiclo: "NUEVO" }));
    const resultado = agregarPreferencia(llena, nueva);
    expect(resultado.estado).toBe("llena");
    expect(resultado.items).toHaveLength(MAX_LISTA);
  });

  it("fusiona sin duplicar, conserva el orden y respeta el máximo", () => {
    const actuales = [preferencia(crearRegistro({ codigoCiclo: "A" }))];
    const entrantes = [
      preferencia(crearRegistro({ codigoCiclo: "A" })),
      preferencia(crearRegistro({ codigoCiclo: "B" })),
      preferencia(crearRegistro({ codigoCiclo: "B" })),
      preferencia(crearRegistro({ codigoCiclo: "C" })),
    ];
    const resultado = fusionarPreferencias(actuales, entrantes, 2);
    expect(resultado.items.map((item) => item.registro.ciclo.codigoCiclo)).toEqual(["A", "B"]);
    expect(resultado.anadidos).toBe(1);
    expect(resultado.duplicados).toBe(2);
    expect(resultado.noCaben).toBe(1);
  });

  it("mueve elementos sin mutar el array y tolera índices fuera de rango", () => {
    const items = ["a", "b", "c", "d"];
    expect(moverElemento(items, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moverElemento(items, 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(moverElemento(items, 2, 2)).toBe(items);
    expect(moverElemento(items, -1, 2)).toBe(items);
    expect(moverElemento(items, 0, 9)).toBe(items);
    expect(moverElemento(items, 0.5, 1)).toBe(items);
    expect(items).toEqual(["a", "b", "c", "d"]);
  });
});

describe("notas por escala y margen", () => {
  it("asigna la clave de nota común sobre 10 y por comunidad para el resto", () => {
    const gallego = crearRegistro({ escala: 10, nota: 7 });
    const madrid = crearRegistro({ comunidadId: "madrid", escala: 28, nota: 21.44 });
    const cylMedio = crearRegistro({ comunidadId: "castilla-y-leon", escala: 16, nota: 12 });
    const madridBasico = crearRegistro({ comunidadId: "madrid", grado: "basico", escala: 16, nota: 10 });
    expect(getClaveNota(comoFP(gallego))).toBe("10");
    expect(getClaveNota(comoFP(madrid))).toBe("madrid:28");
    expect(getClaveNota(comoFP(cylMedio))).toBe("castilla-y-leon:16");
    expect(getClaveNota(comoFP(madridBasico))).toBe("madrid:16");
    expect(getEscalaDeClaveNota("10")).toBe(10);
    expect(getEscalaDeClaveNota("madrid:28")).toBe(28);
    expect(getEscalaDeClaveNota("mala")).toBeNull();
  });

  it("valida notas con coma decimal y rango de la escala", () => {
    expect(validarNota(28, "21,44")).toEqual({ ok: true, valor: 21.44 });
    expect(validarNota(10, "7,405")).toEqual({ ok: true, valor: 7.41 });
    expect(validarNota(28, "28")).toEqual({ ok: true, valor: 28 });
    expect(validarNota(28, "0")).toEqual({ ok: true, valor: 0 });
    expect(validarNota(28, "28,01").ok).toBe(false);
    expect(validarNota(28, "-1").ok).toBe(false);
    expect(validarNota(28, "abc").ok).toBe(false);
    expect(validarNota(28, "").ok).toBe(false);
  });

  it("calcula el margen solo en la escala del registro y coincide con compararNotaConUsuario", () => {
    const madrid = comoFP(crearRegistro({ comunidadId: "madrid", escala: 28, nota: 21.44 }));
    const notas = { "madrid:28": 22.68 };
    const margen = calcularMargen(madrid, notas);
    expect(margen.tipo).toBe("margen");
    if (margen.tipo === "margen") {
      const esperado = compararNotaConUsuario(madrid, 22.68, 28, true);
      expect(margen.estado).toBe(esperado.estado);
      expect(margen.diferencia).toBe(esperado.diferencia);
      expect(margen.escala).toBe(28);
      expect(margen.nota).toBe(22.68);
    }

    const enLimite = calcularMargen(madrid, { "madrid:28": 21.6 });
    expect(enLimite.tipo).toBe("margen");
    if (enLimite.tipo === "margen") expect(enLimite.estado).toBe("ambar");

    const porEncima = calcularMargen(madrid, { "madrid:28": 20 });
    expect(porEncima.tipo).toBe("margen");
    if (porEncima.tipo === "margen") expect(porEncima.estado).toBe("rojo");
  });

  it("no usa notas de otra escala ni inventa margen sin corte", () => {
    const madrid = comoFP(crearRegistro({ comunidadId: "madrid", escala: 28, nota: 21.44 }));
    expect(calcularMargen(madrid, { "10": 7.5 })).toEqual({
      tipo: "sin_nota",
      clave: "madrid:28",
      escala: 28,
    });
    const cyl = comoFP(
      crearRegistro({ comunidadId: "castilla-y-leon", escala: 16, nota: 10 }),
    );
    expect(calcularMargen(cyl, { "madrid:16": 12 })).toEqual({
      tipo: "sin_nota",
      clave: "castilla-y-leon:16",
      escala: 16,
    });

    const sinCorte = comoFP(
      crearRegistro({ nota: null, estado: "sin_corte_vacantes" }),
    );
    expect(calcularMargen(sinCorte, { "10": 9 })).toEqual({ tipo: "sin_corte" });
  });

  it("depura notas de escalas ausentes o valores fuera de rango y lista las usadas", () => {
    const madrid = preferencia(crearRegistro({ comunidadId: "madrid", escala: 28, nota: 21.44 }));
    const andaluz = preferencia(crearRegistro({ comunidadId: "andalucia", escala: 10, nota: 7 }));
    const items = [madrid, andaluz];
    const notas = depurarNotas(items, {
      "10": 7.4,
      "madrid:28": 22,
      "la-rioja:70": 60,
      "madrid:28-bis": 3,
    });
    expect(notas).toEqual({ "10": 7.4, "madrid:28": 22 });
    expect(notas).not.toHaveProperty("la-rioja:70");
    const usadas = getNotasUsadas(items, notas);
    expect(usadas.map((nota) => nota.clave)).toEqual(["10", "madrid:28"]);
    expect(usadas[0]!.etiqueta).toBe("Sobre 10");
    expect(usadas[1]!.etiqueta).toContain("Madrid");
  });
});

describe("persistencia y validación ligera", () => {
  it("serializa y lee una lista v1 conservando orden, claves y notas", () => {
    const a = preferencia(crearRegistro({ codigoCiclo: "A" }));
    const b = preferencia(crearRegistro({ codigoCiclo: "B", escala: 28, comunidadId: "madrid" }));
    const raw = serializarLista([a, b], { "10": 7.4, "madrid:28": 21.44, "madrid:70": 50 });
    const leido = leerListaGuardada(raw, "2026-12-15");
    expect(leido.estado).toBe("ok");
    expect(leido.items.map((item) => item.clave)).toEqual([a.clave, b.clave]);
    expect(leido.notas).toEqual({ "10": 7.4, "madrid:28": 21.44 });
    const parsed = JSON.parse(raw) as { v: number; actualizadoEl: string };
    expect(parsed.v).toBe(1);
    expect(typeof parsed.actualizadoEl).toBe("string");
  });

  it("trata la ausencia de datos como lista vacía y el JSON ilegible como corrupto", () => {
    expect(leerListaGuardada(null).estado).toBe("vacia");
    expect(leerListaGuardada("").estado).toBe("vacia");
    expect(leerListaGuardada("{no es json").estado).toBe("corrupta");
    expect(leerListaGuardada("42").estado).toBe("corrupta");
    expect(leerListaGuardada(JSON.stringify({ v: 1, items: "no" })).estado).toBe("corrupta");
  });

  it("no interpreta ni sobrescribe versiones futuras", () => {
    const futuro = JSON.stringify({ v: 2, items: [{ clave: "x" }], notas: {} });
    expect(leerListaGuardada(futuro)).toEqual({
      estado: "incompatible",
      items: [],
      notas: {},
    });
  });

  it("migra un array legado y recalcula claves e id", () => {
    const registro = comoFP(crearRegistro(), "id-manipulado");
    const legado = JSON.stringify([
      {
        clave: "p-inventada",
        id: "falso",
        registro: { ...registro, id: "otro-falso" },
        comunidadNombre: "Nombre falso",
      },
    ]);
    const leido = leerListaGuardada(legado, "2026-12-15");
    expect(leido.estado).toBe("migrada");
    expect(leido.items).toHaveLength(1);
    const item = leido.items[0]!;
    expect(item.clave).toBe(getClavePreferencia(registro));
    expect(item.id).toBe(buildRegistroId(registro));
    expect(item.comunidadNombre).toBe("Galicia");
    expect(item.capturadoEl).toBe("2026-12-15");
  });

  it("descarta elementos inválidos, duplica claves y recorta a 20", () => {
    const validos = Array.from({ length: 22 }, (_, i) =>
      preferencia(crearRegistro({ codigoCiclo: `C${i}` })),
    );
    const bruto = {
      v: 1,
      items: [
        { registro: { ...crearRegistro(), ciclo: { ...crearRegistro().ciclo, grado: "inventado" } } },
        { registro: crearRegistro({ nota: null, estado: "con_corte" }) },
        null,
        "basura",
        ...validos.map((item) => ({ ...item, clave: "p-manipulada", id: "manipulado" })),
      ],
      notas: { "10": 7.5, "madrid:28": 30 },
    };
    const leido = leerListaGuardada(JSON.stringify(bruto));
    expect(leido.estado).toBe("ok");
    expect(leido.items).toHaveLength(MAX_LISTA);
    expect(leido.items[0]!.clave).toMatch(CLAVE_PREFERENCIA_REGEX);
    expect(leido.items[0]!.id).toBe(buildRegistroId(validos[0]!.registro));
    expect(leido.notas).toEqual({ "10": 7.5 });
  });

  it("valida la forma de un registro guardado con la comprobación ligera", () => {
    expect(esObjeto(null)).toBe(false);
    expect(esRegistroAdmision(crearRegistro())).toBe(true);
    expect(esRegistroAdmision(crearRegistro({ nota: null, estado: "con_corte" }))).toBe(false);
    expect(esRegistroAdmision(crearRegistro({ nota: 7, estado: "sin_corte_vacantes" }))).toBe(false);
    expect(esRegistroAdmision(crearRegistro({ nota: 11, escala: 10 }))).toBe(false);
    expect(esRegistroAdmision(crearRegistro({ escala: 0 }))).toBe(false);
    expect(esRegistroAdmision({ ...crearRegistro(), centro: { nombre: "X", codigoCentro: "1", titularidad: "privado" } })).toBe(false);
    expect(
      esRegistroAdmision({
        ...crearRegistro(),
        admision: { ...crearRegistro().admision, fuente: { nombre: "x", url: "y", fechaActualizacion: "ayer" } },
      }),
    ).toBe(false);
  });
});

describe("URL para compartir", () => {
  const items = Array.from({ length: 20 }, (_, i) =>
    preferencia(crearRegistro({ codigoCiclo: `C${i}` })),
  );

  it("codifica 20 claves en orden con una longitud contenida", () => {
    const codificado = codificarListaUrl(items);
    expect(codificado).not.toBeNull();
    // 2 ("1.") + 20 × 16 + 19 comas = 341; en la URL, "l=" añade 2 más.
    expect(codificado!.length).toBe(341);
    expect(codificado!.startsWith("1.")).toBe(true);
    expect(codificarListaUrl([])).toBeNull();
    const decodificado = decodificarListaUrl(codificado);
    expect(decodificado).toEqual({
      estado: "ok",
      claves: items.map((item) => item.clave),
      ignoradas: 0,
      duplicadas: 0,
      sobrantes: 0,
    });
  });

  it("tolera basura, duplicados y sobrantes sin romper el orden", () => {
    const claves = [
      ...items.map((item) => item.clave),
      preferencia(crearRegistro({ codigoCiclo: "EXTRA1" })).clave,
      preferencia(crearRegistro({ codigoCiclo: "EXTRA2" })).clave,
    ];
    const raw = `1.,${claves[0]},${claves[0]},INVALIDA,${claves.slice(1).join(",")},p-zzzz`;
    const resultado = decodificarListaUrl(raw);
    expect(resultado.estado).toBe("ok");
    if (resultado.estado === "ok") {
      expect(resultado.claves).toHaveLength(MAX_CLAVES_URL);
      expect(resultado.claves[0]).toBe(claves[0]);
      expect(resultado.duplicadas).toBe(1);
      expect(resultado.ignoradas).toBe(2);
      expect(resultado.sobrantes).toBe(2);
    }
  });

  it("distingue enlaces vacíos, inválidos y de versión desconocida", () => {
    expect(decodificarListaUrl(null)).toEqual({ estado: "vacia" });
    expect(decodificarListaUrl("")).toEqual({ estado: "vacia" });
    expect(decodificarListaUrl("sin-punto")).toEqual({ estado: "invalida" });
    expect(decodificarListaUrl("1.")).toEqual({ estado: "invalida" });
    expect(decodificarListaUrl("1.basura")).toEqual({ estado: "invalida" });
    expect(decodificarListaUrl("2.p-aaaaaaaaaaaaaa")).toEqual({
      estado: "version_desconocida",
      version: "2",
    });
  });
});

describe("selección del registro vigente y resolución", () => {
  it("elige curso más reciente, luego adjudicación más definitiva y con corte", () => {
    const actual = comoFP(
      crearRegistro({ curso: "2025-2026", adjudicacion: "1ª adjudicación", nota: 7 }),
      "r-1",
    );
    const definitiva = comoFP(
      crearRegistro({ curso: "2025-2026", adjudicacion: "Adjudicación definitiva", nota: 8 }),
      "r-2",
    );
    const siguienteCurso = comoFP(
      crearRegistro({ curso: "2026-2027", adjudicacion: "1ª adjudicación", nota: 9 }),
      "r-3",
    );
    expect(elegirRegistroVigente([actual, definitiva])?.id).toBe("r-2");
    expect(elegirRegistroVigente([definitiva, siguienteCurso, actual])?.id).toBe("r-3");
    expect(elegirRegistroVigente([])).toBeNull();

    const sinCorte = comoFP(
      crearRegistro({ curso: "2025-2026", adjudicacion: "Adjudicación definitiva", nota: null, estado: "sin_datos_publicados" }),
      "r-4",
    );
    expect(elegirRegistroVigente([sinCorte, definitiva])?.id).toBe("r-2");
  });

  it("construye el índice por clave con el vigente de cada una", () => {
    const viejo = comoFP(crearRegistro({ codigoCiclo: "A", curso: "2024-2025" }), "r-viejo");
    const nuevo = comoFP(crearRegistro({ codigoCiclo: "A", curso: "2025-2026" }), "r-nuevo");
    const otro = comoFP(crearRegistro({ codigoCiclo: "B" }), "r-otro");
    const indice = construirIndicePreferencias([viejo, nuevo, otro]);
    expect(indice.size).toBe(2);
    expect(indice.get(getClavePreferencia(nuevo))?.id).toBe("r-nuevo");
  });

  it("resuelve claves reales y devuelve null para claves inexistentes", () => {
    const reales = getAllRegistrosCargados();
    const muestra = [reales[0]!, reales[100]!, reales[reales.length - 1]!];
    const claves = [
      getClavePreferencia(muestra[0]),
      "p-00000000000000",
      getClavePreferencia(muestra[1]),
      getClavePreferencia(muestra[2]),
    ];
    const resueltos = getRegistrosPorClavesPreferencia(claves);
    expect(resueltos.map((r) => r.clave)).toEqual(claves);
    expect(resueltos[0]!.registro?.id).toBe(muestra[0]!.id);
    expect(resueltos[1]!.registro).toBeNull();
    expect(resueltos[2]!.registro?.id).toBe(muestra[1]!.id);
    expect(resueltos[3]!.registro?.id).toBe(muestra[2]!.id);
  });
});

describe("ayuda de escalas por comunidad", () => {
  it("detalla el baremo de cada comunidad sin mezclar escalas que comparten número", () => {
    const madrid16 = getEtiquetaClaveNota("madrid:16");
    const cyl16 = getEtiquetaClaveNota("castilla-y-leon:16");
    expect(madrid16?.ayuda).toContain("Madrid");
    expect(cyl16?.ayuda).toContain("Castilla y León");
    expect(madrid16?.ayuda).not.toBe(cyl16?.ayuda);
    expect(madrid16?.comunidadId).toBe("madrid");
    expect(cyl16?.comunidadId).toBe("castilla-y-leon");

    const ceuta22 = getEtiquetaClaveNota("ceuta:22");
    const clm22 = getEtiquetaClaveNota("castilla-la-mancha:22");
    expect(ceuta22?.ayuda).toContain("Ceuta");
    expect(clm22?.ayuda).toContain("Especialización");
    expect(ceuta22?.ayuda).not.toBe(clm22?.ayuda);

    expect(getEtiquetaClaveNota("la-rioja:70")?.ayuda).toContain("60/50/40/30");
    expect(getEtiquetaClaveNota("la-rioja:80")?.ayuda).toContain("70/60/50/40");
    expect(getEtiquetaClaveNota("la-rioja:90")?.ayuda).toContain("bloque único");
    expect(getEtiquetaClaveNota("madrid:28")?.ayuda).toContain("C2");
    expect(getEtiquetaClaveNota("10")).toMatchObject({ etiqueta: "Sobre 10" });
    expect(getEtiquetaClaveNota("10")?.comunidadId).toBeUndefined();
  });
});
