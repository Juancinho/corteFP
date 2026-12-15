import { describe, expect, it } from "vitest";

import {
  HISTORIAL_STORAGE_KEY,
  MAX_BUSQUEDAS,
  MAX_CONSULTA,
  MAX_HISTORIAL,
  MAX_POR_TIPO,
  agregarBusqueda,
  agregarEntrada,
  cambiarActivo,
  construirHrefCentro,
  construirHrefCiclo,
  construirHrefEntrada,
  crearEntradaCentroDesdeFiltro,
  crearEntradaCentroDesdeRegistro,
  crearEntradaCiclo,
  crearHistorialVacio,
  detectarConsultaDesdeUrl,
  guardarHistorial,
  leerHistorial,
  normalizarHistorial,
  prepararBusqueda,
  quitarBusqueda,
  quitarEntrada,
  subtituloEntrada,
  vaciarConsultas,
  type AlmacenHistorial,
  type ComunidadHistorial,
  type EntradaCiclo,
  type GradoHistorial,
  type HistorialReciente,
  type RegistroParaHistorial,
} from "@/lib/recent-history";

function crearAlmacen(inicial: Record<string, string> = {}): AlmacenHistorial & {
  datos: Map<string, string>;
} {
  const datos = new Map(Object.entries(inicial));
  return {
    datos,
    getItem: (clave) => datos.get(clave) ?? null,
    setItem: (clave, valor) => {
      datos.set(clave, valor);
    },
    removeItem: (clave) => {
      datos.delete(clave);
    },
  };
}

function crearRegistro(
  opciones: {
    id?: string;
    comunidadId?: ComunidadHistorial;
    centro?: string;
    codigoCentro?: string;
    localidad?: string;
    ciclo?: string;
    codigoCiclo?: string;
    grado?: GradoHistorial;
    familia?: string;
  } = {},
): RegistroParaHistorial {
  return {
    id: opciones.id ?? "r-abc123",
    comunidadId: opciones.comunidadId ?? "madrid",
    localidad: opciones.localidad ?? "Madrid",
    centro: {
      nombre: opciones.centro ?? "IES Las Musas",
      codigoCentro: opciones.codigoCentro ?? "28001234",
    },
    ciclo: {
      nombre: opciones.ciclo ?? "Desarrollo de Aplicaciones Web",
      codigoCiclo: opciones.codigoCiclo ?? "IFC303",
      grado: opciones.grado ?? "superior",
      familiaProfesional: opciones.familia ?? "Informática y Comunicaciones",
    },
  };
}

function crearCiclo(codigo: string, grado: GradoHistorial = "superior"): EntradaCiclo {
  const entrada = crearEntradaCiclo({
    comunidadId: "madrid",
    comunidadNombre: "Comunidad de Madrid",
    codigoCiclo: codigo,
    grado,
    titulo: `Ciclo ${codigo}`,
    familia: "Informática y Comunicaciones",
  });
  if (!entrada) throw new Error("entrada de prueba inválida");
  return entrada;
}

function historialCon(
  items: HistorialReciente["items"],
  busquedas: HistorialReciente["busquedas"] = [],
): HistorialReciente {
  return { v: 1, activo: true, items, busquedas };
}

