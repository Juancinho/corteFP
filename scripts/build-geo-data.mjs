#!/usr/bin/env node
/**
 * Genera las tablas geográficas offline que usa «Centros cerca de mí»:
 *
 *   data/geo/municipios.json  Municipios INE (8.131) con coordenadas y alias.
 *   data/geo/cps.json         Código postal → municipio(s) INE.
 *
 * Fuentes (se cachean en .cache/geo/):
 *  - INE · Relación de municipios y sus códigos (paquete @doncicuto/es-municipalities).
 *  - GeoNames · ES.zip (CC BY 4.0): coordenadas de municipios y nombres alternativos.
 *  - INE · Callejero del Censo Electoral, pares CP↔municipio (dataset derivado
 *    regi-es/ds-codigos-postales-ine-es, actualizado mensualmente).
 *  - Fallback puntual para municipios sin match en GeoNames: geolocalizador del
 *    Sistema Cartográfico Nacional (geolocalizador.idee.es), con caché local.
 *
 *   node scripts/build-geo-data.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, ".cache", "geo");
const OUT_DIR = path.join(ROOT, "data", "geo");
const HOY = new Date().toISOString().slice(0, 10);

const URLS = {
  geonamesZip: "https://download.geonames.org/export/dump/ES.zip",
  cpCsv:
    "https://raw.githubusercontent.com/regi-es/ds-codigos-postales-ine-es/master/data/codigos_postales_municipios.csv",
};

const PROVINCIAS = {
  "01": { nombre: "Álava", ccaa: "pais-vasco" },
  "02": { nombre: "Albacete", ccaa: "castilla-la-mancha" },
  "03": { nombre: "Alicante", ccaa: "comunidad-valenciana" },
  "04": { nombre: "Almería", ccaa: "andalucia" },
  "05": { nombre: "Ávila", ccaa: "castilla-y-leon" },
  "06": { nombre: "Badajoz", ccaa: "extremadura" },
  "07": { nombre: "Baleares", ccaa: "baleares" },
  "08": { nombre: "Barcelona", ccaa: "cataluna" },
  "09": { nombre: "Burgos", ccaa: "castilla-y-leon" },
  "10": { nombre: "Cáceres", ccaa: "extremadura" },
  "11": { nombre: "Cádiz", ccaa: "andalucia" },
  "12": { nombre: "Castellón", ccaa: "comunidad-valenciana" },
  "13": { nombre: "Ciudad Real", ccaa: "castilla-la-mancha" },
  "14": { nombre: "Córdoba", ccaa: "andalucia" },
  "15": { nombre: "A Coruña", ccaa: "galicia" },
  "16": { nombre: "Cuenca", ccaa: "castilla-la-mancha" },
  "17": { nombre: "Girona", ccaa: "cataluna" },
  "18": { nombre: "Granada", ccaa: "andalucia" },
  "19": { nombre: "Guadalajara", ccaa: "castilla-la-mancha" },
  "20": { nombre: "Guipúzcoa", ccaa: "pais-vasco" },
  "21": { nombre: "Huelva", ccaa: "andalucia" },
  "22": { nombre: "Huesca", ccaa: "aragon" },
  "23": { nombre: "Jaén", ccaa: "andalucia" },
  "24": { nombre: "León", ccaa: "castilla-y-leon" },
  "25": { nombre: "Lleida", ccaa: "cataluna" },
  "26": { nombre: "La Rioja", ccaa: "la-rioja" },
  "27": { nombre: "Lugo", ccaa: "galicia" },
  "28": { nombre: "Madrid", ccaa: "madrid" },
  "29": { nombre: "Málaga", ccaa: "andalucia" },
  "30": { nombre: "Murcia", ccaa: "murcia" },
  "31": { nombre: "Navarra", ccaa: "navarra" },
  "32": { nombre: "Ourense", ccaa: "galicia" },
  "33": { nombre: "Asturias", ccaa: "asturias" },
  "34": { nombre: "Palencia", ccaa: "castilla-y-leon" },
  "35": { nombre: "Las Palmas", ccaa: "canarias" },
  "36": { nombre: "Pontevedra", ccaa: "galicia" },
  "37": { nombre: "Salamanca", ccaa: "castilla-y-leon" },
  "38": { nombre: "Santa Cruz de Tenerife", ccaa: "canarias" },
  "39": { nombre: "Cantabria", ccaa: "cantabria" },
  "40": { nombre: "Segovia", ccaa: "castilla-y-leon" },
  "41": { nombre: "Sevilla", ccaa: "andalucia" },
  "42": { nombre: "Soria", ccaa: "castilla-y-leon" },
  "43": { nombre: "Tarragona", ccaa: "cataluna" },
  "44": { nombre: "Teruel", ccaa: "aragon" },
  "45": { nombre: "Toledo", ccaa: "castilla-la-mancha" },
  "46": { nombre: "Valencia", ccaa: "comunidad-valenciana" },
  "47": { nombre: "Valladolid", ccaa: "castilla-y-leon" },
  "48": { nombre: "Vizcaya", ccaa: "pais-vasco" },
  "49": { nombre: "Zamora", ccaa: "castilla-y-leon" },
  "50": { nombre: "Zaragoza", ccaa: "aragon" },
  "51": { nombre: "Ceuta", ccaa: "ceuta" },
  "52": { nombre: "Melilla", ccaa: "melilla" },
};

/** Códigos de provincia de GeoNames (admin2) → código INE de 2 dígitos. */
const GEONAMES_PROV = {
  A: "03", AB: "02", AL: "04", AV: "05", B: "08", BA: "06", BI: "48", BU: "09",
  C: "15", CA: "11", CC: "10", CO: "14", CR: "13", CS: "12", CU: "16", GC: "35",
  GI: "17", GR: "18", GU: "19", H: "21", HU: "22", J: "23", L: "25", LE: "24",
  LO: "26", LU: "27", M: "28", MA: "29", MU: "30", NA: "31", O: "33", OR: "32",
  P: "34", PM: "07", PO: "36", S: "39", SA: "37", SE: "41", SG: "40", SO: "42",
  SS: "20", T: "43", TE: "44", TF: "38", TO: "45", V: "46", VA: "47", VI: "01",
  Z: "50", ZA: "49", CE: "51", ML: "52",
};

