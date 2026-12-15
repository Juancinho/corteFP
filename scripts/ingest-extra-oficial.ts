#!/usr/bin/env tsx
/**
 * Incorpora notas de corte oficiales que no publica Educaweb:
 *  - Grado Básico de Aragón (curso 2025-2026, Excel oficial de notas de corte).
 *  - Grado Básico de Madrid (curso 2025-2026, PDF oficial de baremo de corte).
 *  - Cursos de Especialización de Castilla-La Mancha (curso 2026-2027,
 *    adjudicación definitiva; la nota es el menor Total admitido por centro y
 *    curso, calculado a partir del listado oficial y sin conservar datos
 *    personales).
 *
 * Requiere `pdftotext` (Poppler) para leer los PDF oficiales. Los archivos
 * descargados se guardan en `.cache/oficial/` (ignorado por git). El script es
 * idempotente: valida cada registro con Zod y no duplica claves ya existentes.
 *
 *   npx tsx scripts/ingest-extra-oficial.ts
 */
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";

import {
  claveCicloComparacion,
  nombreCortoOficial,
} from "../src/lib/catalogo";
import {
  getClaveUnicaRegistro,
  normalizarTexto,
} from "../src/lib/fp-utils";
import {
  DatasetComunidadSchema,
  RegistroAdmisionSchema,
  type CicloOficial,
  type ComunidadId,
  type DatasetComunidad,
  type Grado,
  type RegistroAdmision,
} from "../src/types/fp";

const ROOT = path.resolve(import.meta.dirname, "..");
const CACHE_DIR = path.join(ROOT, ".cache", "oficial");
const DATA_DIR = path.join(ROOT, "data", "ccaa");
const UA = "Mozilla/5.0 (compatible; CorteFP-dataset/1.0; proyecto educativo)";

const catalogo = JSON.parse(
  fs.readFileSync(path.join(ROOT, "data", "catalogo-ciclos.json"), "utf8"),
) as { ciclos: CicloOficial[] };

const porGrado = new Map<Grado, CicloOficial[]>();
for (const ciclo of catalogo.ciclos) {
  const lista = porGrado.get(ciclo.grado) ?? [];
  lista.push(ciclo);
  porGrado.set(ciclo.grado, lista);
}

/* ─────────────────────────── utilidades generales ─────────────────────────── */

function hashCorto(texto: string): string {
  return crypto.createHash("sha1").update(texto).digest("hex").slice(0, 7).toUpperCase();
}

function codigoCicloOficial(ciclo: CicloOficial): string {
  return `EDU-${hashCorto(`ciclo|${normalizarTexto(nombreCortoOficial(ciclo.nombre))}`)}`;
}

function codigoCentroInterno(nombre: string, localidad: string): string {
  return `EDU-${hashCorto(`${normalizarTexto(nombre)}|${normalizarTexto(localidad)}`)}`;
}

/** Resuelve un nombre publicado por la administración contra el catálogo oficial. */
function resolverCiclo(
  grado: Grado,
  nombreFuente: string,
  alias: Record<string, string> = {},
): CicloOficial {
  const nombre = alias[normalizarTexto(nombreFuente)] ?? nombreFuente;
  const variantes = [
    nombre,
    nombre.replace(/\(LOFP\)/gi, ""),
    nombre.replace(/^Curso\s+(?:de\s+)?Esp(?:ecializaci[oó]n)?\.?\s*(?:en\s+|de\s+)?/i, ""),
  ].map((v) => claveCicloComparacion(v));

  const oficiales = porGrado.get(grado) ?? [];
  for (const ciclo of oficiales) {
    const clave = claveCicloComparacion(nombreCortoOficial(ciclo.nombre));
    if (variantes.includes(clave)) return ciclo;
  }
  // Variantes sin espacios ("Agrojardineria" ≈ "Agro-jardinería").
  const compactas = variantes.map((v) => v.replace(/\s+/g, ""));
  for (const ciclo of oficiales) {
    const clave = claveCicloComparacion(nombreCortoOficial(ciclo.nombre));
    if (compactas.includes(clave.replace(/\s+/g, ""))) return ciclo;
  }
  // Último recurso: coincidencia contenida (si ambos lados tienen al menos 8 caracteres).
  for (const ciclo of oficiales) {
    const clave = claveCicloComparacion(nombreCortoOficial(ciclo.nombre));
    for (const variante of variantes) {
      if (
        variante.length >= 8 &&
        clave.length >= 8 &&
        (clave.includes(variante) || variante.includes(clave))
      ) {
        return ciclo;
      }
    }
  }
  throw new Error(`No se pudo emparejar «${nombreFuente}» (${grado}) con el catálogo oficial`);
}