describe("historial reciente · normalización y lectura", () => {
  it("parte de un historial vacío activo y versión 1", () => {
    expect(crearHistorialVacio()).toEqual({ v: 1, activo: true, items: [], busquedas: [] });
  });

  it("descarta JSON inválido, versiones desconocidas y estructuras que no son objeto", () => {
    for (const bruto of [null, undefined, "texto", 42, [], { v: 2, items: [], busquedas: [] }]) {
      expect(normalizarHistorial(bruto)).toEqual(crearHistorialVacio());
    }
  });

  it("si está desactivado no conserva elementos aunque el JSON manipulados los incluya", () => {
    const normalizado = normalizarHistorial({
      v: 1,
      activo: false,
      items: [crearCiclo("IFC303")],
      busquedas: [{ consulta: "enfermería", clave: "enfermería" }],
    });
    expect(normalizado).toEqual({ v: 1, activo: false, items: [], busquedas: [] });
  });

  it("filtra entradas inválidas y reconstruye la entrada sin campos ajenos (sin nota ni URL)", () => {
    const normalizado = normalizarHistorial({
      v: 1,
      activo: true,
      items: [
        {
          ...crearCiclo("IFC303"),
          id: "id-manipulado",
          href: "javascript:alert(1)",
          nota: 9.5,
          extra: "no debe sobrevivir",
        },
        { tipo: "ciclo", comunidadId: "marte", grado: "superior", codigoCiclo: "X", titulo: "X" },
        { tipo: "ciclo", comunidadId: "madrid", grado: "doctorado", codigoCiclo: "X", titulo: "X" },
        { tipo: "centro", comunidadId: "madrid", codigoCentro: "", titulo: "Sin código" },
        { tipo: "otro", id: "x" },
        null,
        "texto",
      ],
      busquedas: [{ consulta: "informática" }, { consulta: "x" }, { consulta: "   " }, 42],
    });

    expect(normalizado.items).toHaveLength(1);
    expect(normalizado.items[0]).toEqual(crearCiclo("IFC303"));
    expect(normalizado.items[0]?.id).toBe("ciclo:madrid:superior:ifc303");
    expect(normalizado.items[0]).not.toHaveProperty("href");
    expect(normalizado.items[0]).not.toHaveProperty("nota");
    expect(normalizado.items[0]).not.toHaveProperty("extra");
    expect(normalizado.busquedas).toEqual([{ consulta: "informática", clave: "informática" }]);
  });

  it("si un centro trae contexto de registro incompleto conserva el centro sin campos parciales", () => {
    const normalizado = normalizarHistorial({
      v: 1,
      activo: true,
      items: [
        {
          tipo: "centro",
          comunidadId: "madrid",
          comunidadNombre: "Comunidad de Madrid",
          codigoCentro: "28001234",
          titulo: "IES Las Musas",
          localidad: "Madrid",
          registroId: "r-abc123",
          cicloNombre: "Higiene Bucodental",
          grado: "invalido",
          codigoCiclo: "SAN301",
        },
      ],
      busquedas: [],
    });

    expect(normalizado.items).toHaveLength(1);
    expect(normalizado.items[0]).toMatchObject({
      tipo: "centro",
      id: "centro:madrid:28001234",
      titulo: "IES Las Musas",
    });
    expect(normalizado.items[0]).not.toHaveProperty("registroId");
    expect(normalizado.items[0]).not.toHaveProperty("grado");
  });

  it("deduplica por id conservando la primera aparición y limita ciclos y centros a 10 por tipo", () => {
    const items = [
      crearCiclo("IFC303"),
      crearCiclo("IFC303"),
      ...Array.from({ length: 12 }, (_, i) => crearCiclo(`CICLO-${i}`)),
    ];
    const normalizado = normalizarHistorial({ v: 1, activo: true, items, busquedas: [] });
    expect(normalizado.items).toHaveLength(MAX_POR_TIPO);
    expect(normalizado.items[0]?.id).toBe("ciclo:madrid:superior:ifc303");
    expect(new Set(normalizado.items.map((item) => item.id)).size).toBe(normalizado.items.length);
  });

  it("limita el total a 20 entradas mezclando como máximo 10 de cada tipo", () => {
    const ciclos = Array.from({ length: 12 }, (_, i) => crearCiclo(`CICLO-${i}`));
    const centros = Array.from({ length: 12 }, (_, i) =>
      crearEntradaCentroDesdeRegistro(
        crearRegistro({
          id: `r-centro-${i}`,
          codigoCentro: `2800${i}`,
          centro: `IES Centro ${i}`,
        }),
        "Comunidad de Madrid",
      ),
    ).filter((entrada): entrada is NonNullable<typeof entrada> => entrada !== null);

    const normalizado = normalizarHistorial({
      v: 1,
      activo: true,
      items: [...ciclos, ...centros],
      busquedas: [],
    });
    expect(normalizado.items).toHaveLength(MAX_HISTORIAL);
    expect(normalizado.items.filter((item) => item.tipo === "ciclo")).toHaveLength(MAX_POR_TIPO);
    expect(normalizado.items.filter((item) => item.tipo === "centro")).toHaveLength(MAX_POR_TIPO);
  });

  it("deduplica búsquedas normalizando mayúsculas y limita a 8", () => {
    const busquedas = [
      { consulta: "Enfermería" },
      { consulta: "enfermería" },
      ...Array.from({ length: 12 }, (_, i) => ({ consulta: `búsqueda ${i}` })),
    ];
    const normalizado = normalizarHistorial({ v: 1, activo: true, items: [], busquedas });
    expect(normalizado.busquedas).toHaveLength(MAX_BUSQUEDAS);
    expect(normalizado.busquedas.filter((b) => b.clave === "enfermería")).toHaveLength(1);
    expect(normalizado.busquedas[0]).toEqual({ consulta: "Enfermería", clave: "enfermería" });
  });
});

