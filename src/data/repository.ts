import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { CCAA_METADATA, getCcaaMeta, type CcaaMetadata } from "@/data/ccaa-metadata";
import { FAMILIAS_META } from "@/data/familias";
import { GRADO_LABEL, GRADO_ORDEN } from "@/lib/constants";
import {
  claveCicloComparacion,
  limpiarNombreOficial,
  nombreCortoOficial,
  partesCicloEducaweb,
} from "@/lib/catalogo";
import {
  getClaveUnicaRegistro,
  getRangoNotas,
  normalizarTexto,
  prepararRegistros,
} from "@/lib/fp-utils";
import { construirIndicePreferencias } from "@/lib/lista-preferencias";
import { comprimirRegistros, type PayloadComunidad } from "@/lib/payload";
import { comprimirHistorico, type PayloadHistorico } from "@/lib/historico-payload";
import {
  CatalogoCiclosSchema,
  DatasetComunidadSchema,
  DatasetHistoricoSchema,
  GRADOS,
  type ArchivoCcaa,
  type CicloCatalogo,
  type CicloDestacado,
  type CicloDestacadoComunidad,
  type CicloOficial,
  type ComunidadId,
  type DatasetComunidad,
  type DatasetHistorico,
  type Grado,
  type Modalidad,
  type OpcionesFiltrosCatalogo,
  type RegistroAdmision,
  type RegistroFP,
  type ResumenCatalogo,
  type ResumenComunidad,
  type ResumenFamilia,
  type ResumenGrado,
  type SearchIndexItem,
  type Turno,
} from "@/types/fp";
import { MODALIDADES, TURNOS } from "@/types/fp-base";

const DATA_DIR = path.join(process.cwd(), "data", "ccaa");
const HISTORICO_DIR = path.join(process.cwd(), "data", "historico");
const CATALOGO_PATH = path.join(process.cwd(), "data", "catalogo-ciclos.json");

const resumenGradoVacio = (): ResumenGrado => ({
  ciclos: 0,
  registros: 0,
  centros: 0,
  rango: null,
});

function formatearErroresZod(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const ruta = issue.path.length > 0 ? issue.path.join(".") : "(raíz)";
    return `${ruta}: ${issue.message}`;
  });
}

function buscarDuplicados(registros: RegistroAdmision[]): string[] {
  const vistos = new Map<string, number>();
  const errores: string[] = [];
  registros.forEach((registro, index) => {
    const clave = getClaveUnicaRegistro(registro);
    const anterior = vistos.get(clave);
    if (anterior !== undefined) {
      errores.push(
        `registros.${index}: fila duplicada (misma oferta, vía y adjudicación que registros.${anterior})`,
      );
    } else {
      vistos.set(clave, index);
    }
  });
  return errores;
}

const cacheDatasets = new Map<ComunidadId, ArchivoCcaa<DatasetComunidad>>();
const cacheResumenes = new Map<ComunidadId, ResumenComunidad>();
const cacheCargas = new Map<ComunidadId, CargaComunidad | null>();
const cachePayloads = new Map<ComunidadId, PayloadComunidad | null>();
let cacheTodosRegistros: RegistroFP[] | null = null;
let cacheIndicePreferencias: Map<string, RegistroFP> | null = null;
let cacheResumenFamilias: ResumenFamilia[] | null = null;
let cacheCiclosDestacados: CicloDestacado[] | null = null;
let cacheSearchIndex: SearchIndexItem[] | null = null;
let cacheSugerenciasBusqueda: { items: SearchIndexItem[]; total: number } | null = null;

function leerDatasetSinCache(id: ComunidadId): ArchivoCcaa<DatasetComunidad> {
  const ruta = path.join(DATA_DIR, `${id}.json`);
  if (!fs.existsSync(ruta)) return { estado: "inexistente" };

  let json: unknown;
  try {
    json = JSON.parse(fs.readFileSync(ruta, "utf8"));
  } catch (error) {
    return {
      estado: "invalido",
      errores: [`No se pudo leer el JSON: ${(error as Error).message}`],
    };
  }

  const resultado = DatasetComunidadSchema.safeParse(json);
  if (!resultado.success) {
    return { estado: "invalido", errores: formatearErroresZod(resultado.error) };
  }

  const duplicados = buscarDuplicados(resultado.data.registros);
  if (duplicados.length > 0) {
    return { estado: "invalido", errores: duplicados };
  }

  return { estado: "ok", data: resultado.data };
}

/** Lee y valida `data/ccaa/<slug>.json`. El resultado se memoriza por proceso. */
export function leerDatasetComunidad(id: ComunidadId): ArchivoCcaa<DatasetComunidad> {
  const enCache = cacheDatasets.get(id);
  if (enCache) return enCache;

  const resultado = leerDatasetSinCache(id);
  if (resultado.estado === "invalido") {
    console.error(`[datos] data/ccaa/${id}.json no es válido:\n- ${resultado.errores.join("\n- ")}`);
  }
  cacheDatasets.set(id, resultado);
  return resultado;
}

