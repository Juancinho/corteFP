#!/usr/bin/env tsx
/**
 * Enlaza cada centro de Galicia con su web oficial publicada por la Xunta
 * (portal de FP: https://www.edu.xunta.gal/fp/centros) y, cuando existe una
 * página concreta del ciclo verificada, la guarda en `ciclo.webCiclo`.
 *
 * - No inventa URLs: solo escribe webs que aparecen en la ficha oficial del
 *   centro o en el mapa reducido de páginas de ciclo verificadas.
 * - También incorpora las coordenadas oficiales cuando están publicadas.
 * - El script es idempotente y cachea las fichas en `.cache/oficial/`.
 *
 *   npx tsx scripts/enrich-centros-web.ts
 */
import fs from "node:fs";
import path from "node:path";

import * as cheerio from "cheerio";

import { normalizarTexto } from "../src/lib/fp-utils";
import {
  DatasetComunidadSchema,
  type DatasetComunidad,
  type RegistroAdmision,
} from "../src/types/fp";

const ROOT = path.resolve(import.meta.dirname, "..");
const DATA_DIR = path.join(ROOT, "data", "ccaa");
const CACHE_DIR = path.join(ROOT, ".cache", "oficial");
const CACHE_FILE = path.join(CACHE_DIR, "centros-galicia-web.json");
const LISTA_URL = "https://www.edu.xunta.gal/fp/centros";
const UA = "Mozilla/5.0 (compatible; CorteFP-dataset/1.0; proyecto educativo)";

interface CentroOficialGalicia {
  codigo: string;
  nombre: string;
  web: string | null;
  localidad: string | null;
  provincia: string | null;
  coordenadas: [number, number] | null;
}

/**
 * Páginas concretas de ciclo verificadas en la web oficial del centro.
 * Clave: `comunidadId|codigoCentro|codigoCiclo`.
 */
const CICLOS_VERIFICADOS: Record<string, string> = {
  "galicia|EDU-A5EC758|EDU-0E4F0C6":
    "https://www.edu.xunta.gal/centros/ieslamasabade/node/898",
};