describe("historial reciente · altas, bajas y límites", () => {
  it("añade una entrada y la sube al principio sin duplicar al repetirla", () => {
    const primero = crearCiclo("IFC303");
    const segundo = crearCiclo("SAN301");
    let historial = agregarEntrada(crearHistorialVacio(), primero);
    historial = agregarEntrada(historial, segundo);
    expect(historial.items.map((i) => i.id)).toEqual([segundo.id, primero.id]);

    historial = agregarEntrada(historial, primero);
    expect(historial.items.map((i) => i.id)).toEqual([primero.id, segundo.id]);
  });

  it("distingue ciclos con el mismo código en grados distintos (colisión real en Aragón y La Rioja)", () => {
    const medio = crearCiclo("EDU-6219FE3", "medio");
    const basico = crearCiclo("EDU-6219FE3", "basico");
    expect(medio.id).not.toBe(basico.id);

    let historial = agregarEntrada(crearHistorialVacio(), medio);
    historial = agregarEntrada(historial, basico);
    expect(historial.items).toHaveLength(2);
  });

  it("no escribe nada si el historial está desactivado", () => {
    const desactivado = cambiarActivo(crearHistorialVacio(), false);
    expect(agregarEntrada(desactivado, crearCiclo("IFC303"))).toBe(desactivado);
    expect(agregarBusqueda(desactivado, "enfermería")).toBe(desactivado);
  });

  it("recorta a 10 ciclos y 10 centros al añadir", () => {
    let historial = crearHistorialVacio();
    for (let i = 0; i < 12; i += 1) historial = agregarEntrada(historial, crearCiclo(`CICLO-${i}`));
    for (let i = 0; i < 12; i += 1) {
      const entrada = crearEntradaCentroDesdeRegistro(
        crearRegistro({ id: `r-${i}`, codigoCentro: `2800${i}`, centro: `Centro ${i}` }),
        "Comunidad de Madrid",
      );
      if (!entrada) throw new Error("centro de prueba inválido");
      historial = agregarEntrada(historial, entrada);
    }
    expect(historial.items).toHaveLength(MAX_HISTORIAL);
    expect(historial.items.filter((i) => i.tipo === "ciclo")).toHaveLength(MAX_POR_TIPO);
    expect(historial.items.filter((i) => i.tipo === "centro")).toHaveLength(MAX_POR_TIPO);
    expect(historial.items[0]?.id).toBe("centro:madrid:280011");
    expect(historial.items.some((i) => i.id === "centro:madrid:28000")).toBe(false);
  });

  it("añade búsquedas normalizando espacios, mayúsculas y acentos en la clave, sin duplicar", () => {
    let historial = crearHistorialVacio();
    historial = agregarBusqueda(historial, "  Enfermería   " );
    historial = agregarBusqueda(historial, "enfermería");
    expect(historial.busquedas).toHaveLength(1);
    expect(historial.busquedas[0]?.clave).toBe("enfermería");

    historial = agregarBusqueda(historial, "enfermeria");
    expect(historial.busquedas.map((b) => b.consulta)).toEqual(["enfermeria", "enfermería"]);

    const igual = agregarBusqueda(historial, "enfermeria");
    expect(igual).toBe(historial);

    for (let i = 0; i < 12; i += 1) historial = agregarBusqueda(historial, `consulta ${i}`);
    expect(historial.busquedas).toHaveLength(MAX_BUSQUEDAS);
  });

  it("prepara búsquedas: mínimo 2 caracteres, máximo 80, espacios colapsados", () => {
    expect(prepararBusqueda("a")).toBeNull();
    expect(prepararBusqueda("   ")).toBeNull();
    expect(prepararBusqueda("  desarrollo   de   aplicaciones  ")).toEqual({
      consulta: "desarrollo de aplicaciones",
      clave: "desarrollo de aplicaciones",
    });
    const larga = "x".repeat(200);
    expect(prepararBusqueda(larga)?.consulta).toHaveLength(MAX_CONSULTA);
    expect(prepararBusqueda("dos\nlíneas")?.consulta).toBe("dos líneas");
  });

  it("quita entradas y búsquedas sin tocar el resto y devuelve la misma referencia si no existe", () => {
    const ciclo = crearCiclo("IFC303");
    const busqueda = { consulta: "enfermería", clave: "enfermería" };
    const historial = historialCon([ciclo], [busqueda]);

    expect(quitarEntrada(historial, ciclo.id).items).toEqual([]);
    expect(quitarEntrada(historial, "no-existe")).toBe(historial);
    expect(quitarBusqueda(historial, "enfermería").busquedas).toEqual([]);
    expect(quitarBusqueda(historial, "no-existe")).toBe(historial);
  });

  it("vacía consultas manteniendo el historial activo y desactivar borra todo", () => {
    const historial = historialCon(
      [crearCiclo("IFC303")],
      [{ consulta: "enfermería", clave: "enfermería" }],
    );
    const vacio = vaciarConsultas(historial);
    expect(vacio).toEqual({ v: 1, activo: true, items: [], busquedas: [] });
    expect(vaciarConsultas(vacio)).toBe(vacio);

    const desactivado = cambiarActivo(historial, false);
    expect(desactivado).toEqual({ v: 1, activo: false, items: [], busquedas: [] });
    expect(cambiarActivo(desactivado, true)).toEqual({
      v: 1,
      activo: true,
      items: [],
      busquedas: [],
    });
    expect(cambiarActivo(historial, true)).toBe(historial);
  });
});