export interface CargaComunidad {
  dataset: DatasetComunidad;
  registros: RegistroFP[];
}

export function getCargaComunidad(id: ComunidadId): CargaComunidad | null {
  if (cacheCargas.has(id)) return cacheCargas.get(id) ?? null;
  const archivo = leerDatasetComunidad(id);
  const carga =
    archivo.estado === "ok"
      ? {
          dataset: archivo.data,
          registros: prepararRegistros(archivo.data.registros, archivo.data.isSampleData),
        }
      : null;
  cacheCargas.set(id, carga);
  return carga;
}

/**
 * Payload compacto servidor→cliente de una comunidad. Se calcula una sola vez
 * por proceso: comprimir 5.000+ filas en cada petición SSR era trabajo repetido.
 */
export function getPayloadComunidad(id: ComunidadId): PayloadComunidad | null {
  if (cachePayloads.has(id)) return cachePayloads.get(id) ?? null;
  const carga = getCargaComunidad(id);
  const payload = carga ? comprimirRegistros(carga.registros) : null;
  cachePayloads.set(id, payload);
  return payload;
}

export function getRegistrosComunidad(id: ComunidadId): RegistroFP[] {
  return getCargaComunidad(id)?.registros ?? [];
}

/* ───────────────────────── Histórico (sidecar) ───────────────────────── */

const cacheHistoricos = new Map<ComunidadId, ArchivoCcaa<DatasetHistorico>>();
const cachePayloadsHistoricos = new Map<ComunidadId, PayloadHistorico | null>();

function leerHistoricoSinCache(id: ComunidadId): ArchivoCcaa<DatasetHistorico> {
  const ruta = path.join(HISTORICO_DIR, `${id}.json`);
  if (!fs.existsSync(ruta)) return { estado: "inexistente" };

  let json: unknown;
  try {
    json = JSON.parse(fs.readFileSync(ruta, "utf8"));
  } catch (error) {
    return {
      estado: "invalido",
      errores: [`No se pudo leer el JSON histórico: ${(error as Error).message}`],
    };
  }

  const resultado = DatasetHistoricoSchema.safeParse(json);
  if (!resultado.success) {
    return { estado: "invalido", errores: formatearErroresZod(resultado.error) };
  }
  if (resultado.data.comunidadId !== id) {
    return {
      estado: "invalido",
      errores: [
        `El histórico declara comunidadId «${resultado.data.comunidadId}» pero el archivo es «${id}»`,
      ],
    };
  }
  return { estado: "ok", data: resultado.data };
}

/** Lee y valida `data/historico/<slug>.json`. Memorizado por proceso. */
export function leerHistoricoComunidad(id: ComunidadId): ArchivoCcaa<DatasetHistorico> {
  const enCache = cacheHistoricos.get(id);
  if (enCache) return enCache;

  const resultado = leerHistoricoSinCache(id);
  if (resultado.estado === "invalido") {
    console.error(
      `[datos] data/historico/${id}.json no es válido:\n- ${resultado.errores.join("\n- ")}`,
    );
  }
  cacheHistoricos.set(id, resultado);
  return resultado;
}

export function getHistoricoComunidad(id: ComunidadId): DatasetHistorico | null {
  const archivo = leerHistoricoComunidad(id);
  return archivo.estado === "ok" ? archivo.data : null;
}

export function getComunidadesConHistorico(): ComunidadId[] {
  return CCAA_METADATA.map((meta) => meta.id).filter(
    (id) => leerHistoricoComunidad(id).estado === "ok",
  );
}

export function getPayloadHistoricoComunidad(id: ComunidadId): PayloadHistorico | null {
  if (cachePayloadsHistoricos.has(id)) return cachePayloadsHistoricos.get(id) ?? null;
  const dataset = getHistoricoComunidad(id);
  const payload = dataset ? comprimirHistorico(dataset) : null;
  cachePayloadsHistoricos.set(id, payload);
  return payload;
}

