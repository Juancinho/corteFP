import { GRADO_ORDEN } from "@/lib/constants";
import { normalizarTexto } from "@/lib/fp-utils";
import {
  distanciaKm,
  parsePrecision,
  parseRadioKm,
  parseTipoLocalidad,
  redondearDistancia,
} from "@/lib/geo-cerca";
import {
  RADIO_POR_DEFECTO,
  type CoberturaCerca,
  type CentroCerca,
  type LocalidadCerca,
  type OfertaCerca,
  type PrecisionUbicacion,
  type RadioKm,
  type RespuestaCerca,
} from "@/types/cerca";
import type {
  ComunidadId,
  EstadoAdmision,
  FamiliaProfesional,
  Grado,
  Modalidad,
  RegistroFP,
  Turno,
} from "@/types/fp";

/* ───────────────────────── Localidades ───────────────────────── */

export interface EntradaLocalidad extends LocalidadCerca {
  cp?: string;
  alias?: string[];
  nombreNorm: string;
  aliasNorm: string;
  provinciaNorm: string;
  terminos: string;
  prioridad: number;
}

export function crearEntradaLocalidad(
  datos: Omit<LocalidadCerca, "id"> & { id: string; alias?: string[]; cp?: string; prioridad?: number },
): EntradaLocalidad {
  const alias = datos.alias?.filter(Boolean) ?? [];
  const nombreNorm = normalizarTexto(datos.nombre);
  const aliasNorm = alias.map((a) => normalizarTexto(a)).join(" ");
  const provinciaNorm = normalizarTexto(datos.provincia);
  const detalleNorm = datos.detalle ? normalizarTexto(datos.detalle) : "";
  return {
    ...datos,
    alias,
    nombreNorm,
    aliasNorm,
    provinciaNorm,
    terminos: [nombreNorm, aliasNorm, provinciaNorm, datos.cp ?? "", detalleNorm].filter(Boolean).join(" "),
    prioridad: datos.prioridad ?? (datos.tipo === "municipio" ? 2 : datos.tipo === "cp" ? 1 : 0),
  };
}

export function parsearIdLocalidad(id: string): { tipo: "municipio" | "cp" | "entidad"; valor: string } | null {
  const m = /^(m|cp|e)-([a-zA-Z0-9]+)$/.exec(id.trim());
  if (!m) return null;
  const tipo = m[1] === "m" ? "municipio" : m[1] === "cp" ? "cp" : "entidad";
  return { tipo, valor: m[2]! };
}

function aLocalidad(e: EntradaLocalidad): LocalidadCerca {
  return {
    id: e.id,
    tipo: e.tipo,
    nombre: e.nombre,
    provincia: e.provincia,
    comunidadId: e.comunidadId,
    lat: e.lat,
    lon: e.lon,
    ...(e.detalle ? { detalle: e.detalle } : {}),
  };
}

/**
 * Búsqueda tolerante a acentos de municipios, entidades de población y códigos
 * postales. No usa red: trabaja sobre la tabla offline cargada en servidor.
 */
