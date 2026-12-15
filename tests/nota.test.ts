import { describe, expect, it } from "vitest";

import { getRegistrosComunidad, getResumenesComunidades } from "@/data/repository";
import {
  getContextosCompatibles,
  getReglaEscala,
  getReglasComunidad,
  REGLA_GENERAL_10,
  REGLA_MINISTERIO_22,
  REGLAS_ESCALA,
} from "@/data/escalas";
import { getOpcionesFiltro, getViasParaGrado, compararNotaConUsuario } from "@/lib/fp-utils";
import {
  evaluarCompatibilidad,
  crearContextoCompatibilidad,
  type ContextoCompatibilidad,
} from "@/lib/nota-compatibilidad";
import {
  evaluarPerfilEnContexto,
  obtenerContextoNota,
  resolverNotaInicial,
} from "@/lib/nota-explorer";
import {
  crearPerfilNota,
  escribirPausaNota,
  escribirPerfilNota,
  leerPausaNota,
  leerPerfilNota,
  NOTA_STORAGE_KEY,
  normalizarNota,
  parsearAlmacenNota,
  parsearNumeroNota,
  parsearPerfilNota,
  redondearNota,
  type DatosPerfilNota,
  type PerfilNota,
} from "@/lib/nota-perfil";
import type { RegistroFP } from "@/types/fp";

function crearStorageFalso(): Storage {
  const datos = new Map<string, string>();
  return {
    get length() {
      return datos.size;
    },
    clear: () => datos.clear(),
    getItem: (clave) => datos.get(clave) ?? null,
    key: (indice) => [...datos.keys()][indice] ?? null,
    removeItem: (clave) => {
      datos.delete(clave);
    },
    setItem: (clave, valor) => {
      datos.set(clave, valor);
    },
  };
}

const FECHA = new Date("2026-12-15T10:00:00.000Z");

function crearPerfil(
  overrides: Partial<DatosPerfilNota> = {},
  fecha: Date = FECHA,
): PerfilNota {
  const perfil = crearPerfilNota(
    {
      valor: 8.5,
      escala: 10,
      grado: "superior",
      viaAcceso: "Bachillerato",
      comunidadId: "galicia",
      reglaId: REGLA_GENERAL_10,
      ...overrides,
    },
    fecha,
  );
  if (!perfil) throw new Error("Perfil de prueba inválido");
  return perfil;
}

function opcionesDe(comunidadId: "galicia" | "baleares" | "andalucia" | "madrid" | "castilla-la-mancha" | "ceuta" | "melilla") {
  return getOpcionesFiltro(getRegistrosComunidad(comunidadId));
}