export function getResumenComunidad(id: ComunidadId): ResumenComunidad {
  const enCache = cacheResumenes.get(id);
  if (enCache) return enCache;

  const meta = getCcaaMeta(id);
  if (!meta) throw new Error(`Comunidad desconocida: ${id}`);

  const carga = getCargaComunidad(id);

  if (!carga) {
    const resumen: ResumenComunidad = {
      id,
      nombre: meta.nombre,
      nombreOficial: meta.nombreOficial,
      tieneDatos: false,
      isSampleData: false,
      totalRegistros: 0,
      totalCiclos: 0,
      totalCentros: 0,
      registrosConCorte: 0,
      curso: null,
      fechaActualizacion: null,
      porGrado: {
        basico: resumenGradoVacio(),
        medio: resumenGradoVacio(),
        superior: resumenGradoVacio(),
        especializacion: resumenGradoVacio(),
      },
      rangoGeneral: null,
      destacados: [],
      urlPortal: meta.portalOficial.url,
      urlAdmision: meta.portalAdmision.url,
      nombrePortalAdmision: meta.portalAdmision.nombre,
      notasPublicas: meta.notasPublicas,
    };
    cacheResumenes.set(id, resumen);
    return resumen;
  }

  const { dataset, registros } = carga;
  const porGrado = Object.fromEntries(
    (["basico", "medio", "superior", "especializacion"] as Grado[]).map((grado) => {
      const delGrado = registros.filter((r) => r.ciclo.grado === grado);
      return [
        grado,
        {
          ciclos: new Set(delGrado.map((r) => r.ciclo.codigoCiclo)).size,
          registros: delGrado.length,
          centros: new Set(delGrado.map((r) => r.centro.codigoCentro)).size,
          rango: getRangoNotas(delGrado),
        },
      ];
    }),
  ) as Record<Grado, ResumenGrado>;

  const cursos = [...new Set(registros.map((r) => r.admision.curso))].sort();
  const fechas = registros
    .map((r) => r.admision.fuente.fechaActualizacion)
    .concat(dataset.fuenteGeneral?.fechaActualizacion ?? [])
    .filter(Boolean)
    .sort();

  // Ciclos con más centros publicados en la comunidad (oferta, no demanda).
  // Se calcula una sola vez por comunidad y alimenta el panel del mapa.
  const porCiclo = new Map<
    string,
    { nombre: string; codigoCiclo: string; grado: Grado; centros: Set<string>; registros: number }
  >();
  for (const r of registros) {
    const clave = `${r.ciclo.grado}|${r.ciclo.codigoCiclo}`;
    const actual = porCiclo.get(clave) ?? {
      nombre: r.ciclo.nombre,
      codigoCiclo: r.ciclo.codigoCiclo,
      grado: r.ciclo.grado,
      centros: new Set<string>(),
      registros: 0,
    };
    actual.centros.add(r.centro.codigoCentro);
    actual.registros += 1;
    porCiclo.set(clave, actual);
  }
  const destacados: CicloDestacadoComunidad[] = [...porCiclo.values()]
    .sort(
      (a, b) =>
        b.centros.size - a.centros.size ||
        b.registros - a.registros ||
        a.nombre.localeCompare(b.nombre, "es"),
    )
    .slice(0, 3)
    .map((c) => ({
      nombre: c.nombre,
      codigoCiclo: c.codigoCiclo,
      grado: c.grado,
      centros: c.centros.size,
      registros: c.registros,
    }));

  const resumen: ResumenComunidad = {
    id,
    nombre: meta.nombre,
    nombreOficial: meta.nombreOficial,
    tieneDatos: true,
    isSampleData: dataset.isSampleData,
    totalRegistros: registros.length,
    totalCiclos: new Set(registros.map((r) => r.ciclo.codigoCiclo)).size,
    totalCentros: new Set(registros.map((r) => r.centro.codigoCentro)).size,
    registrosConCorte: registros.filter(
      (r) => r.admision.estado === "con_corte" && r.admision.notaCorte !== null,
    ).length,
    // Si una comunidad mezcla cursos (p. ej. grados D de 2025-2026 y cursos
    // de especialización de 2026-2027), se muestran todos sin ocultar ninguno.
    curso: cursos.length > 0 ? cursos.join(" · ") : null,
    fechaActualizacion: fechas[fechas.length - 1] ?? null,
    porGrado,
    rangoGeneral: getRangoNotas(registros),
    destacados,
    urlPortal: meta.portalOficial.url,
    urlAdmision: meta.portalAdmision.url,
    nombrePortalAdmision: meta.portalAdmision.nombre,
    notasPublicas: meta.notasPublicas,
  };
  cacheResumenes.set(id, resumen);
  return resumen;
}

export function getResumenesComunidades(): ResumenComunidad[] {
  return CCAA_METADATA.map((meta) => getResumenComunidad(meta.id));
}

/** Todos los registros de las comunidades con archivo válido. */
export function getAllRegistrosCargados(): RegistroFP[] {
  if (!cacheTodosRegistros) {
    cacheTodosRegistros = CCAA_METADATA.flatMap((meta) => getRegistrosComunidad(meta.id));
  }
  return cacheTodosRegistros;
}

/**
 * Resuelve claves estables de «Mi lista de preferencias» contra los datos
 * vigentes. Devuelve un resultado por clave, en el mismo orden, con `null` si
 * la clave ya no existe. El índice se construye una vez por proceso.
 */
export function getRegistrosPorClavesPreferencia(
  claves: readonly string[],
): { clave: string; registro: RegistroFP | null }[] {
  if (!cacheIndicePreferencias) {
    cacheIndicePreferencias = construirIndicePreferencias(getAllRegistrosCargados());
  }
  return claves.map((clave) => ({
    clave,
    registro: cacheIndicePreferencias?.get(clave) ?? null,
  }));
}