export function buscarLocalidades(
  entradas: EntradaLocalidad[],
  consulta: string,
  limite = 8,
): LocalidadCerca[] {
  const q = normalizarTexto(consulta);
  if (q.length < 2) return [];
  const qCompacto = q.replace(/\s+/g, "");

  // Código postal: coincidencia exacta o por prefijo.
  if (/^\d{2,5}$/.test(qCompacto)) {
    const cps = entradas
      .filter((e) => e.tipo === "cp" && e.cp?.startsWith(qCompacto))
      .sort(
        (a, b) =>
          Number(b.cp === qCompacto) - Number(a.cp === qCompacto) ||
          (a.cp ?? "").localeCompare(b.cp ?? ""),
      )
      .slice(0, Math.min(4, limite));
    if (cps.length > 0) return cps.map(aLocalidad);
  }

  const terminos = q.split(" ").filter(Boolean);
  const puntuadas: { e: EntradaLocalidad; puntos: number }[] = [];
  for (const e of entradas) {
    if (!terminos.every((t) => e.terminos.includes(t))) continue;
    let puntos = 0;
    if (e.nombreNorm === q) puntos = 100;
    else if (e.nombreNorm.startsWith(q)) puntos = 86;
    else if (e.aliasNorm && (e.aliasNorm === q || e.aliasNorm.split(" ").includes(q))) puntos = 82;
    else if (e.nombreNorm.split(" ").some((palabra) => palabra.startsWith(q))) puntos = 76;
    else if (e.nombreNorm.includes(q)) puntos = 64;
    else puntos = 48;
    if (e.provinciaNorm === q) puntos += 18;
    if (terminos.length > 1 && e.nombreNorm.startsWith(terminos[0]!)) puntos += 4;
    // Desempate: nombres más cortos y municipios antes que entidades.
    puntos -= Math.min(6, Math.floor(e.nombreNorm.length / 18));
    puntuadas.push({ e, puntos: puntos + e.prioridad });
  }
  puntuadas.sort(
    (a, b) =>
      b.puntos - a.puntos ||
      a.e.nombre.length - b.e.nombre.length ||
      a.e.nombre.localeCompare(b.e.nombre, "es"),
  );
  return puntuadas.slice(0, limite).map((p) => aLocalidad(p.e));
}

export function resolverLocalidad(
  entradas: EntradaLocalidad[],
  id: string,
): LocalidadCerca | null {
  const e = entradas.find((x) => x.id === id.trim());
  return e ? aLocalidad(e) : null;
}

export function localidadesMasCercanas(
  entradas: EntradaLocalidad[],
  lat: number,
  lon: number,
  limite = 3,
): LocalidadCerca[] {
  return entradas
    .filter((e) => e.tipo === "municipio" && Number.isFinite(e.lat) && Number.isFinite(e.lon))
    .map((e) => ({ e, d: distanciaKm(lat, lon, e.lat, e.lon) }))
    .sort((a, b) => a.d - b.d || a.e.nombre.localeCompare(b.e.nombre, "es"))
    .slice(0, limite)
    .map((x) => aLocalidad(x.e));
}

/* ───────────────────────── Índice de centros ───────────────────────── */

export interface OfertaIndice {
  id: string;
  ciclo: string;
  codigoCiclo: string;
  grado: Grado;
  familiaProfesional: FamiliaProfesional;
  modalidad: Modalidad;
  turno: Turno;
  curso: string;
  notaMin: number | null;
  notaMax: number | null;
  escalaMaxima: number;
  estado: EstadoAdmision;
  vias: number;
}

export interface CentroIndice {
  c: ComunidadId;
  id: string;
  n: string;
  l: string;
  p: string;
  lat: number | null;
  lon: number | null;
  pr: PrecisionUbicacion | null;
  of: OfertaIndice[];
}

export interface CentroSinUbicacion {
  c: ComunidadId;
  n: string;
  l: string;
  p: string;
}

export interface IndiceCerca {
  v: 1;
  generado: string;
  comunidades: Record<string, string>;
  centros: CentroIndice[];
  sinUbicacion: CentroSinUbicacion[];
  cobertura: CoberturaCerca;
}

export interface GeoCentro {
  c: string;
  id: string;
  lat: number;
  lon: number;
  p: string;
}

const ORDEN_ESTADO_SIN_CORTE: Record<string, number> = {
  sin_corte_vacantes: 0,
  por_prioridad: 1,
  sin_datos_publicados: 2,
  con_corte: 3,
};

function mejorEstadoSinCorte(actual: EstadoAdmision, nuevo: EstadoAdmision): EstadoAdmision {
  return (ORDEN_ESTADO_SIN_CORTE[nuevo] ?? 9) < (ORDEN_ESTADO_SIN_CORTE[actual] ?? 9) ? nuevo : actual;
}