describe("tabla de escalas y baremos", () => {
  it("coincide con la escala real de todos los registros por comunidad y grado", () => {
    const resumenes = getResumenesComunidades();
    const conDatos = resumenes.filter((r) => r.tieneDatos);
    const clavesDatos = new Set<string>();

    for (const resumen of conDatos) {
      const registros = getRegistrosComunidad(resumen.id);
      const escalasPorGrado = new Map<string, Set<number>>();
      for (const r of registros) {
        const set = escalasPorGrado.get(r.ciclo.grado) ?? new Set<number>();
        set.add(r.admision.escalaMaxima);
        escalasPorGrado.set(r.ciclo.grado, set);
      }
      for (const [grado, escalas] of escalasPorGrado) {
        // Cada comunidad y grado tiene una única escala en los datos actuales.
        expect(escalas.size, `${resumen.id}:${grado}`).toBe(1);
        const regla = getReglaEscala(resumen.id, grado);
        expect(regla, `${resumen.id}:${grado}`).toBeDefined();
        expect(regla?.escala).toBe([...escalas][0]);
        clavesDatos.add(`${resumen.id}:${grado}`);
      }
    }

    for (const regla of REGLAS_ESCALA) {
      expect(clavesDatos.has(`${regla.comunidadId}:${regla.grado}`), `${regla.comunidadId}:${regla.grado}`).toBe(
        true,
      );
    }
    // Las comunidades sin datos publicados no tienen regla inventada.
    for (const sinDatos of resumenes.filter((r) => !r.tieneDatos)) {
      expect(getReglasComunidad(sinDatos.id)).toHaveLength(0);
    }
  });

  it("agrupa solo baremos equivalentes y no mezcla escalas del mismo número con otro baremo", () => {
    const galiciaSuperior = getReglaEscala("galicia", "superior");
    expect(galiciaSuperior?.reglaId).toBe(REGLA_GENERAL_10);
    const madridSuperior = getReglaEscala("madrid", "superior");
    expect(madridSuperior).toMatchObject({ escala: 28, reglaId: "madrid-28" });
    const clmEspecializacion = getReglaEscala("castilla-la-mancha", "especializacion");
    expect(clmEspecializacion).toMatchObject({ escala: 22 });
    expect(clmEspecializacion?.reglaId).not.toBe(REGLA_MINISTERIO_22);
    expect(getReglaEscala("ceuta", "superior")?.reglaId).toBe(REGLA_MINISTERIO_22);
    expect(getReglaEscala("melilla", "superior")?.reglaId).toBe(REGLA_MINISTERIO_22);
    expect(getReglaEscala("cataluna", "medio")?.reglaId).toBe(REGLA_GENERAL_10);
    expect(getReglaEscala("cataluna", "superior")?.escala).toBe(17);
    expect(getReglaEscala("asturias", "superior")).toBeUndefined();
  });

  it("enumera los contextos compatibles sin conversión para la futura calculadora", () => {
    const perfil = crearPerfil();
    const contextos = getContextosCompatibles(perfil);
    const claves = contextos.map((c) => `${c.comunidadId}:${c.grado}`);
    expect(claves).toContain("galicia:superior");
    expect(claves).toContain("andalucia:superior");
    expect(claves).toContain("baleares:superior");
    expect(claves).not.toContain("galicia:medio");
    expect(claves).not.toContain("madrid:superior");
    expect(claves).not.toContain("cataluna:superior");

    const ceuta = crearPerfil({
      comunidadId: "ceuta",
      grado: "superior",
      escala: 22,
      valor: 18.5,
      reglaId: REGLA_MINISTERIO_22,
    });
    const compatiblesCeuta = getContextosCompatibles(ceuta).map((c) => `${c.comunidadId}:${c.grado}`);
    expect(compatiblesCeuta).toContain("melilla:superior");
    expect(compatiblesCeuta).not.toContain("melilla:medio");
    expect(compatiblesCeuta).not.toContain("castilla-la-mancha:especializacion");
  });
});

