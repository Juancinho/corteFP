#!/usr/bin/env node
/**
 * Genera `data/centros-geo.json` (ubicación de cada centro de los datasets) y
 * `data/geo/entidades.json` (entidades de población usadas cuando la localidad
 * del centro no es un municipio INE).
 *
 * Prioridad de coordenadas:
 *  1. `centro.coordenadas` del propio dataset (publicadas por la comunidad):
 *     precisión «centro» (exacta).
 *  2. Centroide del municipio INE resuelto desde la localidad (con alias):
 *     precisión «municipio» (aproximada, centro del municipio).
 *  3. Entidad de población de GeoNames (pedanías, barrios, núcleos):
 *     precisión «entidad» (aproximada, núcleo de población).
 *  4. Sin coordenadas: el centro no entra en «cerca de mí» y se informa.
 *
 * Requiere haber ejecutado antes `node scripts/build-geo-data.mjs`.
 *   node scripts/build-centros-geo.mjs
 */
import fs from "node:fs";
import path from "node:path";

import { ALIAS_LOCALIDADES } from "./lib/alias-localidades.mjs";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data", "ccaa");
const GEO_DIR = path.join(ROOT, "data", "geo");
const GEONAMES_FILE = path.join(ROOT, ".cache", "geo", "geonames", "ES.txt");
const HOY = new Date().toISOString().slice(0, 10);

/**
 * Equivalencias explícitas entre localidades que publica la fuente compilada y
 * el municipio al que pertenecen (pedanías, barrios o erratas evidentes).
 * Solo se usan para dar una ubicación APROXIMADA (centro del municipio).
 */
const CORRECCIONES_LOCALIDAD = {
  "la puebla de vicar": "Vícar",
  "las lagunas de mijas": "Mijas",
  "la barca de la florida": "Jerez de la Frontera",
  movera: "Zaragoza",
  galatzo: "Calvià",
  "sant francesc xavier": "Formentera",
  ciuradella: "Ciutadella de Menorca",
  "las remudas": "Telde",
  "el calero": "Telde",
  banaderos: "Arucas",
  "los corrales de buena": "Corrales de Buelna, Los",
  "revilla de camargo": "Camargo",
  "aguas nuevas": "Albacete",
  armedo: "Arnedo",
  "molina del segura": "Molina de Segura",
  "corella navarra": "Corella",
  mallorca: "Palma",
};