describe("historial reciente · creación de entradas y enlaces", () => {
  it("crea una entrada de ciclo válida y rechaza datos incompletos o inválidos", () => {
    expect(
      crearEntradaCiclo({
        comunidadId: "madrid",
        comunidadNombre: "Comunidad de Madrid",
        codigoCiclo: "IFC303",
        grado: "superior",
        titulo: "Desarrollo de Aplicaciones Web",
        familia: "Informática y Comunicaciones",
      }),
    ).toMatchObject({
      tipo: "ciclo",
      id: "ciclo:madrid:superior:ifc303",
      titulo: "Desarrollo de Aplicaciones Web",
      grado: "superior",
      comunidadNombre: "Comunidad de Madrid",
      codigoCiclo: "IFC303",
    });

    expect(
      crearEntradaCiclo({
        comunidadId: "madrid",
        comunidadNombre: "Comunidad de Madrid",
        codigoCiclo: "   ",
        grado: "superior",
        titulo: "X",
      }),
    ).toBeNull();
    expect(
      crearEntradaCiclo({
        comunidadId: "no-existe",
        comunidadNombre: "X",
        codigoCiclo: "IFC303",
        grado: "superior",
        titulo: "X",
      }),
    ).toBeNull();
  });

  it("crea entradas de centro con la misma identidad aunque cambie el ciclo o la vía abierta", () => {
    const primero = crearEntradaCentroDesdeRegistro(
      crearRegistro({ id: "r-uno", codigoCiclo: "IFC303", ciclo: "DAW" }),
      "Comunidad de Madrid",
    );
    const segundo = crearEntradaCentroDesdeRegistro(
      crearRegistro({ id: "r-dos", codigoCiclo: "IFC302", ciclo: "SMR", grado: "medio" }),
      "Comunidad de Madrid",
    );
    expect(primero?.id).toBe("centro:madrid:28001234");
    expect(segundo?.id).toBe(primero?.id);
    expect(primero).toMatchObject({
      registroId: "r-uno",
      cicloNombre: "DAW",
      grado: "superior",
      codigoCiclo: "IFC303",
      localidad: "Madrid",
    });
    expect(segundo).toMatchObject({ registroId: "r-dos", cicloNombre: "SMR", grado: "medio" });
  });

  it("la entrada de centro por filtro no incluye contexto de registro", () => {
    const entrada = crearEntradaCentroDesdeFiltro(crearRegistro(), "Comunidad de Madrid");
    expect(entrada).toMatchObject({
      tipo: "centro",
      id: "centro:madrid:28001234",
      titulo: "IES Las Musas",
      localidad: "Madrid",
    });
    expect(entrada).not.toHaveProperty("registroId");
  });

  it("construye enlaces internos directos al filtro del ciclo o a la ficha del centro, sin nota", () => {
    const ciclo = crearCiclo("IFC 303");
    expect(construirHrefCiclo(ciclo)).toBe(
      "/comunidades/madrid?q=IFC%20303&grado=superior",
    );

    const centroConRegistro = crearEntradaCentroDesdeRegistro(crearRegistro(), "Comunidad de Madrid");
    if (!centroConRegistro) throw new Error("centro inválido");
    expect(construirHrefCentro(centroConRegistro)).toBe(
      "/comunidades/madrid?registro=r-abc123&q=IFC303&grado=superior",
    );
    expect(construirHrefEntrada(centroConRegistro)).not.toContain("nota=");

    const centroSinRegistro = crearEntradaCentroDesdeFiltro(crearRegistro(), "Comunidad de Madrid");
    if (!centroSinRegistro) throw new Error("centro inválido");
    expect(construirHrefCentro(centroSinRegistro)).toBe(
      "/comunidades/madrid?q=IES%20Las%20Musas",
    );
    expect(construirHrefEntrada(ciclo)).toBe(construirHrefCiclo(ciclo));
  });

  it("genera subtítulos legibles para ciclos y centros", () => {
    const ciclo = crearCiclo("IFC303");
    expect(subtituloEntrada(ciclo)).toBe("Grado Superior · Comunidad de Madrid");

    const conRegistro = crearEntradaCentroDesdeRegistro(crearRegistro(), "Comunidad de Madrid");
    if (!conRegistro) throw new Error("centro inválido");
    expect(subtituloEntrada(conRegistro)).toBe("Desarrollo de Aplicaciones Web · Madrid");

    const sinRegistro = crearEntradaCentroDesdeFiltro(crearRegistro(), "Comunidad de Madrid");
    if (!sinRegistro) throw new Error("centro inválido");
    expect(subtituloEntrada(sinRegistro)).toBe("Madrid · Comunidad de Madrid");
  });
});