describe("perfil local de nota", () => {
  it("crea y valida el perfil con dos decimales y fecha ISO", () => {
    const perfil = crearPerfilNota(
      {
        valor: 8.456,
        escala: 10,
        grado: "superior",
        viaAcceso: "  Bachillerato  ",
        comunidadId: "galicia",
        reglaId: REGLA_GENERAL_10,
      },
      FECHA,
    );
    expect(perfil).toEqual({
      valor: 8.46,
      escala: 10,
      grado: "superior",
      viaAcceso: "Bachillerato",
      comunidadId: "galicia",
      reglaId: REGLA_GENERAL_10,
      actualizadoEn: FECHA.toISOString(),
    });
    const datosBase: DatosPerfilNota = {
      valor: 8.5,
      escala: 10,
      grado: "superior",
      viaAcceso: "Bachillerato",
      comunidadId: "galicia",
      reglaId: REGLA_GENERAL_10,
    };
    expect(crearPerfilNota({ ...datosBase, valor: 12 })).toBeNull();
    expect(crearPerfilNota({ ...datosBase, valor: -1 })).toBeNull();
    expect(crearPerfilNota({ ...datosBase, valor: Number.NaN })).toBeNull();
    expect(normalizarNota(21.44, 28)).toBe(21.44);
    expect(normalizarNota(28.01, 28)).toBeNull();
    expect(redondearNota(8.425)).toBe(8.43);
  });

  it("parsea números con coma o punto y rechaza texto no numérico", () => {
    expect(parsearNumeroNota("8,45")).toBe(8.45);
    expect(parsearNumeroNota(" 8.45 ")).toBe(8.45);
    expect(parsearNumeroNota("7")).toBe(7);
    expect(parsearNumeroNota("")).toBeNull();
    expect(parsearNumeroNota("   ")).toBeNull();
    expect(parsearNumeroNota("8,4,5")).toBeNull();
    expect(parsearNumeroNota("ocho")).toBeNull();
    expect(parsearNumeroNota("-1")).toBe(-1);
  });

  it("valida JSON almacenado sin Zod y rechaza versiones, formas o rangos inválidos", () => {
    const perfil = crearPerfil();
    const raw = JSON.stringify({ version: 1, perfil });
    expect(parsearAlmacenNota(raw)).toEqual(perfil);
    expect(parsearAlmacenNota(null)).toBeNull();
    expect(parsearAlmacenNota("{no es json")).toBeNull();
    expect(parsearAlmacenNota(JSON.stringify({ version: 2, perfil }))).toBeNull();
    expect(parsearAlmacenNota(JSON.stringify({ version: 1, perfil: { ...perfil, valor: 11 } }))).toBeNull();
    expect(parsearAlmacenNota(JSON.stringify({ version: 1, perfil: { ...perfil, grado: "doctorado" } }))).toBeNull();
    expect(parsearAlmacenNota(JSON.stringify({ version: 1, perfil: { ...perfil, comunidadId: "atlantida" } }))).toBeNull();
    expect(parsearAlmacenNota(JSON.stringify({ version: 1, perfil: { ...perfil, actualizadoEn: "ayer" } }))).toBeNull();
    expect(parsearPerfilNota({ ...perfil, viaAcceso: 3 })).toBeNull();
    expect(parsearPerfilNota({ ...perfil, viaAcceso: "   " })?.viaAcceso).toBeNull();
  });

  it("lee, escribe y borra el perfil en almacenamiento local sin lanzar errores", () => {
    const storage = crearStorageFalso();
    expect(leerPerfilNota(storage)).toBeNull();

    const perfil = crearPerfil();
    expect(escribirPerfilNota(perfil, storage)).toBe(true);
    expect(storage.getItem(NOTA_STORAGE_KEY)).toContain('"version":1');
    expect(leerPerfilNota(storage)).toEqual(perfil);

    storage.setItem(NOTA_STORAGE_KEY, "{corrupto");
    expect(leerPerfilNota(storage)).toBeNull();

    expect(escribirPerfilNota(perfil, storage)).toBe(true);
    expect(escribirPerfilNota(null, storage)).toBe(true);
    expect(storage.getItem(NOTA_STORAGE_KEY)).toBeNull();
  });

  it("devuelve null/false si el almacenamiento no está disponible o falla", () => {
    const storageRoto: Storage = {
      ...crearStorageFalso(),
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("cuota");
      },
      removeItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(leerPerfilNota(storageRoto)).toBeNull();
    expect(escribirPerfilNota(crearPerfil(), storageRoto)).toBe(false);
    expect(escribirPerfilNota(null, storageRoto)).toBe(false);
    expect(leerPerfilNota(null)).toBeNull();
    expect(escribirPerfilNota(crearPerfil(), null)).toBe(false);
  });

  it("guarda la pausa por pestaña en sessionStorage", () => {
    const storage = crearStorageFalso();
    expect(leerPausaNota(storage)).toBe(false);
    escribirPausaNota(true, storage);
    expect(leerPausaNota(storage)).toBe(true);
    escribirPausaNota(false, storage);
    expect(leerPausaNota(storage)).toBe(false);
  });
});