export function getResumenFamilias(): ResumenFamilia[] {
  if (cacheResumenFamilias) return cacheResumenFamilias;
  const registros = getAllRegistrosCargados();
  const acumulado = new Map<
    string,
    { ciclos: Set<string>; registros: number; comunidades: Set<string> }
  >();

  for (const r of registros) {
    const actual = acumulado.get(r.ciclo.familiaProfesional) ?? {
      ciclos: new Set<string>(),
      registros: 0,
      comunidades: new Set<string>(),
    };
    actual.ciclos.add(`${r.comunidadId}:${r.ciclo.codigoCiclo}`);
    actual.registros += 1;
    actual.comunidades.add(r.comunidadId);
    acumulado.set(r.ciclo.familiaProfesional, actual);
  }

  cacheResumenFamilias = FAMILIAS_META.map((familia) => {
    const datos = acumulado.get(familia.nombre);
    return {
      nombre: familia.nombre,
      ciclos: datos?.ciclos.size ?? 0,
      registros: datos?.registros ?? 0,
      comunidades: datos?.comunidades.size ?? 0,
    };
  });
  return cacheResumenFamilias;
}

/**
 * Ciclos con más oferta registrada en los datos cargados (no es una métrica de
 * demanda: cuenta centros y registros publicados). Se usa en la home.
 */