function norm(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function variantes(texto) {
  const set = new Set();
  const add = (v) => {
    const n = norm(v);
    if (n) set.add(n);
  };
  add(texto);
  if (texto.includes("/")) for (const p of texto.split("/")) add(p);
  if (texto.includes("-")) for (const p of texto.split("-")) if (p.trim().length >= 4) add(p);
  const coma = texto.match(/^(.+?),\s*(.+)$/);
  if (coma) add(`${coma[2]} ${coma[1]}`);
  for (const base of [...set]) {
    const sinArt = base.replace(/^(l |o |a |es |sa |el |la |los |las |les |els )/, "").trim();
    if (sinArt) set.add(sinArt);
  }
  return [...set].filter(Boolean);
}

const PROV_TO_CCAA = {
  "Álava": "pais-vasco", "Albacete": "castilla-la-mancha", "Alicante": "comunidad-valenciana",
  "Almería": "andalucia", "Ávila": "castilla-y-leon", "Badajoz": "extremadura", "Baleares": "baleares",
  "Barcelona": "cataluna", "Burgos": "castilla-y-leon", "Cáceres": "extremadura", "Cádiz": "andalucia",
  "Castellón": "comunidad-valenciana", "Ciudad Real": "castilla-la-mancha", "Córdoba": "andalucia",
  "A Coruña": "galicia", "Cuenca": "castilla-la-mancha", "Girona": "cataluna", "Granada": "andalucia",
  "Guadalajara": "castilla-la-mancha", "Guipúzcoa": "pais-vasco", "Huelva": "andalucia",
  "Huesca": "aragon", "Jaén": "andalucia", "León": "castilla-y-leon", "Lleida": "cataluna",
  "La Rioja": "la-rioja", "Lugo": "galicia", "Madrid": "madrid", "Málaga": "andalucia",
  "Murcia": "murcia", "Navarra": "navarra", "Ourense": "galicia", "Asturias": "asturias",
  "Palencia": "castilla-y-leon", "Las Palmas": "canarias", "Pontevedra": "galicia",
  "Salamanca": "castilla-y-leon", "Santa Cruz de Tenerife": "canarias", "Cantabria": "cantabria",
  "Segovia": "castilla-y-leon", "Sevilla": "andalucia", "Soria": "castilla-y-leon",
  "Tarragona": "cataluna", "Teruel": "aragon", "Toledo": "castilla-la-mancha",
  "Valencia": "comunidad-valenciana", "Valladolid": "castilla-y-leon", "Vizcaya": "pais-vasco",
  "Zamora": "castilla-y-leon", "Zaragoza": "aragon", "Ceuta": "ceuta", "Melilla": "melilla",
};

const GEONAMES_PROV = {
  A: "03", AB: "02", AL: "04", AV: "05", B: "08", BA: "06", BI: "48", BU: "09",
  C: "15", CA: "11", CC: "10", CO: "14", CR: "13", CS: "12", CU: "16", GC: "35",
  GI: "17", GR: "18", GU: "19", H: "21", HU: "22", J: "23", L: "25", LE: "24",
  LO: "26", LU: "27", M: "28", MA: "29", MU: "30", NA: "31", O: "33", OR: "32",
  P: "34", PM: "07", PO: "36", S: "39", SA: "37", SE: "41", SG: "40", SO: "42",
  SS: "20", T: "43", TE: "44", TF: "38", TO: "45", V: "46", VA: "47", VI: "01",
  Z: "50", ZA: "49", CE: "51", ML: "52",
};

function main() {
  const municipiosJson = JSON.parse(fs.readFileSync(path.join(GEO_DIR, "municipios.json"), "utf8"));
  // codigoIne -> { nombre, provincia, ccaa, lat, lon }
  const municipios = new Map();
  const municipiosPorProvincia = new Map(); // `${provNorm}|${nombreNorm}` -> [municipio]
  for (const [codigoIne, nombre, provincia, ccaa, lat, lon] of municipiosJson.municipios) {
    const m = { codigoIne, nombre, provincia, ccaa, lat, lon };
    municipios.set(codigoIne, m);
    if (lat === null) continue;
    const provN = norm(provincia);
    for (const v of variantes(nombre)) {
      const k = `${provN}|${v}`;
      let arr = municipiosPorProvincia.get(k);
      if (!arr) municipiosPorProvincia.set(k, (arr = []));
      arr.push(m);
    }
  }

  // Entidades de población de GeoNames (para localidades que no son municipio).
  const entidadesPorProvincia = new Map();
  if (fs.existsSync(GEONAMES_FILE)) {
    const rango = { ADM3: 5, PPLA3: 4, PPLA2: 3, PPLA: 2, PPL: 1, PPLX: 0 };
    for (const linea of fs.readFileSync(GEONAMES_FILE, "utf8").split(/\r?\n/)) {
      const p = linea.split("\t");
      if (p.length < 19 || p[6] !== "P") continue;
      const prov = GEONAMES_PROV[p[11]];
      if (!prov) continue;
      const lat = Number(p[4]);
      const lon = Number(p[5]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const entidad = {
        geonameId: p[0],
        nombre: p[1],
        lat: Math.round(lat * 1e5) / 1e5,
        lon: Math.round(lon * 1e5) / 1e5,
        rango: rango[p[7]] ?? 0,
        pop: Number(p[14] || 0),
      };
      const nombres = new Set([p[1], ...(p[3] ? p[3].split(",") : [])].map((s) => norm(s)).filter((s) => s && s.length <= 48));
      for (const n of nombres) {
        const k = `${prov}|${n}`;
        let arr = entidadesPorProvincia.get(k);
        if (!arr) entidadesPorProvincia.set(k, (arr = []));
        if (!arr.some((x) => x.geonameId === entidad.geonameId)) arr.push(entidad);
      }
    }
  }

  const archivos = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith(".json")).sort();
  const centros = new Map(); // `${ccaa}|${codigo}` -> { ... }
  for (const archivo of archivos) {
    const dataset = JSON.parse(fs.readFileSync(path.join(DATA_DIR, archivo), "utf8"));
    const cid = dataset.comunidadId;
    for (const r of dataset.registros) {
      const clave = `${cid}|${r.centro.codigoCentro}`;
      if (centros.has(clave)) continue;
      centros.set(clave, {
        ccaa: cid,
        codigo: r.centro.codigoCentro,
        nombre: r.centro.nombre,
        localidad: r.localidad,
        provincia: r.provincia,
        coordenadas: Array.isArray(r.centro.coordenadas) ? r.centro.coordenadas : null,
      });
    }
  }

  const salida = [];
  const entidadesUsadas = new Map(); // geonameId -> entidad
  const conteo = { centro: 0, municipio: 0, entidad: 0, ninguna: 0 };
  const sinUbicacion = [];

  for (const c of centros.values()) {
    if (c.coordenadas && Number.isFinite(c.coordenadas[0]) && Number.isFinite(c.coordenadas[1])) {
      conteo.centro += 1;
      salida.push({
        c: c.ccaa,
        id: c.codigo,
        lat: Math.round(c.coordenadas[1] * 1e5) / 1e5,
        lon: Math.round(c.coordenadas[0] * 1e5) / 1e5,
        p: "centro",
        m: null,
      });
      continue;
    }

    const localidadNorm = norm(c.localidad);
    const alias = ALIAS_LOCALIDADES[`${c.ccaa}|${localidadNorm}`];
    const provincia = alias?.provincia ?? c.provincia;
    const provN = norm(provincia);
    const nombres = new Set([c.localidad]);
    if (alias?.nombre) nombres.add(alias.nombre);
    const variantesBusqueda = new Set();
    for (const n of nombres) for (const v of variantes(n)) variantesBusqueda.add(v);

    // 1) Municipio INE
    let municipio = null;
    for (const v of variantesBusqueda) {
      const candidatos = municipiosPorProvincia.get(`${provN}|${v}`);
      if (candidatos?.length) {
        candidatos.sort((a, b) => a.nombre.length - b.nombre.length);
        municipio = candidatos[0];
        break;
      }
    }
    if (!municipio) {
      const correccion = CORRECCIONES_LOCALIDAD[localidadNorm];
      if (correccion) {
        for (const v of variantes(correccion)) {
          const candidatos = municipiosPorProvincia.get(`${provN}|${v}`);
          if (candidatos?.length) {
            municipio = candidatos[0];
            break;
          }
        }
      }
    }
    if (municipio) {
      conteo.municipio += 1;
      salida.push({
        c: c.ccaa,
        id: c.codigo,
        lat: municipio.lat,
        lon: municipio.lon,
        p: "municipio",
        m: municipio.codigoIne,
      });
      continue;
    }

    // 2) Entidad de población (GeoNames)
    const provIne = Object.entries({
      "Álava": "01", "Albacete": "02", "Alicante": "03", "Almería": "04", "Ávila": "05",
      "Badajoz": "06", "Baleares": "07", "Barcelona": "08", "Burgos": "09", "Cáceres": "10",
      "Cádiz": "11", "Castellón": "12", "Ciudad Real": "13", "Córdoba": "14", "A Coruña": "15",
      "Cuenca": "16", "Girona": "17", "Granada": "18", "Guadalajara": "19", "Guipúzcoa": "20",
      "Huelva": "21", "Huesca": "22", "Jaén": "23", "León": "24", "Lleida": "25",
      "La Rioja": "26", "Lugo": "27", "Madrid": "28", "Málaga": "29", "Murcia": "30",
      "Navarra": "31", "Ourense": "32", "Asturias": "33", "Palencia": "34", "Las Palmas": "35",
      "Pontevedra": "36", "Salamanca": "37", "Santa Cruz de Tenerife": "38", "Cantabria": "39",
      "Segovia": "40", "Sevilla": "41", "Soria": "42", "Tarragona": "43", "Teruel": "44",
      "Toledo": "45", "Valencia": "46", "Valladolid": "47", "Vizcaya": "48", "Zamora": "49",
      "Zaragoza": "50", "Ceuta": "51", "Melilla": "52",
    }).find(([p]) => norm(p) === provN)?.[1];
    let entidad = null;
    if (provIne) {
      for (const v of variantesBusqueda) {
        const candidatos = entidadesPorProvincia.get(`${provIne}|${v}`);
        if (candidatos?.length) {
          candidatos.sort((a, b) => b.rango - a.rango || b.pop - a.pop);
          entidad = candidatos[0];
          break;
        }
      }
    }
    if (entidad) {
      conteo.entidad += 1;
      entidadesUsadas.set(entidad.geonameId, {
        ...entidad,
        provinciaReal: provincia,
        ccaa: PROV_TO_CCAA[provincia] ?? c.ccaa,
      });
      salida.push({
        c: c.ccaa,
        id: c.codigo,
        lat: entidad.lat,
        lon: entidad.lon,
        p: "entidad",
        m: null,
      });
      continue;
    }

    conteo.ninguna += 1;
    sinUbicacion.push(`${c.ccaa} | ${c.provincia} | ${c.localidad} | ${c.nombre}`);
  }

  fs.writeFileSync(
    path.join(ROOT, "data", "centros-geo.json"),
    JSON.stringify({
      v: 1,
      generado: HOY,
      nota:
        "p=centro: coordenadas publicadas por la comunidad; p=municipio: centroide del municipio INE de la localidad; p=entidad: núcleo de población de GeoNames. Las aproximadas no son la ubicación exacta del centro.",
      fuentes: {
        centro: "Xunta de Galicia · Buscador de centros de FP (https://www.edu.xunta.gal/fp/centros)",
        municipio: "INE · municipios + GeoNames (CC BY 4.0) / SCNE",
        entidad: "GeoNames (CC BY 4.0)",
      },
      centros: salida,
    }),
  );

  const entidades = [...entidadesUsadas.values()]
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .map((e) => [e.geonameId, e.nombre, e.provinciaReal, e.ccaa, e.lat, e.lon]);
  fs.writeFileSync(
    path.join(GEO_DIR, "entidades.json"),
    JSON.stringify({
      v: 1,
      fuente: "GeoNames (CC BY 4.0) · entidades de población referenciadas por los centros",
      entidades,
    }),
  );

  console.log(
    `[centros-geo] ${salida.length} centros: ${conteo.centro} exactos, ${conteo.municipio} municipio, ${conteo.entidad} entidad, ${conteo.ninguna} sin ubicación`,
  );
  if (sinUbicacion.length > 0) console.log("[centros-geo] Sin ubicación:\n  " + sinUbicacion.join("\n  "));
  console.log(`[centros-geo] entidades usadas: ${entidades.length}`);
}

main();