describe("historial reciente · detección de consultas desde la URL", () => {
  const registros = [
    crearRegistro({ id: "r-uno", codigoCiclo: "IFC303" }),
    crearRegistro({
      id: "r-dos",
      codigoCentro: "28009999",
      centro: "IES Complutense",
      codigoCiclo: "SAN301",
      ciclo: "Higiene Bucodental",
      grado: "superior",
      localidad: "Alcalá de Henares",
    }),
    crearRegistro({
      id: "r-tres",
      codigoCentro: "28001111",
      centro: "IES Pablo Serrano",
      codigoCiclo: "EDU-6219FE3",
      ciclo: "Carpintería y Mueble",
      grado: "medio",
    }),
    crearRegistro({
      id: "r-cuatro",
      codigoCentro: "28002222",
      centro: "IES Pablo Serrano",
      codigoCiclo: "EDU-6219FE3",
      ciclo: "Carpintería y Mueble",
      grado: "basico",
    }),
    crearRegistro({
      id: "r-cinco",
      codigoCentro: "28003333",
      centro: "IES Miguel de Cervantes",
      codigoCiclo: "COM101",
      ciclo: "Gestión Administrativa",
      grado: "medio",
    }),
    crearRegistro({
      id: "r-seis",
      codigoCentro: "28004444",
      centro: "IES Miguel de Cervantes",
      codigoCiclo: "COM102",
      ciclo: "Administración y Finanzas",
      grado: "superior",
    }),
  ];

  it("da prioridad a una ficha de registro válida aunque la URL traiga también q y grado", () => {
    expect(
      detectarConsultaDesdeUrl(
        { registro: "r-uno", q: "IFC303", grado: "superior" },
        registros,
      ),
    ).toEqual({ tipo: "centro", registro: registros[0] });
  });

  it("si el registro guardado ya no existe, reutiliza el q de respaldo para detectar el ciclo", () => {
    expect(
      detectarConsultaDesdeUrl(
        { registro: "r-desaparecido", q: "IFC303", grado: "superior" },
        registros,
      ),
    ).toEqual({
      tipo: "ciclo",
      codigoCiclo: "IFC303",
      grado: "superior",
      titulo: "Desarrollo de Aplicaciones Web",
      familia: "Informática y Comunicaciones",
    });
  });

  it("detecta un ciclo por código exacto, con o sin grado, con la misma normalización que el filtro", () => {
    expect(detectarConsultaDesdeUrl({ q: "ifc303" }, registros)).toMatchObject({
      tipo: "ciclo",
      codigoCiclo: "IFC303",
      grado: "superior",
    });
    expect(detectarConsultaDesdeUrl({ q: "EDU 6219FE3", grado: "basico" }, registros)).toMatchObject({
      tipo: "ciclo",
      codigoCiclo: "EDU-6219FE3",
      grado: "basico",
    });
  });

  it("no inventa el grado cuando un código existe en dos niveles y la URL no lo concreta", () => {
    expect(detectarConsultaDesdeUrl({ q: "EDU-6219FE3" }, registros)).toBeNull();
  });

  it("detecta un centro por nombre exacto solo si no hay ambigüedad de código", () => {
    const unico = detectarConsultaDesdeUrl({ q: "ies las musas" }, registros);
    expect(unico?.tipo).toBe("centro-filtro");
    if (unico?.tipo === "centro-filtro") expect(unico.registro.centro.codigoCentro).toBe("28001234");

    expect(detectarConsultaDesdeUrl({ q: "IES Pablo Serrano" }, registros)).toBeNull();
  });

  it("no registra búsquedas libres, nombres completos de ciclo ni códigos parciales", () => {
    expect(detectarConsultaDesdeUrl({ q: "Desarrollo de Aplicaciones Web" }, registros)).toBeNull();
    expect(detectarConsultaDesdeUrl({ q: "IFC" }, registros)).toBeNull();
    expect(detectarConsultaDesdeUrl({ q: "enfermería" }, registros)).toBeNull();
    expect(detectarConsultaDesdeUrl({}, registros)).toBeNull();
  });

  it("ignora un grado inválido en la URL y sigue buscando por código", () => {
    expect(detectarConsultaDesdeUrl({ q: "IFC303", grado: "inventado" }, registros)).toMatchObject({
      tipo: "ciclo",
      codigoCiclo: "IFC303",
    });
  });
});