export function getCiclosDestacados(limite = 6): CicloDestacado[] {
  if (cacheCiclosDestacados) return cacheCiclosDestacados.slice(0, limite);
  const registros = getAllRegistrosCargados();
  const grupos = new Map<
    string,
    {
      nombre: string;
      codigoCiclo: string;
      grado: Grado;
      familiaProfesional: RegistroFP["ciclo"]["familiaProfesional"];
      registros: RegistroFP[];
      centros: Set<string>;
      comunidades: Map<ComunidadId, number>;
    }
  >();

  for (const r of registros) {
    const key = `${r.ciclo.codigoCiclo}|${r.ciclo.nombre}`;
    const grupo = grupos.get(key) ?? {
      nombre: r.ciclo.nombre,
      codigoCiclo: r.ciclo.codigoCiclo,
      grado: r.ciclo.grado,
      familiaProfesional: r.ciclo.familiaProfesional,
      registros: [],
      centros: new Set<string>(),
      comunidades: new Map<ComunidadId, number>(),
    };
    grupo.registros.push(r);
    grupo.centros.add(`${r.comunidadId}:${r.centro.codigoCentro}`);
    grupo.comunidades.set(r.comunidadId, (grupo.comunidades.get(r.comunidadId) ?? 0) + 1);
    grupos.set(key, grupo);
  }

  const nombreComunidad = new Map(CCAA_METADATA.map((c) => [c.id, c.nombre]));

  cacheCiclosDestacados = [...grupos.entries()]
    .map(([key, g]) => {
      const comunidadPrincipal =
        [...g.comunidades.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "galicia";
      return {
        key,
        nombre: g.nombre,
        codigoCiclo: g.codigoCiclo,
        grado: g.grado,
        familiaProfesional: g.familiaProfesional,
        registros: g.registros.length,
        centros: g.centros.size,
        comunidades: [...g.comunidades.keys()].map((id) => ({
          id,
          nombre: nombreComunidad.get(id) ?? id,
        })),
        comunidadPrincipal,
        rango: getRangoNotas(g.registros),
        isSampleData: g.registros.every((r) => r.isSampleData),
      } satisfies CicloDestacado;
    })
    .sort(
      (a, b) =>
        b.centros - a.centros ||
        b.registros - a.registros ||
        a.nombre.localeCompare(b.nombre, "es"),
    );

  return cacheCiclosDestacados.slice(0, limite);
}

/**
 * Índice de búsqueda global: ciclos, centros, localidades, familias y
 * comunidades. Se construye solo con datos cargados; las comunidades sin
 * archivo aparecen como destinos informativos.
 */
export function getSearchIndex(): SearchIndexItem[] {
  if (cacheSearchIndex) return cacheSearchIndex;
  const items: SearchIndexItem[] = [];
  const resumenes = getResumenesComunidades();
  const resumenPorId = new Map(resumenes.map((r) => [r.id, r]));
  const familias = getResumenFamilias();
  const familiaPorNombre = new Map(familias.map((f) => [f.nombre, f]));

  for (const meta of CCAA_METADATA) {
    const resumen = resumenPorId.get(meta.id);
    items.push({
      id: `comunidad:${meta.id}`,
      tipo: "comunidad",
      titulo: meta.nombre,
      subtitulo: resumen?.tieneDatos
        ? `${resumen.totalCiclos} ciclos · ${resumen.totalCentros} centros · ${resumen.curso?.includes("·") ? "cursos" : "curso"} ${resumen.curso}`
        : "Sin datos publicados · consulta el portal oficial",
      href: `/comunidades/${meta.id}`,
      keywords: `${meta.nombreOficial} ${meta.capital} comunidad autónoma`,
    });
  }

  for (const familia of FAMILIAS_META) {
    const conteo = familiaPorNombre.get(familia.nombre);
    items.push({
      id: `familia:${familia.id}`,
      tipo: "familia",
      titulo: familia.nombre,
      subtitulo: `${familia.consolidada ? "Familia profesional" : "Nueva familia profesional"} · ${conteo?.ciclos ?? 0} ciclos con cortes publicados`,
      href: `/?familia=${familia.id}#familias`,
      keywords: "familia profesional",
    });
  }

  for (const meta of CCAA_METADATA) {
    const registros = getRegistrosComunidad(meta.id);
    if (registros.length === 0) continue;

    const ciclos = new Map<
      string,
      {
        nombre: string;
        codigoCiclo: string;
        grado: Grado;
        familia: string;
        centros: Set<string>;
        sample: boolean;
      }
    >();
    const centros = new Map<
      string,
      {
        nombre: string;
        localidad: string;
        provincia: string;
        ciclos: Set<string>;
        sample: boolean;
      }
    >();
    const localidades = new Map<string, { provincia: string; sample: boolean }>();

    for (const r of registros) {
      const claveCiclo = `${r.ciclo.codigoCiclo}|${r.ciclo.nombre}`;
      const ciclo = ciclos.get(claveCiclo) ?? {
        nombre: r.ciclo.nombre,
        codigoCiclo: r.ciclo.codigoCiclo,
        grado: r.ciclo.grado,
        familia: r.ciclo.familiaProfesional,
        centros: new Set<string>(),
        sample: true,
      };
      ciclo.centros.add(r.centro.codigoCentro);
      ciclo.sample = ciclo.sample && r.isSampleData;
      ciclos.set(claveCiclo, ciclo);

      const centro = centros.get(r.centro.codigoCentro) ?? {
        nombre: r.centro.nombre,
        localidad: r.localidad,
        provincia: r.provincia,
        ciclos: new Set<string>(),
        sample: true,
      };
      centro.ciclos.add(claveCiclo);
      centro.sample = centro.sample && r.isSampleData;
      centros.set(r.centro.codigoCentro, centro);

      const loc = localidades.get(r.localidad) ?? {
        provincia: r.provincia,
        sample: true,
      };
      loc.sample = loc.sample && r.isSampleData;
      localidades.set(r.localidad, loc);
    }

    for (const [clave, ciclo] of ciclos) {
      items.push({
        id: `ciclo:${meta.id}:${clave}`,
        tipo: "ciclo",
        titulo: ciclo.nombre,
        subtitulo: `${GRADO_LABEL[ciclo.grado]} · ${meta.nombre} · ${ciclo.centros.size} ${ciclo.centros.size === 1 ? "centro" : "centros"}`,
        href: `/comunidades/${meta.id}?q=${encodeURIComponent(ciclo.codigoCiclo)}`,
        keywords: `${ciclo.codigoCiclo} ${ciclo.familia} ${meta.nombreOficial}`,
        comunidadId: meta.id,
        grado: ciclo.grado,
        isSampleData: ciclo.sample,
      });
    }

    for (const centro of centros.values()) {
      items.push({
        id: `centro:${meta.id}:${normalizarTexto(centro.nombre)}`,
        tipo: "centro",
        titulo: centro.nombre,
        subtitulo: `${centro.localidad}, ${centro.provincia} · ${meta.nombre} · ${centro.ciclos.size} ${centro.ciclos.size === 1 ? "ciclo" : "ciclos"}`,
        href: `/comunidades/${meta.id}?q=${encodeURIComponent(centro.nombre)}`,
        keywords: "centro instituto",
        comunidadId: meta.id,
        isSampleData: centro.sample,
      });
    }

    for (const [localidad, datos] of localidades) {
      items.push({
        id: `localidad:${meta.id}:${normalizarTexto(localidad)}`,
        tipo: "localidad",
        titulo: localidad,
        subtitulo: `${datos.provincia} · ${meta.nombre}`,
        href: `/comunidades/${meta.id}?localidad=${encodeURIComponent(localidad)}`,
        keywords: "municipio localidad",
        comunidadId: meta.id,
        isSampleData: datos.sample,
      });
    }
  }

  // Ciclos oficiales de TodoFP que todavía no tienen ninguna nota cargada.
  // Los que sí tienen notas ya están cubiertos por los elementos por comunidad.
  for (const ciclo of getCatalogoCiclos()) {
    if (ciclo.disponible) continue;
    items.push({
      id: `ciclo-oficial:${ciclo.id}`,
      tipo: "ciclo",
      titulo: ciclo.nombreMostrar,
      subtitulo: `${GRADO_LABEL[ciclo.grado]} · ${ciclo.familiaProfesional} · Sin datos publicados`,
      href: `/ciclos?q=${encodeURIComponent(ciclo.nombreCorto)}#catalogo`,
      keywords: `${ciclo.nombreCorto} ${ciclo.familiaProfesional}`,
      grado: ciclo.grado,
    });
  }

  cacheSearchIndex = items;
  return items;
}

/**
 * Sugerencias para el estado inicial del buscador (sin consulta): un puñado de
 * destinos útiles en lugar de obligar a descargar todo el índice en el móvil.
 */
export function getSugerenciasBusqueda(): { items: SearchIndexItem[]; total: number } {
  if (cacheSugerenciasBusqueda) return cacheSugerenciasBusqueda;

  const items: SearchIndexItem[] = [];
  for (const ciclo of getCiclosDestacados(5)) {
    items.push({
      id: `sugerencia:ciclo:${ciclo.key}`,
      tipo: "ciclo",
      titulo: ciclo.nombre,
      subtitulo: `${GRADO_LABEL[ciclo.grado]} · ${ciclo.centros} centros en ${ciclo.comunidades.length} comunidades`,
      href: `/comunidades/${ciclo.comunidadPrincipal}?q=${encodeURIComponent(ciclo.codigoCiclo)}`,
      keywords: `${ciclo.nombre} ${ciclo.codigoCiclo} ${ciclo.familiaProfesional}`,
      comunidadId: ciclo.comunidadPrincipal,
      grado: ciclo.grado,
    });
  }

  const resumenes = getResumenesComunidades()
    .filter((r) => r.tieneDatos)
    .sort((a, b) => b.totalRegistros - a.totalRegistros)
    .slice(0, 6);
  for (const resumen of resumenes) {
    const meta = getCcaaMeta(resumen.id);
    if (!meta) continue;
    items.push({
      id: `sugerencia:comunidad:${meta.id}`,
      tipo: "comunidad",
      titulo: meta.nombre,
      subtitulo: `${resumen.totalCiclos} ciclos · ${resumen.totalCentros} centros · ${resumen.curso?.includes("·") ? "cursos" : "curso"} ${resumen.curso}`,
      href: `/comunidades/${meta.id}`,
      keywords: `${meta.nombreOficial} ${meta.capital} comunidad autónoma`,
      comunidadId: meta.id,
    });
  }

  const familiasConDatos = getResumenFamilias()
    .filter((f) => f.ciclos > 0)
    .sort((a, b) => b.registros - a.registros || b.ciclos - a.ciclos)
    .slice(0, 4);
  for (const conteo of familiasConDatos) {
    const meta = FAMILIAS_META.find((f) => f.nombre === conteo.nombre);
    if (!meta) continue;
    items.push({
      id: `sugerencia:familia:${meta.id}`,
      tipo: "familia",
      titulo: meta.nombre,
      subtitulo: `Familia profesional · ${conteo.ciclos} ciclos con cortes publicados`,
      href: `/?familia=${meta.id}#familias`,
      keywords: `familia profesional ${meta.nombre}`,
    });
  }

  cacheSugerenciasBusqueda = { items, total: getSearchIndex().length };
  return cacheSugerenciasBusqueda;
}

/* ───────────────────────── Catálogo oficial de TodoFP ───────────────────────── */

let cacheCatalogoOficial: CicloOficial[] | null = null;
let cacheCatalogoCompleto: CicloCatalogo[] | null = null;
let cacheCatalogoFecha: string | null = null;
let cacheOpcionesCatalogo: OpcionesFiltrosCatalogo | null = null;

function leerCatalogoOficial(): CicloOficial[] {
  if (cacheCatalogoOficial) return cacheCatalogoOficial;
  if (!fs.existsSync(CATALOGO_PATH)) {
    console.error("[datos] Falta data/catalogo-ciclos.json. Ejecuta `node scripts/build-catalog.mjs`.");
    cacheCatalogoOficial = [];
    return cacheCatalogoOficial;
  }
  try {
    const json: unknown = JSON.parse(fs.readFileSync(CATALOGO_PATH, "utf8"));
    const parsed = CatalogoCiclosSchema.safeParse(json);
    if (!parsed.success) {
      console.error(
        `[datos] data/catalogo-ciclos.json no es válido:\n- ${parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("\n- ")}`,
      );
      cacheCatalogoOficial = [];
      return cacheCatalogoOficial;
    }
    cacheCatalogoOficial = parsed.data.ciclos;
    cacheCatalogoFecha = parsed.data.fuente.fechaActualizacion ?? null;
  } catch (error) {
    console.error(`[datos] No se pudo leer el catálogo oficial: ${(error as Error).message}`);
    cacheCatalogoOficial = [];
  }
  return cacheCatalogoOficial;
}

/** Fecha de consulta del catálogo oficial de TodoFP (fuente del catálogo). */
export function getFechaCatalogo(): string | null {
  leerCatalogoOficial();
  return cacheCatalogoFecha;
}

/**
 * Catálogo oficial completo (224 ciclos de 27 familias y 4 niveles) cruzado con
 * los últimos cortes publicados. Cada ciclo indica en qué comunidades hay cortes
 * y cuántos registros/centros existen; si no hay ninguno, `disponible: false`.
 */
export function getCatalogoCiclos(): CicloCatalogo[] {
  if (cacheCatalogoCompleto) return cacheCatalogoCompleto;

  const oficiales = leerCatalogoOficial();
  const registros = getAllRegistrosCargados();
  const nombreComunidad = new Map(CCAA_METADATA.map((c) => [c.id, c.nombre]));
  const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

  const claveProvincia = (comunidadId: string, provincia: string) =>
    `${comunidadId}\u001f${provincia}`;
  const claveLocalidad = (comunidadId: string, provincia: string, localidad: string) =>
    `${comunidadId}\u001f${provincia}\u001f${localidad}`;

  type Acumulado = {
    registros: number;
    centros: Set<string>;
    comunidades: Map<ComunidadId, { registros: number; consulta?: string }>;
    provincias: Set<string>;
    localidades: Set<string>;
    modalidades: Set<Modalidad>;
    turnos: Set<Turno>;
    viasAcceso: Set<string>;
  };
  const acumulado = new Map<string, Acumulado>();

  const comunidadesPresentes = new Set<ComunidadId>();
  const provinciasPresentes = new Map<string, { comunidadId: ComunidadId; nombre: string }>();
  const localidadesPresentes = new Map<
    string,
    { comunidadId: ComunidadId; provincia: string; nombre: string }
  >();
  const modalidadesPresentes = new Set<Modalidad>();
  const turnosPresentes = new Set<Turno>();
  const viasPresentes = new Set<string>();

  for (const r of registros) {
    comunidadesPresentes.add(r.comunidadId);
    const claveProv = claveProvincia(r.comunidadId, r.provincia);
    if (!provinciasPresentes.has(claveProv)) {
      provinciasPresentes.set(claveProv, {
        comunidadId: r.comunidadId,
        nombre: r.provincia,
      });
    }
    const claveLoc = claveLocalidad(r.comunidadId, r.provincia, r.localidad);
    if (!localidadesPresentes.has(claveLoc)) {
      localidadesPresentes.set(claveLoc, {
        comunidadId: r.comunidadId,
        provincia: r.provincia,
        nombre: r.localidad,
      });
    }
    modalidadesPresentes.add(r.ciclo.modalidad);
    turnosPresentes.add(r.ciclo.turno);
    viasPresentes.add(r.admision.viaAcceso);

    for (const parte of partesCicloEducaweb(r.ciclo.nombre)) {
      const clave = `${r.ciclo.grado}|${parte}`;
      const actual = acumulado.get(clave) ?? {
        registros: 0,
        centros: new Set<string>(),
        comunidades: new Map<ComunidadId, { registros: number; consulta?: string }>(),
        provincias: new Set<string>(),
        localidades: new Set<string>(),
        modalidades: new Set<Modalidad>(),
        turnos: new Set<Turno>(),
        viasAcceso: new Set<string>(),
      };
      actual.registros += 1;
      actual.centros.add(`${r.comunidadId}:${r.centro.codigoCentro}`);
      const com = actual.comunidades.get(r.comunidadId) ?? { registros: 0 };
      com.registros += 1;
      if (!com.consulta) com.consulta = r.ciclo.codigoCiclo;
      actual.comunidades.set(r.comunidadId, com);
      actual.provincias.add(claveProv);
      actual.localidades.add(claveLoc);
      actual.modalidades.add(r.ciclo.modalidad);
      actual.turnos.add(r.ciclo.turno);
      actual.viasAcceso.add(r.admision.viaAcceso);
      acumulado.set(clave, actual);
    }
  }

  const ordenComunidad = new Map(
    CCAA_METADATA.map((meta, indice) => [meta.id as string, indice]),
  );
  const comunidadesOrdenadas = CCAA_METADATA.filter((meta) =>
    comunidadesPresentes.has(meta.id),
  ).map((meta) => ({ id: meta.id, nombre: meta.nombre }));

  const provincias = [...provinciasPresentes.values()].sort(
    (a, b) =>
      (ordenComunidad.get(a.comunidadId) ?? 0) - (ordenComunidad.get(b.comunidadId) ?? 0) ||
      collator.compare(a.nombre, b.nombre),
  );
  const provinciasPos = new Map(
    provincias.map((provincia, indice) => [
      claveProvincia(provincia.comunidadId, provincia.nombre),
      indice,
    ]),
  );

  const localidades = [...localidadesPresentes.values()].sort(
    (a, b) =>
      (ordenComunidad.get(a.comunidadId) ?? 0) - (ordenComunidad.get(b.comunidadId) ?? 0) ||
      collator.compare(a.provincia, b.provincia) ||
      collator.compare(a.nombre, b.nombre),
  );
  const localidadesPos = new Map(
    localidades.map((localidad, indice) => [
      claveLocalidad(localidad.comunidadId, localidad.provincia, localidad.nombre),
      indice,
    ]),
  );

  const modalidades = MODALIDADES.filter((modalidad) => modalidadesPresentes.has(modalidad));
  const turnos = TURNOS.filter((turno) => turnosPresentes.has(turno));
  const viasAcceso = [...viasPresentes].sort(collator.compare);

  const ciclosCruzados: CicloCatalogo[] = oficiales.map((ciclo) => {
    const nombreMostrar = limpiarNombreOficial(ciclo.nombre);
    const nombreCorto = nombreCortoOficial(ciclo.nombre);
    const clave = `${ciclo.grado}|${claveCicloComparacion(nombreCorto)}`;
    const datos = acumulado.get(clave);
    const comunidades = datos
      ? [...datos.comunidades.entries()]
          .map(([id, valor]) => ({
            id,
            nombre: nombreComunidad.get(id) ?? id,
            registros: valor.registros,
            ...(valor.consulta ? { consulta: valor.consulta } : {}),
          }))
          .sort((a, b) => b.registros - a.registros || a.nombre.localeCompare(b.nombre, "es"))
      : [];
    const principal = comunidades[0];
    return {
      ...ciclo,
      nombreMostrar,
      nombreCorto,
      disponible: comunidades.length > 0,
      comunidades,
      totalRegistros: datos?.registros ?? 0,
      totalCentros: datos?.centros.size ?? 0,
      ...(principal ? { comunidadPrincipal: principal.id } : {}),
      ...(principal && datos?.comunidades.get(principal.id)?.consulta
        ? { consulta: datos.comunidades.get(principal.id)!.consulta }
        : {}),
      provinciasIdx: datos
        ? [...datos.provincias]
            .map((clave) => provinciasPos.get(clave))
            .filter((indice): indice is number => indice !== undefined)
            .sort((a, b) => a - b)
        : [],
      localidadesIdx: datos
        ? [...datos.localidades]
            .map((clave) => localidadesPos.get(clave))
            .filter((indice): indice is number => indice !== undefined)
            .sort((a, b) => a - b)
        : [],
      modalidades: datos
        ? MODALIDADES.filter((modalidad) => datos.modalidades.has(modalidad))
        : [],
      turnos: datos ? TURNOS.filter((turno) => datos.turnos.has(turno)) : [],
      viasAcceso: datos ? [...datos.viasAcceso].sort(collator.compare) : [],
    } satisfies CicloCatalogo;
  });

  cacheOpcionesCatalogo = {
    comunidades: comunidadesOrdenadas,
    provincias,
    localidades,
    modalidades,
    turnos,
    viasAcceso,
  };

  // Primero los ciclos con notas cargadas; después, por nivel, familia y nombre.
  cacheCatalogoCompleto = ciclosCruzados.sort(
    (a, b) =>
      Number(b.disponible) - Number(a.disponible) ||
      GRADO_ORDEN.indexOf(a.grado) - GRADO_ORDEN.indexOf(b.grado) ||
      a.familiaProfesional.localeCompare(b.familiaProfesional, "es") ||
      a.nombreMostrar.localeCompare(b.nombreMostrar, "es"),
  );

  return cacheCatalogoCompleto;
}

/** Opciones y diccionario geográfico para los filtros del catálogo de ciclos. */
export function getOpcionesFiltrosCatalogo(): OpcionesFiltrosCatalogo {
  if (!cacheCatalogoCompleto || !cacheOpcionesCatalogo) getCatalogoCiclos();
  return cacheOpcionesCatalogo!;
}

export function getResumenCatalogo(): ResumenCatalogo {
  const catalogo = getCatalogoCiclos();
  const porGrado = Object.fromEntries(
    GRADOS.map((grado) => {
      const delGrado = catalogo.filter((c) => c.grado === grado);
      return [grado, { total: delGrado.length, conNotas: delGrado.filter((c) => c.disponible).length }];
    }),
  ) as ResumenCatalogo["porGrado"];

  const familias = new Set(catalogo.map((c) => c.familiaProfesional));
  const familiasConNotas = new Set(
    catalogo.filter((c) => c.disponible).map((c) => c.familiaProfesional),
  );
  const conNotas = catalogo.filter((c) => c.disponible).length;

  return {
    total: catalogo.length,
    conNotas,
    sinNotas: catalogo.length - conNotas,
    familias: familias.size,
    familiasConNotas: familiasConNotas.size,
    porGrado,
  };
}

/** Utilidad para páginas y depuración: metadatos + resumen + carga. */
export function getFichaComunidad(id: ComunidadId): {
  meta: CcaaMetadata;
  resumen: ResumenComunidad;
  carga: CargaComunidad | null;
} {
  const meta = getCcaaMeta(id);
  if (!meta) throw new Error(`Comunidad desconocida: ${id}`);
  return { meta, resumen: getResumenComunidad(id), carga: getCargaComunidad(id) };
}