/**
 * Construye el índice de «Centros cerca de mí» a partir de los registros ya
 * cargados y del catálogo de ubicaciones. Agrupa las filas de cada centro por
 * oferta (ciclo + modalidad + turno + curso) para no enviar 24k registros.
 */
export function construirIndiceCerca(
  registros: RegistroFP[],
  geos: GeoCentro[],
  comunidades: Record<string, string>,
  generado = new Date().toISOString().slice(0, 10),
): IndiceCerca {
  const geoPorClave = new Map(geos.map((g) => [`${g.c}|${g.id}`, g]));
  const porCentro = new Map<
    string,
    {
      base: Omit<CentroIndice, "lat" | "lon" | "pr" | "of">;
      ofertas: Map<
        string,
        OfertaIndice & { _conCorte: boolean; _prioridad: number }
      >;
    }
  >();

  for (const r of registros) {
    const clave = `${r.comunidadId}|${r.centro.codigoCentro}`;
    let centro = porCentro.get(clave);
    if (!centro) {
      centro = {
        base: {
          c: r.comunidadId,
          id: r.centro.codigoCentro,
          n: r.centro.nombre,
          l: r.localidad,
          p: r.provincia,
        },
        ofertas: new Map(),
      };
      porCentro.set(clave, centro);
    }
    const claveOferta = [
      r.ciclo.codigoCiclo,
      r.ciclo.nombre,
      r.ciclo.grado,
      r.ciclo.familiaProfesional,
      r.ciclo.modalidad,
      r.ciclo.turno,
      r.admision.curso,
    ].join("|");
    const conCorte =
      r.admision.estado === "con_corte" && r.admision.notaCorte !== null
        ? r.admision.notaCorte
        : null;
    const existente = centro.ofertas.get(claveOferta);
    if (!existente) {
      centro.ofertas.set(claveOferta, {
        id: r.id,
        ciclo: r.ciclo.nombre,
        codigoCiclo: r.ciclo.codigoCiclo,
        grado: r.ciclo.grado,
        familiaProfesional: r.ciclo.familiaProfesional,
        modalidad: r.ciclo.modalidad,
        turno: r.ciclo.turno,
        curso: r.admision.curso,
        notaMin: conCorte,
        notaMax: conCorte,
        escalaMaxima: r.admision.escalaMaxima,
        estado: r.admision.estado,
        vias: 1,
        _conCorte: conCorte !== null,
        _prioridad: conCorte ?? Number.POSITIVE_INFINITY,
      });
    } else {
      existente.vias += 1;
      if (conCorte !== null) {
        existente.notaMin = existente.notaMin === null ? conCorte : Math.min(existente.notaMin, conCorte);
        existente.notaMax = existente.notaMax === null ? conCorte : Math.max(existente.notaMax, conCorte);
        if (conCorte < existente._prioridad) {
          existente.id = r.id;
          existente.escalaMaxima = r.admision.escalaMaxima;
          existente._prioridad = conCorte;
        }
        existente.estado = "con_corte";
        existente._conCorte = true;
      } else if (!existente._conCorte) {
        existente.estado = mejorEstadoSinCorte(existente.estado, r.admision.estado);
      }
    }
  }

  const centros: CentroIndice[] = [];
  const sinUbicacion: CentroSinUbicacion[] = [];
  let exactos = 0;
  let municipio = 0;
  let entidad = 0;

  for (const [clave, valor] of porCentro) {
    const geo = geoPorClave.get(clave);
    const ofertas: OfertaIndice[] = [...valor.ofertas.values()]
      .map((oferta) => ({
        id: oferta.id,
        ciclo: oferta.ciclo,
        codigoCiclo: oferta.codigoCiclo,
        grado: oferta.grado,
        familiaProfesional: oferta.familiaProfesional,
        modalidad: oferta.modalidad,
        turno: oferta.turno,
        curso: oferta.curso,
        notaMin: oferta.notaMin,
        notaMax: oferta.notaMax,
        escalaMaxima: oferta.escalaMaxima,
        estado: oferta.estado,
        vias: oferta.vias,
      }))
      .sort(
        (a, b) =>
          GRADO_ORDEN.indexOf(a.grado) - GRADO_ORDEN.indexOf(b.grado) ||
          a.ciclo.localeCompare(b.ciclo, "es") ||
          a.turno.localeCompare(b.turno, "es") ||
          a.modalidad.localeCompare(b.modalidad, "es"),
      );
    let lat: number | null = null;
    let lon: number | null = null;
    let precision: PrecisionUbicacion | null = null;
    if (geo) {
      const p = parsePrecision(geo.p);
      if (p && Number.isFinite(geo.lat) && Number.isFinite(geo.lon)) {
        lat = geo.lat;
        lon = geo.lon;
        precision = p;
        if (p === "centro") exactos += 1;
        else if (p === "municipio") municipio += 1;
        else entidad += 1;
      }
    }
    if (lat === null || lon === null || precision === null) {
      sinUbicacion.push({ c: valor.base.c, n: valor.base.n, l: valor.base.l, p: valor.base.p });
    }
    centros.push({ ...valor.base, lat, lon, pr: precision, of: ofertas });
  }

  centros.sort(
    (a, b) =>
      (a.c === b.c ? 0 : a.c.localeCompare(b.c)) ||
      a.n.localeCompare(b.n, "es") ||
      a.id.localeCompare(b.id),
  );
  sinUbicacion.sort((a, b) => a.c.localeCompare(b.c) || a.n.localeCompare(b.n, "es"));

  return {
    v: 1,
    generado,
    comunidades,
    centros,
    sinUbicacion,
    cobertura: {
      centros: centros.length,
      conUbicacion: exactos + municipio + entidad,
      exactos,
      municipio,
      entidad,
      sinUbicacion: sinUbicacion.length,
    },
  };
}