describe("compatibilidad de «Mi nota» entre contextos", () => {
  const perfilGalicia = crearPerfil();

  it("reutiliza el perfil en la misma comunidad, grado, escala y baremo", () => {
    const contexto = crearContextoCompatibilidad(
      "galicia",
      "superior",
      10,
      getViasParaGrado(opcionesDe("galicia"), "superior"),
    );
    const r = evaluarCompatibilidad(perfilGalicia, contexto);
    expect(r.estado).toBe("compatible");
    if (r.estado === "compatible") expect(r.viaAplicable).toBe("Bachillerato");
  });

  it("reutiliza la escala general 10 entre comunidades del mismo grado y no inventa vías", () => {
    const opcionesAndalucia = opcionesDe("andalucia");
    const contexto = crearContextoCompatibilidad(
      "andalucia",
      "superior",
      10,
      getViasParaGrado(opcionesAndalucia, "superior"),
    );
    const r = evaluarCompatibilidad(perfilGalicia, contexto);
    expect(r.estado).toBe("compatible");
    if (r.estado === "compatible") expect(r.viaAplicable).toBeNull();
    expect(getViasParaGrado(opcionesAndalucia, "superior")).not.toContain("Bachillerato");
  });

  it("NO reutiliza /10 de Galicia en Madrid GS /28 ni convierte linealmente", () => {
    const contexto = crearContextoCompatibilidad("madrid", "superior", 28, ["Bachillerato"]);
    const r = evaluarCompatibilidad(perfilGalicia, contexto);
    expect(r).toMatchObject({
      estado: "incompatible",
      motivo: "escala_distinta",
      permiteMismoNumero: false,
    });
  });

  it("NO reutiliza entre grados aunque cambie o coincida la escala", () => {
    const catalunaSuperior = crearPerfil({
      comunidadId: "cataluna",
      grado: "superior",
      escala: 17,
      valor: 15.1,
      reglaId: "cataluna-superior-17",
    });
    const catalunaMedio = crearContextoCompatibilidad("cataluna", "medio", 10, ["Cupo A", "Cupo B"]);
    expect(evaluarCompatibilidad(catalunaSuperior, catalunaMedio)).toMatchObject({
      estado: "incompatible",
      motivo: "grado_distinto",
      permiteMismoNumero: false,
    });

    const cylSuperior = crearPerfil({
      comunidadId: "castilla-y-leon",
      grado: "superior",
      escala: 26,
      valor: 15.88,
      reglaId: "cyl-superior-26",
    });
    expect(
      evaluarCompatibilidad(
        cylSuperior,
        crearContextoCompatibilidad("castilla-y-leon", "medio", 16, ["Cupo 1A"]),
      ),
    ).toMatchObject({ estado: "incompatible", motivo: "grado_distinto" });

    const riojaSuperior = crearPerfil({
      comunidadId: "la-rioja",
      grado: "superior",
      escala: 70,
      valor: 68.19,
      reglaId: "rioja-superior-70",
    });
    expect(
      evaluarCompatibilidad(
        riojaSuperior,
        crearContextoCompatibilidad("la-rioja", "medio", 80, ["ESO"]),
      ),
    ).toMatchObject({ estado: "incompatible", motivo: "grado_distinto" });

    const madridMedio = crearPerfil({
      comunidadId: "madrid",
      grado: "medio",
      escala: 28,
      valor: 18,
      reglaId: "madrid-28",
    });
    expect(
      evaluarCompatibilidad(
        madridMedio,
        crearContextoCompatibilidad("madrid", "superior", 28, ["Bachillerato"]),
      ),
    ).toMatchObject({ estado: "incompatible", motivo: "grado_distinto" });

    // Misma regla general-10 pero distinto grado (ESO vs Bachillerato).
    expect(
      evaluarCompatibilidad(
        perfilGalicia,
        crearContextoCompatibilidad("galicia", "medio", 10, ["ESO"]),
      ),
    ).toMatchObject({ estado: "incompatible", motivo: "grado_distinto" });
  });

  it("comparte baremo del Ministerio entre Ceuta y Melilla con el mismo grado", () => {
    const perfilCeuta = crearPerfil({
      comunidadId: "ceuta",
      grado: "superior",
      escala: 22,
      valor: 18.5,
      reglaId: REGLA_MINISTERIO_22,
    });
    const contextoMelilla = crearContextoCompatibilidad("melilla", "superior", 22, ["Bachillerato"]);
    const r = evaluarCompatibilidad(perfilCeuta, contextoMelilla);
    expect(r.estado).toBe("compatible");
    if (r.estado === "compatible") expect(r.viaAplicable).toBe("Bachillerato");
  });

  it("distingue mismo número de escala con baremo distinto y permite confirmar solo ese número", () => {
    const perfilCeuta = crearPerfil({
      comunidadId: "ceuta",
      grado: "superior",
      escala: 22,
      valor: 18.5,
      reglaId: REGLA_MINISTERIO_22,
    });
    const contexto: ContextoCompatibilidad = {
      comunidadId: "melilla",
      grado: "superior",
      escala: 22,
      reglaId: "otro-baremo-22",
      viasDisponibles: [],
    };
    const r = evaluarCompatibilidad(perfilCeuta, contexto);
    expect(r).toMatchObject({
      estado: "incompatible",
      motivo: "baremo_distinto",
      permiteMismoNumero: true,
    });
  });

  it("marca obsoleto un perfil si cambia la regla de baremo de su comunidad", () => {
    const perfilViejo = crearPerfil({ reglaId: "general-10-viejo" });
    const contexto = crearContextoCompatibilidad("galicia", "superior", 10, ["Bachillerato"]);
    expect(evaluarCompatibilidad(perfilViejo, contexto)).toMatchObject({
      estado: "incompatible",
      motivo: "perfil_obsoleto",
    });
  });

  it("marca incompatible si el grado no tiene regla o no existe en la comunidad", () => {
    const perfilEspecializacion = crearPerfil({
      comunidadId: "castilla-la-mancha",
      grado: "especializacion",
      escala: 22,
      valor: 17.58,
      viaAcceso: "Titulación de acceso",
      reglaId: "clm-especializacion-22",
    });
    const contexto = crearContextoCompatibilidad("galicia", "especializacion", 10, []);
    expect(contexto.reglaId).toBe("");
    expect(evaluarCompatibilidad(perfilEspecializacion, contexto)).toMatchObject({
      estado: "incompatible",
      motivo: "grado_no_disponible",
    });
  });
});