function limpiarUrl(valor: string | undefined | null): string | null {
  if (!valor) return null;
  const url = valor.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:") parsed.protocol = "https:";
    // El dominio antiguo de la Xunta redirige a edu.xunta.gal; evitamos el salto.
    if (parsed.hostname === "www.edu.xunta.es" || parsed.hostname === "edu.xunta.es") {
      parsed.hostname = "www.edu.xunta.gal";
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function parsearFicha(html: string, codigo: string): CentroOficialGalicia | null {
  const $ = cheerio.load(html);
  const titulo = $("h2.nomecentro").first().text().replace(/\s+/g, " ").trim();
  if (!titulo) return null;
  const nombre = titulo.replace(/^\d+\s*-\s*/, "").trim();

  let web: string | null = null;
  $("tbody.info-centro a[href]").each((_, enlace) => {
    if (web) return;
    const href = $(enlace).attr("href");
    if (href && /^https?:\/\//i.test(href) && !/^mailto:/i.test(href)) {
      web = limpiarUrl(href);
    }
  });

  const infoTexto = ($("tbody.info-centro").html() ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ");
  const textoPlano = cheerio.load(`<div>${infoTexto}</div>`)("div").text();
  const latMatch = textoPlano.match(/Latitude:\s*(-?\d+(?:[.,]\d+)?)/i);
  const lonMatch = textoPlano.match(/Lonxitude:\s*(-?\d+(?:[.,]\d+)?)/i);
  let coordenadas: [number, number] | null = null;
  if (latMatch && lonMatch) {
    const lat = Number(latMatch[1]!.replace(",", "."));
    const lon = Number(lonMatch[1]!.replace(",", "."));
    if (lon >= -20 && lon <= 6 && lat >= 27 && lat <= 45) {
      coordenadas = [lon, lat];
    }
  }

  const lineas = textoPlano
    .split(/\r?\n/)
    .map((linea) => linea.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  let localidad: string | null = null;
  let provincia: string | null = null;
  for (let i = 0; i < lineas.length; i += 1) {
    const coincidencia = lineas[i]!.match(/^\d{5},\s*(.+)$/);
    if (coincidencia) {
      localidad = coincidencia[1]!.trim();
      const siguiente = lineas[i + 1];
      if (siguiente && !/\d{5}/.test(siguiente)) provincia = siguiente.trim();
      break;
    }
  }

  return { codigo, nombre, web, localidad, provincia, coordenadas };
}

async function fetchTexto(url: string, intentos = 3): Promise<string> {
  let ultimoError: unknown;
  for (let intento = 1; intento <= intentos; intento += 1) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (error) {
      ultimoError = error;
      await new Promise((resolve) => setTimeout(resolve, 350 * intento));
    }
  }
  throw ultimoError;
}

async function cargarOficialesGalicia(): Promise<CentroOficialGalicia[]> {
  if (fs.existsSync(CACHE_FILE)) {
    try {
      const cache = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) as CentroOficialGalicia[];
      if (Array.isArray(cache) && cache.length > 100) return cache;
    } catch {
      // regenerar caché
    }
  }

  console.log("[web] Leyendo listado oficial de centros de FP de Galicia…");
  const listadoHtml = await fetchTexto(LISTA_URL);
  const codigos = Array.from(
    new Set(Array.from(listadoHtml.matchAll(/\/fp\/centro\/(\d{8})/g)).map((m) => m[1]!)),
  );
  console.log(`[web] ${codigos.length} centros en el buscador oficial. Descargando fichas…`);

  const resultados: CentroOficialGalicia[] = [];
  const pendientes = [...codigos];
  const errores: string[] = [];
  const trabajadores = Array.from({ length: 5 }, async () => {
    while (pendientes.length > 0) {
      const codigo = pendientes.shift()!;
      try {
        const html = await fetchTexto(`https://www.edu.xunta.gal/fp/centro/${codigo}`);
        const ficha = parsearFicha(html, codigo);
        if (ficha) resultados.push(ficha);
      } catch (error) {
        errores.push(`${codigo}: ${(error as Error).message}`);
      }
    }
  });
  await Promise.all(trabajadores);
  resultados.sort((a, b) => a.codigo.localeCompare(b.codigo));
  if (errores.length > 0) {
    console.warn(`[web] ${errores.length} fichas fallaron (se reintentará en la próxima ejecución).`);
    if (errores.length > 10) throw new Error(`Demasiados errores: ${errores.slice(0, 5).join("; ")}`);
  }
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(resultados, null, 1));
  return resultados;
}

function tokensNombre(nombre: string): string[] {
  const normalizado = normalizarTexto(nombre)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return normalizado.split(/\s+/).filter(Boolean);
}

const GENERICOS = new Set([
  "ies",
  "cifp",
  "cpifp",
  "cpr",
  "cdp",
  "cc",
  "cee",
  "cpea",
  "cea",
  "ies",
  "de",
  "del",
  "la",
  "el",
  "las",
  "los",
  "y",
  "e",
  "o",
  "a",
  "do",
  "da",
  "dos",
  "das",
  "san",
  "santa",
  "colexio",
  "colegio",
  "instituto",
  "educacion",
  "secundaria",
  "formacion",
  "profesional",
  "centro",
  "integrado",
  "publico",
  "privado",
  "concertado",
  "plurilingue",
  "fp",
  "ies",
]);

function tokensClave(nombre: string): string[] {
  return tokensNombre(nombre).filter((t) => !GENERICOS.has(t) && t.length > 1);
}

function distanciaEdicion(a: string, b: string): number {
  const fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let anterior = fila[0]!;
    fila[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temporal = fila[j]!;
      fila[j] = Math.min(
        fila[j]! + 1,
        fila[j - 1]! + 1,
        anterior + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      anterior = temporal;
    }
  }
  return fila[b.length]!;
}

function similitud(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let interseccion = 0;
  for (const token of setA) if (setB.has(token)) interseccion += 1;
  const union = new Set([...setA, ...setB]).size;
  const jaccard = interseccion / union;
  const contiene = [...setA].every((t) => setB.has(t)) || [...setB].every((t) => setA.has(t));
  const cadenaA = a.join("");
  const cadenaB = b.join("");
  const maximo = Math.max(cadenaA.length, cadenaB.length);
  const ratio = maximo > 0 ? 1 - distanciaEdicion(cadenaA, cadenaB) / maximo : 0;
  return Math.max(jaccard, contiene ? 0.85 : 0, ratio);
}

function emparejarCentro(
  centro: RegistroAdmision["centro"],
  localidad: string,
  oficiales: CentroOficialGalicia[],
): { ficha: CentroOficialGalicia; puntuacion: number } | null {
  const claveNuestra = tokensClave(centro.nombre);
  let mejor: { ficha: CentroOficialGalicia; puntuacion: number } | null = null;
  for (const ficha of oficiales) {
    const claveOficial = tokensClave(ficha.nombre);
    let puntuacion = similitud(claveNuestra, claveOficial);
    if (ficha.localidad && normalizarTexto(ficha.localidad) === normalizarTexto(localidad)) {
      puntuacion += 0.05;
    }
    if (!mejor || puntuacion > mejor.puntuacion) {
      mejor = { ficha, puntuacion };
    }
  }
  return mejor && mejor.puntuacion >= 0.78 ? mejor : null;
}

function main() {
  const galiciaPath = path.join(DATA_DIR, "galicia.json");
  if (!fs.existsSync(galiciaPath)) {
    console.error("[web] No existe data/ccaa/galicia.json");
    process.exit(1);
  }

  void cargarOficialesGalicia()
    .then((oficiales) => {
      const bruto = JSON.parse(fs.readFileSync(galiciaPath, "utf8")) as DatasetComunidad;
      const dataset = DatasetComunidadSchema.parse(bruto);

      const cachePorCentro = new Map<string, CentroOficialGalicia | null>();
      const sinEmparejar = new Set<string>();
      let conWeb = 0;
      let conCoords = 0;
      let conCiclo = 0;

      const registros = dataset.registros.map((registro) => {
        let ficha = cachePorCentro.get(registro.centro.codigoCentro);
        if (ficha === undefined) {
          const match = emparejarCentro(registro.centro, registro.localidad, oficiales);
          ficha = match?.ficha ?? null;
          if (!ficha) sinEmparejar.add(`${registro.centro.nombre} (${registro.localidad})`);
          cachePorCentro.set(registro.centro.codigoCentro, ficha);
        }
        if (!ficha) return registro;

        const nuevoCentro: RegistroAdmision["centro"] = { ...registro.centro };
        const webNormalizada = limpiarUrl(ficha.web);
        if (webNormalizada) {
          nuevoCentro.web = webNormalizada;
          conWeb += 1;
        }
        if (ficha.coordenadas) {
          nuevoCentro.coordenadas = ficha.coordenadas;
          conCoords += 1;
        }
        const claveVerificada = `${dataset.comunidadId}|${registro.centro.codigoCentro}|${registro.ciclo.codigoCiclo}`;
        const webCiclo = CICLOS_VERIFICADOS[claveVerificada];
        let nuevoCiclo = registro.ciclo;
        if (webCiclo) {
          nuevoCiclo = { ...registro.ciclo, webCiclo };
          conCiclo += 1;
        } else if (registro.ciclo.webCiclo) {
          // Conserva enlaces ya verificados de ejecuciones anteriores.
          nuevoCiclo = registro.ciclo;
        }
        return { ...registro, centro: nuevoCentro, ciclo: nuevoCiclo };
      });

      const actualizado: DatasetComunidad = DatasetComunidadSchema.parse({
        ...dataset,
        registros,
      });
      fs.writeFileSync(galiciaPath, `${JSON.stringify(actualizado, null, 2)}\n`, "utf8");
      console.log(
        `[web] Galicia: ${dataset.registros.length} registros; ${conWeb} con web de centro, ${conCoords} con coordenadas, ${conCiclo} con página de ciclo.`,
      );
      if (sinEmparejar.size > 0) {
        console.log(`[web] ${sinEmparejar.size} centros sin emparejar con ficha oficial:`);
        for (const nombre of Array.from(sinEmparejar).sort()) console.log(`  - ${nombre}`);
      }
    })
    .catch((error) => {
      console.error("[web] Error:", error);
      process.exit(1);
    });
}

main();