async function descargar(url: string, nombreArchivo: string): Promise<string> {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const destino = path.join(CACHE_DIR, nombreArchivo);
  if (fs.existsSync(destino) && fs.statSync(destino).size > 0) return destino;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "user-agent": UA, "accept-language": "es-ES,es;q=0.9" },
      signal: AbortSignal.timeout(60000),
    });
  } catch (error) {
    // Algunos portales autonómicos rechazan la conexión TLS de fetch; curl suele funcionar.
    try {
      execFileSync("curl", ["-fsSL", "--max-time", "60", "-A", UA, "-o", destino, url], {
        stdio: "pipe",
      });
      if (fs.existsSync(destino) && fs.statSync(destino).size > 0) return destino;
    } catch {
      /* se informa del error original */
    }
    throw new Error(`No se pudo descargar ${url}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} al descargar ${url}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destino, buffer);
  return destino;
}

function textoDesdePdf(pdfPath: string): string {
  const txtPath = pdfPath.replace(/\.pdf$/i, ".txt");
  if (!fs.existsSync(txtPath) || fs.statSync(txtPath).mtimeMs < fs.statSync(pdfPath).mtimeMs) {
    try {
      execFileSync("pdftotext", ["-layout", pdfPath, txtPath], { stdio: "pipe" });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`pdftotext no está disponible o falló con ${path.basename(pdfPath)}: ${message}`);
    }
  }
  return fs.readFileSync(txtPath, "utf8");
}

/* ─────────────────────────── lector mínimo de XLSX ─────────────────────────── */

function entradasXlsx(buffer: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("XLSX inválido: no se encontró el directorio central ZIP");
  const total = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const salida = new Map<string, Buffer>();
  for (let n = 0; n < total; n += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error("XLSX inválido: cabecera central");
    const metodo = buffer.readUInt16LE(offset + 10);
    const comprimido = buffer.readUInt32LE(offset + 20);
    const nombreLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const comentarioLen = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const nombre = buffer.subarray(offset + 46, offset + 46 + nombreLen).toString("utf8");
    offset += 46 + nombreLen + extraLen + comentarioLen;
    if (nombre !== "xl/sharedStrings.xml" && nombre !== "xl/worksheets/sheet1.xml") continue;
    if (buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("XLSX inválido: cabecera local");
    const lhNombreLen = buffer.readUInt16LE(localOffset + 26);
    const lhExtraLen = buffer.readUInt16LE(localOffset + 28);
    const inicio = localOffset + 30 + lhNombreLen + lhExtraLen;
    const datos = buffer.subarray(inicio, inicio + comprimido);
    salida.set(
      nombre,
      metodo === 0 ? Buffer.from(datos) : inflateRawSync(datos),
    );
  }
  return salida;
}

function decodificarXml(texto: string): string {
  return texto.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (_, entidad: string) => {
    const minuscula = entidad.toLowerCase();
    if (minuscula === "amp") return "&";
    if (minuscula === "lt") return "<";
    if (minuscula === "gt") return ">";
    if (minuscula === "quot") return '"';
    if (minuscula === "apos") return "'";
    if (minuscula.startsWith("#x")) return String.fromCodePoint(parseInt(minuscula.slice(2), 16));
    if (minuscula.startsWith("#")) return String.fromCodePoint(parseInt(minuscula.slice(1), 10));
    return entidad;
  });
}

function leerPrimeraHojaXlsx(ruta: string): string[][] {
  const zip = entradasXlsx(fs.readFileSync(ruta));
  const sharedXml = zip.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  const sharedStrings = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decodificarXml(
      [...m[1]!.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1] ?? "").join(""),
    ),
  );
  const sheetXml = zip.get("xl/worksheets/sheet1.xml")?.toString("utf8");
  if (!sheetXml) throw new Error("XLSX sin hoja 1");
  const filas: string[][] = [];
  for (const rm of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const fila: string[] = [];
    for (const cm of (rm[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1] ?? "";
      const interior = cm[2] ?? "";
      const colRef = /r="([A-Z]+)\d+"/.exec(attrs)?.[1];
      if (!colRef) continue;
      let col = 0;
      for (const ch of colRef) col = col * 26 + (ch.charCodeAt(0) - 64);
      const tipo = /t="([^"]+)"/.exec(attrs)?.[1];
      const valor = /<v>([\s\S]*?)<\/v>/.exec(interior)?.[1];
      let contenido = "";
      if (tipo === "s") contenido = sharedStrings[Number(valor)] ?? "";
      else if (tipo === "inlineStr") {
        contenido = decodificarXml(
          [...interior.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1] ?? "").join(""),
        );
      } else contenido = decodificarXml(valor ?? "");
      fila[col - 1] = contenido.trim();
    }
    if (fila.some((v) => v)) filas.push(fila);
  }
  return filas;
}

/* ─────────────────────────── constructores de registros ─────────────────────────── */

interface EntradaExtra {
  provincia: string;
  localidad: string;
  centro: { nombre: string; codigoCentro: string; titularidad: "publico" | "concertado" };
  ciclo: { nombre: string; codigoCiclo: string; grado: Grado; familiaProfesional: CicloOficial["familiaProfesional"]; modalidad: "presencial"; turno: "manana" | "tarde" | "nocturno" };
  curso: string;
  adjudicacion: string;
  viaAcceso: string;
  notaCorte: number;
  escalaMaxima: number;
  fuente: { nombre: string; url: string; fechaActualizacion: string };
}

function crearRegistro(comunidadId: ComunidadId, entrada: EntradaExtra): RegistroAdmision {
  return RegistroAdmisionSchema.parse({
    comunidadId,
    provincia: entrada.provincia,
    localidad: entrada.localidad,
    centro: entrada.centro,
    ciclo: entrada.ciclo,
    admision: {
      curso: entrada.curso,
      adjudicacion: entrada.adjudicacion,
      viaAcceso: entrada.viaAcceso,
      notaCorte: entrada.notaCorte,
      escalaMaxima: entrada.escalaMaxima,
      estado: "con_corte",
      fuente: entrada.fuente,
    },
  });
}

function datosCiclo(ciclo: CicloOficial) {
  return {
    nombre: nombreCortoOficial(ciclo.nombre),
    codigoCiclo: codigoCicloOficial(ciclo),
    grado: ciclo.grado,
    familiaProfesional: ciclo.familiaProfesional,
    modalidad: "presencial" as const,
  };
}

/* ─────────────────────────── Aragón · Grado Básico 2025-2026 ─────────────────────────── */

const ARAGON_GB_URL =
  "https://educa.aragon.es/documents/20126/6330480/2026-05-19+Notas+de+corte+FPB+2025-2026.xlsx/219fd402-a802-87aa-6b57-6f1aa5c62a60?t=1779194078978";
const ARAGON_GB_FUENTE = {
  nombre: "Gobierno de Aragón · Notas de corte de Grado Básico 2025-2026",
  url: ARAGON_GB_URL,
  fechaActualizacion: "2026-05-19",
};

const ALIAS_ARAGON_GB: Record<string, string> = {
  [normalizarTexto("Actividades Domésticas y Limpiezas de Edificios")]:
    "Actividades Domésticas y Limpieza de Edificios",
};

function parsearCentroAragon(rawCentro: string, localidad: string) {
  const match = /^(.+?)\s*\((.+)\)\s*$/.exec(rawCentro.trim());
  if (!match) {
    return { nombre: rawCentro.trim(), titularidad: "publico" as const };
  }
  const nombreCorto = match[1]!.trim();
  const dentro = match[2]!.trim();
  const locNorm = normalizarTexto(localidad);
  let tipo = dentro;
  if (locNorm && normalizarTexto(dentro).endsWith(locNorm)) {
    tipo = dentro.slice(0, dentro.length - localidad.length).trim();
  }
  if (!tipo) {
    const primerToken = dentro.split(/\s+/)[0] ?? "";
    tipo = /^(I\.E\.S\.|C\.P\.I\.F\.P\.|C\.P\.F\.P\.E\.|C\.P\.E\.I\.P\.S\.|C\.P\.E\.S\.|E\.F\.A\.|C\.)$/i.test(
      primerToken,
    )
      ? primerToken
      : "";
  }
  const nombre = tipo ? `${tipo} ${nombreCorto}` : nombreCorto;
  const titularidad = /^(I\.E\.S\.|C\.P\.I\.F\.P\.|C\.P\.F\.P\.E\.|C\.I\.F\.P\.)/i.test(tipo)
    ? ("publico" as const)
    : ("concertado" as const);
  return { nombre, titularidad };
}

async function parsearAragonGb(): Promise<RegistroAdmision[]> {
  const xlsxPath = path.join(CACHE_DIR, "aragon-gb-2025-2026.xlsx");
  const filas = leerPrimeraHojaXlsx(await descargarConCache(ARAGON_GB_URL, xlsxPath));
  const cabecera = filas[0] ?? [];
  const col = (nombre: string) => cabecera.indexOf(nombre);
  const cProvincia = col("Provincia");
  const cLocalidad = col("Localidad");
  const cCentro = col("Centro");
  const cModalidad = col("Modalidad");
  const cNota = col("Nota de Corte");
  if ([cProvincia, cLocalidad, cCentro, cModalidad, cNota].some((i) => i < 0)) {
    throw new Error(`Aragón GB: cabeceras inesperadas (${cabecera.join(", ")})`);
  }

  const registros: RegistroAdmision[] = [];
  const vistos = new Set<string>();
  const avisos: string[] = [];
  for (const fila of filas.slice(1)) {
    const provincia = (fila[cProvincia!] ?? "").trim();
    const localidad = (fila[cLocalidad!] ?? "").trim();
    const centroRaw = (fila[cCentro!] ?? "").trim();
    const modalidadRaw = (fila[cModalidad!] ?? "").trim();
    const notaRaw = (fila[cNota!] ?? "").trim().replace(",", ".");
    if (!provincia || !localidad || !centroRaw || !modalidadRaw) continue;
    // Solo la oferta de 1º curso: es la que representa el acceso al ciclo.
    if (!/\b1\s*[ºªo]?\s+(Diurno|Vespertino|Nocturno)/i.test(modalidadRaw)) continue;
    if (!/^\d+(?:\.\d+)?$/.test(notaRaw)) continue; // NV = todas las solicitudes admitidas, sin nota numérica
    const nota = Number(notaRaw);
    if (!Number.isFinite(nota) || nota < 0 || nota > 10) {
      avisos.push(`Nota fuera de escala: ${notaRaw} en ${centroRaw}`);
      continue;
    }
    const dm = /^([A-Z0-9]+)\s*-\s*(.+?)\s+1\s*[ºªo]?\s+(Diurno|Vespertino|Nocturno)\s*$/i.exec(
      modalidadRaw,
    );
    if (!dm) {
      avisos.push(`Modalidad no reconocida: ${modalidadRaw}`);
      continue;
    }
    const nombreCiclo = dm[2]!.trim();
    const turnoRaw = normalizarTexto(dm[3]!);
    const turno = turnoRaw === "vespertino" ? "tarde" : turnoRaw === "nocturno" ? "nocturno" : "manana";
    const cicloOficial = resolverCiclo("basico", nombreCiclo, ALIAS_ARAGON_GB);
    const centro = parsearCentroAragon(centroRaw, localidad);
    const registro = crearRegistro("aragon", {
      provincia,
      localidad,
      centro: {
        nombre: centro.nombre,
        codigoCentro: codigoCentroInterno(centro.nombre, localidad),
        titularidad: centro.titularidad,
      },
      ciclo: { ...datosCiclo(cicloOficial), turno },
      curso: "2025-2026",
      adjudicacion: "Adjudicación publicada",
      viaAcceso: "Acceso general",
      notaCorte: nota,
      escalaMaxima: 10,
      fuente: ARAGON_GB_FUENTE,
    });
    const clave = getClaveUnicaRegistro(registro);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    registros.push(registro);
  }
  if (avisos.length > 0) console.warn(`  Avisos Aragón GB (${avisos.length}): ${avisos.slice(0, 5).join(" | ")}`);
  return registros;
}

async function descargarConCache(url: string, destino: string): Promise<string> {
  if (fs.existsSync(destino) && fs.statSync(destino).size > 0) return destino;
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const relativa = path.relative(CACHE_DIR, destino);
  return descargar(url, relativa);
}

/* ─────────────────────────── Madrid · Grado Básico 2025-2026 ─────────────────────────── */

const MADRID_GB_URL =
  "https://www.comunidad.madrid/docs/assets/2025/11/14/baremo_25-26_gb.pdf";
const MADRID_GB_FUENTE = {
  nombre: "Comunidad de Madrid · Baremo de corte de Grado Básico 2025-2026",
  url: MADRID_GB_URL,
  fechaActualizacion: "2025-11-14",
};

function corregirMunicipioMadrid(municipio: string): string {
  const conArticulo = /^(.+),\s*(La|El|Las|Los)$/i.exec(municipio.trim());
  if (conArticulo) return `${conArticulo[2]} ${conArticulo[1]}`;
  if (normalizarTexto(municipio) === "san agustin de guadalix") return "San Agustín del Guadalix";
  return municipio.trim();
}

async function parsearMadridGb(): Promise<RegistroAdmision[]> {
  const pdfPath = await descargarConCache(
    MADRID_GB_URL,
    path.join(CACHE_DIR, "madrid-gb-2025-2026.pdf"),
  );
  const texto = textoDesdePdf(pdfPath);
  const lineas = texto.split(/\r?\n/);
  const headerRe = /\(([A-Z]{4,5}\d{2})\)\s*1.\s*de G\.B\.\s*\(([^)]+)\)/;
  const turnoRe = /\(General\)\s+(Diurno|Vespertino|Nocturno)/;
  let codigoCicloActual = "";
  let nombreCicloActual = "";
  let turnoActual = "";
  let municipioActual = "";
  let tipoActual = "";
  let pendienteTotal: number | null = null;
  let turnoPendiente = false;
  const registros: RegistroAdmision[] = [];
  const avisos: string[] = [];
  const vistos = new Set<string>();

  for (const linea of lineas) {
    if (!linea.trim()) continue;
    if (/^\s*\d{1,2}(?:[.,]\d+)?\s*$/.test(linea)) {
      pendienteTotal = Number(linea.trim().replace(",", "."));
      continue;
    }
    const hm = headerRe.exec(linea);
    if (hm) {
      codigoCicloActual = hm[1]!;
      nombreCicloActual = hm[2]!.trim();
    }
    if (/\(General\)\s*$/.test(linea)) turnoPendiente = true;
    const tm = turnoRe.exec(linea);
    if (tm && codigoCicloActual) {
      turnoActual = tm[1]!;
      turnoPendiente = false;
    }

    const cm = /\b(\d{8})\b/.exec(linea);
    if (!cm) continue;
    const codigoCentro = cm[1]!;
    const prefijo = linea.slice(0, cm.index);
    const sufijo = linea.slice(cm.index + 8);
    let pre = prefijo;
    // El PDF a veces parte "(General)" y el turno en dos líneas («(General)» /
    // «Vespertino ... centro»). En ese caso el turno abre la línea de la fila.
    const tmInicio = /^\s*(Diurno|Vespertino|Nocturno)\b/.exec(pre);
    if (tmInicio && turnoPendiente) {
      turnoActual = tmInicio[1]!;
      turnoPendiente = false;
      pre = pre.slice(tmInicio[0].length);
    }
    if (turnoRe.test(pre)) {
      pre = pre.replace(/^.*\(General\)\s+(?:Diurno|Vespertino|Nocturno)/, "");
    } else if (headerRe.test(pre)) {
      pre = pre.replace(/^.*\([^)]*\)\s*1.\s*de G\.B\.\s*\([^)]*\)/, "");
    }
    const tmTipo = /(Público|Concertado)\s*$/.exec(pre);
    let municipio = "";
    let tipo = "";
    if (tmTipo) {
      tipo = tmTipo[1]!;
      municipio = pre.slice(0, tmTipo.index).trim();
    } else if (!pre.trim()) {
      tipo = tipoActual;
      municipio = municipioActual;
    } else {
      avisos.push(`Sin tipo de centro: ${linea.trim().slice(0, 90)}`);
      continue;
    }
    if (municipio) municipioActual = municipio;
    if (tipo) tipoActual = tipo;

    let nombreCentro = sufijo.trim();
    let total: number | null = null;
    const tmTotal = /^(.*?\S)\s+(\d{1,2}(?:[.,]\d+)?)$/.exec(nombreCentro);
    if (tmTotal) {
      nombreCentro = tmTotal[1]!.trim();
      total = Number(tmTotal[2]!.replace(",", "."));
    } else if (pendienteTotal !== null) {
      total = pendienteTotal;
      pendienteTotal = null;
    }
    if (!codigoCicloActual || !nombreCicloActual || !turnoActual || !municipioActual) {
      avisos.push(`Sin contexto de ciclo/turno: ${linea.trim().slice(0, 90)}`);
      continue;
    }
    if (total === null) {
      avisos.push(`Sin total de corte: ${linea.trim().slice(0, 90)}`);
      continue;
    }
    const cicloOficial = resolverCiclo("basico", nombreCicloActual, {
      [normalizarTexto("Mantenimiento de viviendas")]: "Mantenimiento de Viviendas",
    });
    const localidad = corregirMunicipioMadrid(municipioActual);
    const turno =
      normalizarTexto(turnoActual) === "vespertino"
        ? "tarde"
        : normalizarTexto(turnoActual) === "nocturno"
          ? "nocturno"
          : "manana";
    const registro = crearRegistro("madrid", {
      provincia: "Madrid",
      localidad,
      centro: {
        nombre: nombreCentro,
        codigoCentro,
        titularidad: normalizarTexto(tipoActual).includes("concertado") ? "concertado" : "publico",
      },
      ciclo: { ...datosCiclo(cicloOficial), turno },
      curso: "2025-2026",
      adjudicacion: "Adjudicación publicada",
      viaAcceso: "Acceso general",
      notaCorte: total,
      escalaMaxima: 16,
      fuente: MADRID_GB_FUENTE,
    });
    const clave = getClaveUnicaRegistro(registro);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    registros.push(registro);
  }
  if (avisos.length > 0) console.warn(`  Avisos Madrid GB (${avisos.length}): ${avisos.slice(0, 5).join(" | ")}`);
  return registros;
}

/* ─────────────────────────── La Rioja · Grado Básico 2025-2026 ─────────────────────────── */

const RIOJA_GB_URL =
  "https://www.larioja.org/larioja-client/cm/educarioja-fp/images?idMmedia=1692473";
const RIOJA_GB_FUENTE = {
  nombre: "Gobierno de La Rioja · Listado definitivo de alumnado admitido en Grado Básico 2025-2026",
  url: RIOJA_GB_URL,
  fechaActualizacion: "2025-07-28",
};

// Localidades oficiales de los centros que imparten Grado Básico en La Rioja
// (folleto de Grado Básico 2025/2026 y directorio de centros de Educarioja).
const LOCALIDADES_RIOJA_GB: Record<string, string> = {
  "c i p f p camino de santiago": "Santo Domingo de la Calzada",
  "c p e i p s amor misericordioso": "Alfaro",
  "c p e i p s compania de maria la ensenanza": "Logroño",
  "c p e i p s escuelas pias": "Logroño",
  "c p e i p s los boscos": "Logroño",
  "c p e i p s paula montal": "Logroño",
  "c p e i p s purisima concepcion y sta maria micaela": "Logroño",
  "c p e i p s sagrado corazon": "Logroño",
  "c p e i p s santa maria": "Logroño",
  "c p e i p s santa teresa": "Calahorra",
  "c p e s la salle la estrella": "San Asensio",
  "c p f p e escuela familiar agraria la planilla": "Calahorra",
  "i e s batalla de clavijo": "Logroño",
  "i e s celso diaz": "Arnedo",
  "i e s comercio": "Logroño",
  "i e s duques de najera": "Logroño",
  "i e s escultor daniel": "Logroño",
  "i e s francisco tomas y valiente": "Fuenmayor",
  "i e s gonzalo de berceo": "Alfaro",
  "i e s hermanos d elhuyar": "Logroño",
  "i e s inventor cosme garcia": "Logroño",
  "i e s la laboral": "Lardero",
  "i e s manuel bartolome cossio": "Haro",
  "i e s marco fabio quintiliano": "Calahorra",
  "i e s praxedes mateo sagasta": "Logroño",
  "i e s rey don garcia": "Nájera",
  "i e s valle del cidacos": "Calahorra",
  "i e s valle del oja": "Santo Domingo de la Calzada",
  "i e s virgen de vico": "Arnedo",
  "s i e s seccion cervera del rio alhama ies gonzalo de berceo": "Cervera del Río Alhama",
};

async function parsearRiojaGb(): Promise<RegistroAdmision[]> {
  const pdfPath = await descargarConCache(
    RIOJA_GB_URL,
    path.join(CACHE_DIR, "rioja-gb-2025-2026.pdf"),
  );
  const texto = textoDesdePdf(pdfPath);
  const grupos = new Map<
    string,
    { centro: string; ciclo: string; turno: string; cupo: string; minimo: number }
  >();
  let centroActual: { centro: string; nivel: string; ciclo: string; turno: string } | null = null;
  let cupoActual = "";
  for (const linea of texto.split(/\r?\n/)) {
    const cm =
      /Centro:\s*(.+?)\.\s*Curso\s+([12])\S*\s+Grado B\S+sico\s*\(([^)]+)\)\s*\(([^)]+)\)/.exec(
        linea,
      );
    if (cm) {
      centroActual = {
        centro: cm[1]!.trim(),
        nivel: cm[2]!,
        ciclo: cm[3]!.trim(),
        turno: cm[4]!.trim(),
      };
      cupoActual = "";
      continue;
    }
    const km = /Cupo:\s*(.+?)\s*\((\d+)\)\s*$/.exec(linea);
    if (km) {
      cupoActual = km[1]!.trim();
      continue;
    }
    if (!centroActual || centroActual.nivel !== "1" || !cupoActual) continue;
    // Solo se leen DNIs/NIEs para localizar las filas; no se guarda ningún dato personal.
    if (!/\b(?:\d{8}[A-Z]|[XYZ]\d{7}[A-Z])\b/.test(linea)) continue;
    const numeros = [...linea.matchAll(/(?<!\d)(\d{1,2}\.\d{1,2})(?!\d)/g)].map((m) =>
      Number(m[1]),
    );
    if (numeros.length === 0) continue;
    const baremacion = numeros[numeros.length - 1]!;
    if (!Number.isFinite(baremacion) || baremacion < 0 || baremacion > 90) continue;
    const clave = `${centroActual.centro}|${centroActual.ciclo}|${centroActual.turno}|${cupoActual}`;
    const previo = grupos.get(clave);
    if (previo) previo.minimo = Math.min(previo.minimo, baremacion);
    else
      grupos.set(clave, {
        centro: centroActual.centro,
        ciclo: centroActual.ciclo,
        turno: centroActual.turno,
        cupo: cupoActual,
        minimo: baremacion,
      });
  }

  const registros: RegistroAdmision[] = [];
  const avisos: string[] = [];
  for (const grupo of grupos.values()) {
    const localidad = LOCALIDADES_RIOJA_GB[normalizarTexto(grupo.centro)];
    if (!localidad) {
      avisos.push(`Centro sin localidad: ${grupo.centro}`);
      continue;
    }
    const cicloOficial = resolverCiclo("basico", grupo.ciclo);
    const turnoRaw = normalizarTexto(grupo.turno);
    const turno =
      turnoRaw === "vespertino" ? "tarde" : turnoRaw === "nocturno" ? "nocturno" : "manana";
    const viaAcceso = normalizarTexto(grupo.cupo).startsWith("ordinaria")
      ? "Acceso general"
      : grupo.cupo.replace(/\[(\d+)\]/g, "$1").replace(/\s+/g, " ").trim();
    const titularidad = /^(I\.E\.S\.|S\.I\.E\.S\.|C\.I\.P\.F\.P\.)/i.test(grupo.centro)
      ? ("publico" as const)
      : ("concertado" as const);
    const registro = crearRegistro("la-rioja", {
      provincia: "La Rioja",
      localidad,
      centro: {
        nombre: grupo.centro,
        codigoCentro: codigoCentroInterno(grupo.centro, localidad),
        titularidad,
      },
      ciclo: { ...datosCiclo(cicloOficial), turno },
      curso: "2025-2026",
      adjudicacion: "Adjudicación definitiva",
      viaAcceso,
      notaCorte: grupo.minimo,
      escalaMaxima: 90,
      fuente: RIOJA_GB_FUENTE,
    });
    registros.push(registro);
  }
  if (avisos.length > 0)
    console.warn(`  Avisos La Rioja GB (${avisos.length}): ${avisos.slice(0, 5).join(" | ")}`);
  return registros;
}

/* ──────────────── Castilla-La Mancha · Especialización 2026-2027 ──────────────── */

const CLM_CE_BASE = "https://educacion.castillalamancha.es";
const CLM_CE_PAGINA = `${CLM_CE_BASE}/admision-de-alumnado/cursos-especializacion`;
const CLM_CE_DOCS = [
  { provincia: "Albacete", archivo: "ALBACETE adjudicación definitiva Cursos de Especialización 15-09-2026.pdf", nombre: "ALBACETE%20adjudicaci%C3%B3n%20definitiva%20Cursos%20de%20Especializaci%C3%B3n%2015-09-2026.pdf" },
  { provincia: "Ciudad Real", archivo: "CIUDAD REAL adjudicación definitiva Cursos de Especialización 15-09-2026.pdf", nombre: "CIUDAD%20REAL%20adjudicaci%C3%B3n%20definitiva%20Cursos%20de%20Especializaci%C3%B3n%2015-09-2026.pdf" },
  { provincia: "Cuenca", archivo: "CUENCA adjudicación definitiva Cursos de Especialización 15-09-2026.pdf", nombre: "CUENCA%20adjudicaci%C3%B3n%20definitiva%20Cursos%20de%20Especializaci%C3%B3n%2015-09-2026.pdf" },
  { provincia: "Guadalajara", archivo: "GUADALAJARA adjudicación definitiva Cursos de Especialización 15-09-2026.pdf", nombre: "GUADALAJARA%20adjudicaci%C3%B3n%20definitiva%20Cursos%20de%20Especializaci%C3%B3n%2015-09-2026.pdf" },
  { provincia: "Toledo", archivo: "TOLEDO adjudicación definitiva Cursos de Especialización 15-09-2026.pdf", nombre: "TOLEDO%20adjudicaci%C3%B3n%20definitiva%20Cursos%20de%20Especializaci%C3%B3n%2015-09-2026.pdf" },
] as const;

const ALIAS_CLM_CE: Record<string, string> = {
  [normalizarTexto("Curso de Esp.en Panadería y bollería artesanales (LOFP)")]:
    "Curso de Especialización en Panadería y bollería artesanales (Acceso GM)",
  [normalizarTexto("Curso Esp. Mantenimiento de vehículos híbridos y eléctricos (LOFP)")]:
    "Curso de Especialización en Mantenimiento de vehículos híbridos y eléctricos (Acceso GM)",
};

async function parsearClmEspecializacion(): Promise<RegistroAdmision[]> {
  const grupos = new Map<
    string,
    {
      provincia: string;
      municipio: string;
      localidad: string;
      centroCodigo: string;
      centroNombre: string;
      cursoRaw: string;
      totalMinimo: number;
      admitidos: number;
      fuente: { nombre: string; url: string; fechaActualizacion: string };
    }
  >();
  const avisos: string[] = [];

  for (const doc of CLM_CE_DOCS) {
    const url = `${CLM_CE_BASE}/sites/default/files/2026-09/${doc.nombre}`;
    const pdfPath = await descargarConCache(
      url,
      path.join(CACHE_DIR, `clm-ce-${normalizarTexto(doc.provincia).replace(/\s+/g, "-")}.pdf`),
    );
    const texto = textoDesdePdf(pdfPath);
    let ctx: { provincia: string; municipio: string; localidad: string; codigo: string; nombre: string } | null =
      null;
    let cursoRaw = "";
    for (const linea of texto.split(/\r?\n/)) {
      const hm =
        /Provincia:\s*(.+?)\s+-\s+Municipio:\s*(.+?)\s+-\s+Localidad:\s*(.+?)\s+-\s+Centro:\s*(\d+)\s+-\s+(.+?)\s*$/.exec(
          linea,
        );
      if (hm) {
        ctx = {
          provincia: hm[1]!.trim(),
          municipio: hm[2]!.trim(),
          localidad: hm[3]!.trim(),
          codigo: hm[4]!,
          nombre: hm[5]!.trim(),
        };
        continue;
      }
      const km = /^\s*Curso:\s*(.+?)\s*$/.exec(linea);
      if (km && !/Año Acad/i.test(linea)) {
        cursoRaw = km[1]!.trim();
        continue;
      }
      if (!ctx || !cursoRaw) continue;
      if (!/^\s*\d{4,9}\s+/.test(linea)) continue;
      const rm = /^\s*\d{4,9}\s+.*?(\d+,\d+)\s+(\d+)\s+(\d+,\d+)\s+([SN])(?:\s|$)/.exec(linea);
      if (!rm) continue;
      if (rm[4] !== "S") continue;
      const total = Number(rm[3]!.replace(",", "."));
      if (!Number.isFinite(total)) continue;
      const fuente = {
        nombre: `Junta de Comunidades de Castilla-La Mancha · Adjudicación definitiva Cursos de Especialización ${ctx.provincia} 2026-2027`,
        url,
        fechaActualizacion: "2026-09-15",
      };
      const clave = `${ctx.codigo}|${cursoRaw}`;
      const actual = grupos.get(clave);
      if (actual) {
        actual.admitidos += 1;
        actual.totalMinimo = Math.min(actual.totalMinimo, total);
      } else {
        grupos.set(clave, {
          provincia: ctx.provincia,
          municipio: ctx.municipio,
          localidad: ctx.localidad,
          centroCodigo: ctx.codigo,
          centroNombre: ctx.nombre,
          cursoRaw,
          totalMinimo: total,
          admitidos: 1,
          fuente,
        });
      }
    }
  }

  const registros: RegistroAdmision[] = [];
  for (const grupo of grupos.values()) {
    try {
      const cicloOficial = resolverCiclo("especializacion", grupo.cursoRaw, ALIAS_CLM_CE);
      const registro = crearRegistro("castilla-la-mancha", {
        provincia: grupo.provincia,
        localidad: grupo.localidad,
        centro: {
          nombre: grupo.centroNombre,
          codigoCentro: grupo.centroCodigo,
          titularidad: "publico",
        },
        ciclo: { ...datosCiclo(cicloOficial), turno: "manana" },
        curso: "2026-2027",
        adjudicacion: "Adjudicación definitiva",
        viaAcceso: "Titulación de acceso",
        notaCorte: grupo.totalMinimo,
        escalaMaxima: 22,
        fuente: grupo.fuente,
      });
      registros.push(registro);
    } catch (error) {
      avisos.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (avisos.length > 0) console.warn(`  Avisos CLM Especialización (${avisos.length}): ${avisos.slice(0, 5).join(" | ")}`);
  return registros;
}

/* ─────────────────────────── fusión e informe ─────────────────────────── */

const PREFIJO_CENTRO =
  /^(?:c p e i p s|cpeips|c p f p e|cpfpe|c p e s|cpes|c i p f p|cipfp|c p i f p|cpifp|s i e s|sies|i e s o|ie s|i e s|ies|e f a|efa|colegio|escuela familiar agraria|c p|cp)\s+/;

/** Clave para reconocer el mismo centro aunque una fuente abrevie el tipo con puntos. */
function claveCentro(nombre: string): string {
  let normalizado = normalizarTexto(nombre);
  while (PREFIJO_CENTRO.test(normalizado)) {
    normalizado = normalizado.replace(PREFIJO_CENTRO, "");
  }
  return normalizado;
}

function fusionar(
  comunidadId: ComunidadId,
  nuevos: RegistroAdmision[],
): { total: number; anadidos: number; centros: number } {
  const ruta = path.join(DATA_DIR, `${comunidadId}.json`);
  const existente = DatasetComunidadSchema.parse(JSON.parse(fs.readFileSync(ruta, "utf8")));

  // Reutiliza el centro ya existente (mismo nombre canónico y localidad, o
  // nombre canónico único en la comunidad) para no duplicar centros entre
  // niveles ni perder los códigos internos estables de los registros previos.
  const porNombre = new Map<
    string,
    { centros: Map<string, RegistroAdmision["centro"]>; localidades: Set<string> }
  >();
  for (const registro of existente.registros) {
    const clave = claveCentro(registro.centro.nombre);
    const entrada = porNombre.get(clave) ?? { centros: new Map(), localidades: new Set() };
    entrada.centros.set(registro.centro.codigoCentro, registro.centro);
    entrada.localidades.add(normalizarTexto(registro.localidad));
    porNombre.set(clave, entrada);
  }
  const centroCanonico = (centro: RegistroAdmision["centro"], localidad: string) => {
    const entrada = porNombre.get(claveCentro(centro.nombre));
    if (!entrada) return centro;
    if (entrada.localidades.has(normalizarTexto(localidad))) {
      const mismos = [...entrada.centros.values()].filter((c) =>
        existente.registros.some(
          (r) =>
            r.centro.codigoCentro === c.codigoCentro &&
            normalizarTexto(r.localidad) === normalizarTexto(localidad),
        ),
      );
      if (mismos.length === 1) return mismos[0]!;
    }
    // Nombre canónico sin homónimos en la comunidad (p. ej. errata de localidad
    // en la fuente compilada antigua): se reutiliza el único centro existente.
    if (entrada.centros.size === 1) return [...entrada.centros.values()][0]!;
    return centro;
  };

  const claves = new Set(existente.registros.map((r) => getClaveUnicaRegistro(r)));
  const anadidos: RegistroAdmision[] = [];
  for (const registro of nuevos) {
    const centro = centroCanonico(registro.centro, registro.localidad);
    const candidato: RegistroAdmision = centro === registro.centro ? registro : { ...registro, centro };
    const clave = getClaveUnicaRegistro(candidato);
    if (claves.has(clave)) continue;
    claves.add(clave);
    anadidos.push(candidato);
  }
  if (anadidos.length === 0) {
    return {
      total: existente.registros.length,
      anadidos: 0,
      centros: new Set(existente.registros.map((r) => r.centro.codigoCentro)).size,
    };
  }
  const actualizado: DatasetComunidad = {
    ...existente,
    registros: [...existente.registros, ...anadidos],
  };
  const validado = DatasetComunidadSchema.parse(actualizado);
  fs.writeFileSync(ruta, `${JSON.stringify(validado, null, 2)}\n`, "utf8");
  return {
    total: validado.registros.length,
    anadidos: anadidos.length,
    centros: new Set(validado.registros.map((r) => r.centro.codigoCentro)).size,
  };
}

async function main() {
  console.log("· Leyendo fuentes oficiales complementarias…");
  const aragon = await parsearAragonGb();
  const madrid = await parsearMadridGb();
  const rioja = await parsearRiojaGb();
  const clm = await parsearClmEspecializacion();

  for (const [id, registros] of [
    ["aragon", aragon],
    ["madrid", madrid],
    ["la-rioja", rioja],
    ["castilla-la-mancha", clm],
  ] as const) {
    const ciclos = new Set(registros.map((r) => `${r.ciclo.grado}|${r.ciclo.nombre}`));
    const res = fusionar(id, registros);
    console.log(
      `  ${id}: ${registros.length} registros oficiales (${ciclos.size} ciclos) → ${res.anadidos} nuevos; total ${res.total} (${res.centros} centros)`,
    );
  }
  console.log(`· Página CLM de referencia: ${CLM_CE_PAGINA}`);
  for (const r of [...aragon, ...madrid, ...rioja, ...clm].slice(0, 1)) {
    console.log(`  Ejemplo: ${r.ciclo.nombre} · ${r.admision.notaCorte}/${r.admision.escalaMaxima}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