describe("resolución de la nota entre URL y perfil", () => {
  const perfilGalicia = crearPerfil();
  const base = {
    perfil: perfilGalicia,
    pausada: false,
  };

  it("la URL explícita manda y no aplica ni guarda el perfil", () => {
    const r = resolverNotaInicial({
      ...base,
      comunidadId: "galicia",
      opciones: opcionesDe("galicia"),
      gradoUrl: "superior",
      viaUrl: null,
      notaRaw: "9,2",
    });
    expect(r).toMatchObject({
      grado: "superior",
      viaAcceso: null,
      usarNota: true,
      notaUsuario: 9.2,
      fuente: "url",
      aviso: null,
    });
  });

  it("aplica automáticamente el perfil compatible y adopta su grado si la URL no lo fija", () => {
    const r = resolverNotaInicial({
      ...base,
      comunidadId: "baleares",
      opciones: opcionesDe("baleares"),
      gradoUrl: null,
      viaUrl: null,
      notaRaw: undefined,
    });
    expect(r).toEqual({
      grado: "superior",
      viaAcceso: "Bachillerato",
      usarNota: true,
      notaUsuario: 8.5,
      fuente: "perfil",
      aviso: null,
    });
  });

  it("aplica el valor en otra comunidad de escala general 10 pero no inventa la vía", () => {
    const r = resolverNotaInicial({
      ...base,
      comunidadId: "andalucia",
      opciones: opcionesDe("andalucia"),
      gradoUrl: null,
      viaUrl: null,
      notaRaw: undefined,
    });
    expect(r).toMatchObject({
      grado: "superior",
      viaAcceso: null,
      usarNota: true,
      notaUsuario: 8.5,
      fuente: "perfil",
      aviso: { tipo: "via-no-disponible", via: "Bachillerato", grado: "superior" },
    });
  });

  it("respeta la vía explícita de la URL frente a la del perfil", () => {
    const r = resolverNotaInicial({
      ...base,
      comunidadId: "galicia",
      opciones: opcionesDe("galicia"),
      gradoUrl: "superior",
      viaUrl: "Cupo A",
      notaRaw: undefined,
    });
    expect(r).toMatchObject({
      grado: "superior",
      viaAcceso: "Cupo A",
      usarNota: true,
      fuente: "perfil",
    });
  });

  it("no adopta el grado del perfil en una URL con búsqueda u otros filtros sin grado", () => {
    const r = resolverNotaInicial({
      ...base,
      comunidadId: "baleares",
      opciones: opcionesDe("baleares"),
      gradoUrl: null,
      viaUrl: null,
      notaRaw: undefined,
      puedeAdoptarGrado: false,
    });
    expect(r).toEqual({
      grado: null,
      viaAcceso: null,
      usarNota: false,
      notaUsuario: null,
      fuente: null,
      aviso: null,
    });
  });

  it("no aplica el perfil si la URL fija otro grado", () => {
    const r = resolverNotaInicial({
      ...base,
      comunidadId: "galicia",
      opciones: opcionesDe("galicia"),
      gradoUrl: "medio",
      viaUrl: null,
      notaRaw: undefined,
    });
    expect(r).toEqual({
      grado: "medio",
      viaAcceso: null,
      usarNota: false,
      notaUsuario: null,
      fuente: null,
      aviso: null,
    });
  });

  it("no aplica un perfil /10 de Galicia en Madrid /28", () => {
    const r = resolverNotaInicial({
      ...base,
      comunidadId: "madrid",
      opciones: opcionesDe("madrid"),
      gradoUrl: "superior",
      viaUrl: null,
      notaRaw: undefined,
    });
    expect(r).toMatchObject({
      grado: "superior",
      usarNota: false,
      notaUsuario: null,
      fuente: null,
      aviso: null,
    });
  });

  it("no aplica el perfil si el grado guardado no existe en la comunidad", () => {
    const perfilEspecializacion = crearPerfil({
      comunidadId: "castilla-la-mancha",
      grado: "especializacion",
      escala: 22,
      valor: 17.58,
      viaAcceso: "Titulación de acceso",
      reglaId: "clm-especializacion-22",
    });
    const r = resolverNotaInicial({
      perfil: perfilEspecializacion,
      pausada: false,
      comunidadId: "galicia",
      opciones: opcionesDe("galicia"),
      gradoUrl: null,
      viaUrl: null,
      notaRaw: undefined,
    });
    expect(r.usarNota).toBe(false);
    expect(r.fuente).toBeNull();
  });

  it("respeta la pausa por pestaña", () => {
    const r = resolverNotaInicial({
      ...base,
      pausada: true,
      comunidadId: "baleares",
      opciones: opcionesDe("baleares"),
      gradoUrl: null,
      viaUrl: null,
      notaRaw: undefined,
    });
    expect(r.usarNota).toBe(false);
    expect(r.fuente).toBeNull();
  });

  it("rechaza una nota de URL fuera de rango o no numérica sin aplicarla", () => {
    const fuera = resolverNotaInicial({
      ...base,
      comunidadId: "galicia",
      opciones: opcionesDe("galicia"),
      gradoUrl: "superior",
      viaUrl: null,
      notaRaw: "21,44",
    });
    expect(fuera.usarNota).toBe(false);
    expect(fuera.aviso).toEqual({ tipo: "url-fuera-rango", valor: 21.44, escala: 10 });

    const invalida = resolverNotaInicial({
      ...base,
      comunidadId: "galicia",
      opciones: opcionesDe("galicia"),
      gradoUrl: "superior",
      viaUrl: null,
      notaRaw: "ocho",
    });
    expect(invalida.usarNota).toBe(false);
    expect(invalida.aviso).toEqual({ tipo: "url-invalida" });
  });

  it("obtiene contextos y evaluación de perfil para la UI", () => {
    const opciones = opcionesDe("castilla-la-mancha");
    expect(getViasParaGrado(opciones, "superior")).toContain("Cupo 1A");
    expect(getViasParaGrado(opciones, "especializacion")).toEqual(["Titulación de acceso"]);
    const contexto = obtenerContextoNota("castilla-la-mancha", opciones, "especializacion");
    expect(contexto).toMatchObject({ grado: "especializacion", escala: 22, reglaId: "clm-especializacion-22" });
    expect(evaluarPerfilEnContexto(perfilGalicia, contexto)).toMatchObject({
      estado: "incompatible",
      motivo: "grado_distinto",
    });
  });
});

describe("comparación numérica sin conversiones engañosas", () => {
  const registro = (escala: number, nota: number): Pick<RegistroFP, "admision"> => ({
    admision: {
      curso: "2025-2026",
      adjudicacion: "Adjudicación publicada",
      viaAcceso: "Bachillerato",
      notaCorte: nota,
      escalaMaxima: escala,
      estado: "con_corte",
      fuente: {
        nombre: "Portal oficial",
        url: "https://example.com/fp",
        fechaActualizacion: "2026-12-15",
      },
    },
  });

  it("compara solo cuando coincide la escala numérica", () => {
    expect(compararNotaConUsuario(registro(10, 8), 8.5, 10, true)).toMatchObject({
      estado: "verde",
      diferencia: 0.5,
    });
    expect(compararNotaConUsuario(registro(28, 21.44), 8.5, 10, true)).toMatchObject({
      estado: "no_comparable",
      diferencia: null,
    });
    expect(compararNotaConUsuario(registro(16, 9), 8.5, 28, true)).toMatchObject({
      estado: "no_comparable",
      diferencia: null,
    });
  });
});