function norm(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function descargar(url, destino) {
  if (fs.existsSync(destino) && fs.statSync(destino).size > 1000) return;
  console.log(`[geo] Descargando ${url}`);
  const res = await fetch(url, { headers: { "user-agent": "CorteFP-dataset/1.0 (proyecto educativo)" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} al descargar ${url}`);
  fs.writeFileSync(destino, Buffer.from(await res.arrayBuffer()));
}

function descomprimir(zip, destino) {
  fs.mkdirSync(destino, { recursive: true });
  if (fs.existsSync(path.join(destino, "ES.txt"))) return;
  if (process.platform === "win32") {
    // Windows 10+ incluye bsdtar, que descomprime ZIP sin depender de PowerShell.
    execFileSync("tar", ["-xf", zip, "-C", destino]);
  } else {
    execFileSync("unzip", ["-o", zip, "-d", destino]);
  }
}

function variantesNombre(nombre) {
  const set = new Set();
  const añadir = (v) => {
    const n = norm(v);
    if (n) set.add(n);
  };
  añadir(nombre);
  if (nombre.includes("/")) {
    for (const parte of nombre.split("/")) añadir(parte);
  }
  if (nombre.includes("-")) {
    for (const parte of nombre.split("-")) if (parte.trim().length >= 4) añadir(parte);
  }
  const coma = nombre.match(/^(.+?),\s*(.+)$/);
  if (coma) añadir(`${coma[2]} ${coma[1]}`);
  for (const base of [...set]) {
    set.add(base.replace(/^(l |o |a |es |sa |el |la |los |las |les |els )/, "").trim());
  }
  return [...set].filter(Boolean);
}

async function main() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const zipPath = path.join(CACHE_DIR, "ES.zip");
  const cpPath = path.join(CACHE_DIR, "codigos_postales_municipios.csv");
  await descargar(URLS.geonamesZip, zipPath);
  await descargar(URLS.cpCsv, cpPath);
  const geonamesDir = path.join(CACHE_DIR, "geonames");
  descomprimir(zipPath, geonamesDir);

  const municipiosIne = require("@doncicuto/es-municipalities/lib/municipalitiesWithProvinces.json");

  // ── GeoNames: lugares habitados (clase P) de España ──
  const lugares = [];
  const lineas = fs.readFileSync(path.join(geonamesDir, "ES.txt"), "utf8").split(/\r?\n/);
  const rango = { ADM3: 5, PPLA3: 4, PPLA2: 3, PPLA: 2, PPL: 1, PPLX: 0 };
  for (const linea of lineas) {
    const p = linea.split("\t");
    if (p.length < 19 || p[6] !== "P") continue;
    const prov = GEONAMES_PROV[p[11]];
    if (!prov) continue;
    lugares.push({
      name: p[1],
      alt: p[3] ? p[3].split(",").map((s) => s.trim()).filter(Boolean) : [],
      lat: Number(p[4]),
      lon: Number(p[5]),
      fcode: p[7],
      prov,
      pop: Number(p[14] || 0),
      rango: rango[p[7]] ?? 0,
    });
  }
  console.log(`[geo] GeoNames: ${lugares.length} lugares en España`);

  const indiceProv = new Map();
  const indiceAny = new Map();
  const indexar = (mapa, clave, lugar, primario) => {
    let arr = mapa.get(clave);
    if (!arr) {
      arr = [];
      mapa.set(clave, arr);
    }
    if (!arr.some((x) => x.lugar === lugar)) arr.push({ lugar, primario });
  };
  for (const lugar of lugares) {
    const nombresAlt = new Set([lugar.name, ...lugar.alt.map((a) => a.trim())].map(norm).filter(Boolean));
    for (const n of nombresAlt) {
      // Solo nombres razonables para búsqueda (sin códigos ni cadenas raras).
      if (n.length < 2 || n.length > 48) continue;
      indexar(indiceProv, `${lugar.prov}|${n}`, lugar, n === norm(lugar.name));
      indexar(indiceAny, n, lugar, n === norm(lugar.name));
    }
  }

  // ── Municipios INE con coordenadas ──
  const resultado = [];
  const sinCoord = [];
  for (const m of municipiosIne) {
    const codigoIne = `${m.provCode}${m.code}`;
    const prov = PROVINCIAS[m.provCode];
    const variantes = variantesNombre(m.name);
    let elegido = null;

    const candidatos = [];
    for (const v of variantes) {
      for (const c of indiceProv.get(`${m.provCode}|${v}`) ?? []) candidatos.push(c);
    }
    // Si el nombre oficial no aparece, probar el índice nacional solo con variantes exactas.
    if (candidatos.length === 0) {
      for (const v of variantes) {
        for (const c of indiceAny.get(v) ?? []) candidatos.push(c);
      }
    }
    if (candidatos.length > 0) {
      candidatos.sort(
        (a, b) =>
          Number(b.primario) - Number(a.primario) ||
          b.lugar.rango - a.lugar.rango ||
          b.lugar.pop - a.lugar.pop,
      );
      elegido = candidatos[0].lugar;
      // Si viene del índice nacional y hay varios lugares de provincias distintas sin primario, mejor no arriesgar.
      const mismoNombre = candidatos.filter((c) => c.primario && c.lugar.rango >= 3);
      if (mismoNombre.length > 0) elegido = mismoNombre[0].lugar;
    }

    resultado.push({
      codigoIne,
      nombre: m.name,
      provincia: prov.nombre,
      ccaa: prov.ccaa,
      lat: elegido ? Math.round(elegido.lat * 1e5) / 1e5 : null,
      lon: elegido ? Math.round(elegido.lon * 1e5) / 1e5 : null,
      alias: [],
      fuente: elegido ? "geonames" : null,
      _alt: elegido?.alt ?? [],
    });
    if (!elegido) sinCoord.push(resultado[resultado.length - 1]);
  }
  console.log(
    `[geo] Municipios con coordenadas (GeoNames): ${resultado.length - sinCoord.length}/${resultado.length}`,
  );
  if (sinCoord.length > 0) {
    console.log(`[geo] Sin coordenada (${sinCoord.length}), ejemplos: ${sinCoord.slice(0, 12).map((m) => m.nombre).join(", ")}`);
  }

  // ── Fallback SCNE para los municipios sin match (con caché y pausa) ──
  const scneCachePath = path.join(CACHE_DIR, "scne-cache.json");
  const scneCache = fs.existsSync(scneCachePath) ? JSON.parse(fs.readFileSync(scneCachePath, "utf8")) : {};
  let consultasScne = 0;
  let fallosScne = 0;
  const limiteConsultas = Number(process.env.MAX_SCNE ?? 1500);
  const regionCompatible = (region, provincia) => {
    const r = norm(region);
    const p = norm(provincia);
    if (!r) return false;
    const palabras = p.split(" ").filter((w) => w.length >= 5 && !["santa", "tenerife", "palmas", "coruna"].includes(w));
    return palabras.some((w) => r.includes(w)) || r === p;
  };
  for (const m of sinCoord) {
    const clave = `${m.codigoIne}`;
    const previo = scneCache[clave];
    if (previo && (previo.v === 2 || previo.v === undefined)) {
      m.lat = previo.lat;
      m.lon = previo.lon;
      m.fuente = "scne";
      continue;
    }
    if (consultasScne >= limiteConsultas) break;
    consultasScne += 1;
    try {
      const q = encodeURIComponent(m.nombre);
      const res = await fetch(`https://geolocalizador.idee.es/v1/search?text=${q}&size=6`, {
        headers: { "user-agent": "CorteFP-dataset/1.0 (proyecto educativo)" },
        signal: AbortSignal.timeout(8000),
      });
      let coord = null;
      if (res.ok) {
        const json = await res.json();
        const features = (json.features ?? []).filter(
          (x) => x.properties?.country_code === "ES" && ["localadmin", "locality"].includes(x.properties?.layer),
        );
        const nombreN = norm(m.nombre);
        const f =
          features.find(
            (x) => x.properties.layer === "localadmin" && String(x.properties.id) === m.codigoIne,
          ) ??
          features.find((x) => {
            const la = norm(x.properties.localadmin ?? "");
            return la && (la === nombreN || la.includes(nombreN) || nombreN.includes(la));
          }) ??
          features.find(
            (x) =>
              regionCompatible(x.properties.region, m.provincia) &&
              (norm(x.properties.name) === nombreN ||
                norm(x.properties.name).startsWith(nombreN.split(" ")[0] ?? "")),
          );
        if (f?.geometry?.coordinates) {
          // El geolocalizador del SCNE devuelve [lat, lon] en sus Features (verificado 15/12/2026).
          const [lat, lon] = f.geometry.coordinates;
          if (lat >= 27 && lat <= 45 && lon >= -20 && lon <= 6) {
            coord = { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5, v: 2 };
          }
        }
      }
      scneCache[clave] = coord;
      if (coord) {
        m.lat = coord.lat;
        m.lon = coord.lon;
        m.fuente = "scne";
      } else {
        fallosScne += 1;
      }
    } catch {
      fallosScne += 1;
      scneCache[clave] = null;
    }
    await new Promise((r) => setTimeout(r, 110));
  }
  if (consultasScne > 0) fs.writeFileSync(scneCachePath, JSON.stringify(scneCache));
  const conCoordFinal = resultado.filter((m) => m.lat !== null).length;
  console.log(
    `[geo] Tras SCNE (${consultasScne} consultas, ${fallosScne} fallos): ${conCoordFinal}/${resultado.length} municipios con coordenadas`,
  );

  // Alias de búsqueda: nombres alternativos de GeoNames (máx. 3, sin duplicar el nombre oficial).
  const porCodigo = new Map(resultado.map((m) => [m.codigoIne, m]));
  for (const m of resultado) {
    const baseNorm = new Set(variantesNombre(m.nombre));
    const alias = [];
    for (const alt of m._alt) {
      const n = norm(alt);
      if (!n || n.length < 4 || n.length > 40) continue;
      // Descarta códigos IATA y siglas en mayúsculas (VIT, BIO, IBZ…).
      if (alt === alt.toUpperCase() && alt.length <= 4) continue;
      if (baseNorm.has(n) || alias.some((a) => norm(a) === n)) continue;
      if (!/^[a-z0-9 .'\-]+$/.test(n)) continue;
      alias.push(alt);
      if (alias.length >= 3) break;
    }
    m.alias = alias;
    delete m._alt;
  }

  fs.writeFileSync(
    path.join(OUT_DIR, "municipios.json"),
    JSON.stringify({
      v: 1,
      fuente:
        "INE · Relación de municipios y sus códigos; GeoNames (CC BY 4.0); SCNE para municipios sin match",
      fechaConsulta: HOY,
      municipios: resultado.map((m) => [
        m.codigoIne,
        m.nombre,
        m.provincia,
        m.ccaa,
        m.lat,
        m.lon,
        m.fuente,
        m.alias,
      ]),
    }),
  );

  // ── Códigos postales → municipios INE ──
  const cps = {};
  let filasCp = 0;
  let cpDesconocidos = 0;
  const lineasCp = fs.readFileSync(cpPath, "utf8").split(/\r?\n/);
  for (let i = 1; i < lineasCp.length; i += 1) {
    const linea = lineasCp[i]?.trim();
    if (!linea) continue;
    const [cpRaw, munRaw] = linea.split(",");
    const cp = String(cpRaw ?? "").trim();
    const mun = String(munRaw ?? "").trim();
    if (!/^\d{5}$/.test(cp) || !/^\d{5}$/.test(mun)) continue;
    if (!porCodigo.has(mun)) {
      cpDesconocidos += 1;
      continue;
    }
    filasCp += 1;
    const lista = cps[cp] ?? (cps[cp] = []);
    if (!lista.includes(mun)) lista.push(mun);
  }
  for (const lista of Object.values(cps)) lista.sort();
  fs.writeFileSync(
    path.join(OUT_DIR, "cps.json"),
    JSON.stringify({
      v: 1,
      fuente:
        "INE · Callejero del Censo Electoral (pares CP↔municipio vía regi-es/ds-codigos-postales-ine-es)",
      fechaConsulta: HOY,
      cps,
    }),
  );
  console.log(
    `[geo] CP: ${Object.keys(cps).length} códigos postales, ${filasCp} pares, ${cpDesconocidos} filas con municipio desconocido`,
  );
  console.log(
    `[geo] Escrito data/geo/municipios.json (${fs.statSync(path.join(OUT_DIR, "municipios.json")).size} B) y data/geo/cps.json (${fs.statSync(path.join(OUT_DIR, "cps.json")).size} B)`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