/* ───────────────────────── Consulta ───────────────────────── */

export interface OrigenConsulta {
  id: string | null;
  tipo: "municipio" | "cp" | "entidad" | "geolocalizacion";
  nombre: string;
  provincia: string;
  comunidadId: ComunidadId | null;
  lat: number;
  lon: number;
}

export interface ParametrosConsultaCerca {
  origen: OrigenConsulta;
  radioKm?: RadioKm | number | string | null;
  grado?: Grado | null;
  familia?: FamiliaProfesional | string | null;
  q?: string | null;
  pagina?: number | string | null;
  porPagina?: number;
}

export function normalizarPagina(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

/** Filtra por radio (en línea recta, sin restringir comunidad), aplica filtros y pagina por centros. */
export function consultarCerca(
  indice: IndiceCerca,
  params: ParametrosConsultaCerca,
): RespuestaCerca {
  const radioKm = parseRadioKm(String(params.radioKm ?? RADIO_POR_DEFECTO)) as RadioKm;
  const grado = params.grado ?? null;
  const familia = params.familia ?? null;
  const terminos = normalizarTexto(params.q ?? "").split(" ").filter(Boolean);
  const porPagina = Math.max(1, Math.min(30, params.porPagina ?? 15));
  const paginaSolicitada = normalizarPagina(params.pagina);
  const { origen } = params;

  const candidatos: CentroCerca[] = [];
  for (const centro of indice.centros) {
    if (centro.lat === null || centro.lon === null || centro.pr === null) continue;
    const distancia = distanciaKm(origen.lat, origen.lon, centro.lat, centro.lon);
    if (distancia > radioKm) continue;

    let ofertas = centro.of;
    if (grado) ofertas = ofertas.filter((o) => o.grado === grado);
    if (familia) ofertas = ofertas.filter((o) => o.familiaProfesional === familia);
    if (terminos.length > 0) {
      const nombreComunidad = indice.comunidades[centro.c] ?? centro.c;
      const textoCentro = normalizarTexto(
        [centro.n, centro.l, centro.p, nombreComunidad].join(" "),
      );
      if (!terminos.every((t) => textoCentro.includes(t))) {
        ofertas = ofertas.filter((o) => {
          const textoOferta = normalizarTexto(
            [o.ciclo, o.codigoCiclo, o.familiaProfesional, o.grado, o.curso].join(" "),
          );
          return terminos.every((t) => textoOferta.includes(t));
        });
      }
    }
    if (ofertas.length === 0) continue;

    candidatos.push({
      comunidadId: centro.c,
      comunidadNombre: indice.comunidades[centro.c] ?? centro.c,
      codigoCentro: centro.id,
      nombre: centro.n,
      localidad: centro.l,
      provincia: centro.p,
      lat: centro.lat,
      lon: centro.lon,
      precision: centro.pr,
      distanciaKm: redondearDistancia(distancia),
      ofertas: ofertas.map(
        (o): OfertaCerca => ({
          registroId: o.id,
          ciclo: o.ciclo,
          codigoCiclo: o.codigoCiclo,
          grado: o.grado,
          familiaProfesional: o.familiaProfesional,
          modalidad: o.modalidad,
          turno: o.turno,
          curso: o.curso,
          notaMin: o.notaMin,
          notaMax: o.notaMax,
          escalaMaxima: o.escalaMaxima,
          estado: o.estado,
          vias: o.vias,
        }),
      ),
      ofertasTotal: ofertas.length,
    });
  }

  candidatos.sort(
    (a, b) =>
      a.distanciaKm - b.distanciaKm ||
      a.nombre.localeCompare(b.nombre, "es") ||
      a.localidad.localeCompare(b.localidad, "es"),
  );

  const totalCentros = candidatos.length;
  const paginas = Math.max(1, Math.ceil(totalCentros / porPagina));
  const pagina = Math.min(paginaSolicitada, paginas);
  const inicio = (pagina - 1) * porPagina;
  const mostrados = candidatos.slice(inicio, inicio + porPagina);
  const ofertas = mostrados.reduce((total, c) => total + c.ofertasTotal, 0);

  return {
    origen: {
      id: origen.id,
      tipo: origen.tipo,
      nombre: origen.nombre,
      provincia: origen.provincia,
      comunidadId: origen.comunidadId,
      lat: origen.lat,
      lon: origen.lon,
    },
    radioKm,
    totales: {
      centrosEnRadio: totalCentros,
      centrosMostrados: mostrados.length,
      ofertas,
      pagina,
      paginas,
      hayMas: pagina < paginas,
    },
    cobertura: indice.cobertura,
    comunidades: indice.comunidades,
    centros: mostrados,
    avisos: { sinUbicacionEnCatalogo: indice.cobertura.sinUbicacion },
  };
}

/** Convierte una fila de localidad (posiblemente con tipo string) a `LocalidadCerca` si es válida. */
export function comoLocalidadCerca(valor: unknown): LocalidadCerca | null {
  if (!valor || typeof valor !== "object") return null;
  const v = valor as Record<string, unknown>;
  const tipo = parseTipoLocalidad(typeof v.tipo === "string" ? v.tipo : null);
  if (!tipo || typeof v.id !== "string" || typeof v.nombre !== "string") return null;
  const lat = Number(v.lat);
  const lon = Number(v.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return {
    id: v.id,
    tipo,
    nombre: v.nombre,
    provincia: typeof v.provincia === "string" ? v.provincia : "",
    comunidadId: (typeof v.comunidadId === "string" ? v.comunidadId : null) as ComunidadId | null,
    lat,
    lon,
    ...(typeof v.detalle === "string" ? { detalle: v.detalle } : {}),
  };
}