describe("historial reciente · persistencia local", () => {
  it("guarda y recupera el historial con la clave versionada", () => {
    const almacen = crearAlmacen();
    const historial = historialCon(
      [crearCiclo("IFC303")],
      [{ consulta: "enfermería", clave: "enfermería" }],
    );

    expect(guardarHistorial(historial, almacen)).toBe(true);
    expect(almacen.datos.has(HISTORIAL_STORAGE_KEY)).toBe(true);
    expect(HISTORIAL_STORAGE_KEY).toBe("cortefp-recent-v1");
    expect(leerHistorial(almacen)).toEqual(historial);
  });

  it("devuelve un historial vacío si no hay almacenamiento, no hay datos, el JSON está roto o falla la lectura", () => {
    expect(leerHistorial(null)).toEqual(crearHistorialVacio());
    expect(leerHistorial(crearAlmacen())).toEqual(crearHistorialVacio());
    expect(
      leerHistorial(crearAlmacen({ [HISTORIAL_STORAGE_KEY]: "{json roto" })),
    ).toEqual(crearHistorialVacio());

    const almacenRoto: AlmacenHistorial = {
      getItem: () => {
        throw new Error("sin acceso");
      },
      setItem: () => {
        throw new Error("sin acceso");
      },
      removeItem: () => undefined,
    };
    expect(leerHistorial(almacenRoto)).toEqual(crearHistorialVacio());
    expect(guardarHistorial(crearHistorialVacio(), almacenRoto)).toBe(false);
  });

  it("no pisa una versión futura desconocida al leer y devuelve vacío de forma segura", () => {
    const futuro = JSON.stringify({ v: 2, items: [{ tipo: "ciclo" }], busquedas: [] });
    const almacen = crearAlmacen({ [HISTORIAL_STORAGE_KEY]: futuro });
    expect(leerHistorial(almacen)).toEqual(crearHistorialVacio());
    expect(almacen.datos.get(HISTORIAL_STORAGE_KEY)).toBe(futuro);
  });

  it("al guardar normaliza el contenido y nunca persiste propiedades ajenas como la nota", () => {
    const almacen = crearAlmacen();
    const conExtras = {
      v: 1,
      activo: true,
      items: [{ ...crearCiclo("IFC303"), nota: 8.7, href: "https://ejemplo.com" }],
      busquedas: [{ consulta: "enfermería", clave: "enfermería", nota: 8.7 }],
    } as unknown as HistorialReciente;

    expect(guardarHistorial(conExtras, almacen)).toBe(true);
    const guardado = almacen.datos.get(HISTORIAL_STORAGE_KEY) ?? "";
    expect(guardado).not.toContain("nota");
    expect(guardado).not.toContain("href");
    expect(leerHistorial(almacen)).toEqual(
      historialCon([crearCiclo("IFC303")], [{ consulta: "enfermería", clave: "enfermería" }]),
    );
  });

  it("persiste el estado desactivado para no volver a guardar hasta que se reactive", () => {
    const almacen = crearAlmacen();
    const desactivado = cambiarActivo(
      historialCon([crearCiclo("IFC303")]),
      false,
    );
    guardarHistorial(desactivado, almacen);
    const leido = leerHistorial(almacen);
    expect(leido.activo).toBe(false);
    expect(leido.items).toEqual([]);
    expect(agregarEntrada(leido, crearCiclo("SAN301"))).toBe(leido);
  });
});
