#!/usr/bin/env node
/**
 * Ingesta las notas de corte públicas de Educaweb para las comunidades donde
 * publica datos completos de FP (Grado Medio y Grado Superior).
 *
 *   node scripts/scrape-educaweb.mjs
 *   node scripts/scrape-educaweb.mjs --levels=superior --slugs=madrid,galicia
 *
 * - Descarga las páginas con caché local en .cache/educaweb/ (no se versiona).
 * - Convierte cada tarjeta en filas canónicas (una por vía/cupo con nota).
 * - Escribe data/ccaa/<slug>.json con isSampleData: false.
 * - `npm run data:scrape` encadena después `npm run data:officialize`, que
 *   sustituye la referencia visible de cada registro por la página oficial de
 *   admisión de su comunidad y conserva la procedencia en `origenCompilacion`.
 * - Después ejecuta `npm run data:validate:all` para validar con Zod.
 *
 * Nota: Educaweb no publica códigos oficiales de centro/ciclo en estas fichas.
 * Se generan claves internas estables con prefijo "EDU-" para trazabilidad,
 * sin presentarlas como códigos oficiales. La URL de Educaweb de cada
 * combinación comunidad/nivel se guarda en `origenCompilacion` y la fuente
 * visible de cada registro apunta a la web oficial tras officialize.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

/* ───────────────────────────── Configuración ───────────────────────────── */

const EDUCAWEB_SLUGS = {
  andalucia: "andalucia",
  aragon: "aragon",
  canarias: "canarias",
  cantabria: "cantabria",
  "castilla-y-leon": "castilla-leon",
  "castilla-la-mancha": "castilla-mancha",
  cataluna: "cataluna",
  ceuta: "ceuta",
  "comunidad-valenciana": "comunidad-valenciana",
  galicia: "galicia",
  baleares: "baleares",
  "la-rioja": "rioja",
  madrid: "madrid",
  melilla: "melilla",
  murcia: "murcia",
  navarra: "navarra",
};

const NOMBRE_CCAA = {
  andalucia: "Andalucía",
  aragon: "Aragón",
  canarias: "Canarias",
  cantabria: "Cantabria",
  "castilla-y-leon": "Castilla y León",
  "castilla-la-mancha": "Castilla-La Mancha",
  cataluna: "Cataluña",
  ceuta: "Ceuta",
  "comunidad-valenciana": "Comunidad Valenciana",
  galicia: "Galicia",
  baleares: "Illes Balears",
  "la-rioja": "La Rioja",
  madrid: "Madrid",
  melilla: "Melilla",
  murcia: "Región de Murcia",
  navarra: "Navarra",
};

/**
 * Escala máxima del baremo de cada comunidad y nivel, según la normativa
 * recogida en las páginas de Educaweb y en las instrucciones oficiales:
 *  - La Rioja GS: 60 (año de titulación) + 10 (nota) = 70. GM: 70 + 10 = 80.
 *  - Castilla y León GS: 10 + 5 + 2 + 5 + 2 + 2 = 26. GM: 10 + 2 + 2 + 2 = 16.
 *  - Cataluña GS: nota × 1,7 = 17. GM: 10.
 *  - Ceuta/Melilla: 10 + 8 + 4 = 22.
 *  - Madrid: hasta 28 en ciclos bilingües (10 + 5 + 5 + 3 + 5).
 *  - Resto: 10.
 */
const ESCALAS = {
  andalucia: { superior: 10, medio: 10 },
  aragon: { superior: 10, medio: 10 },
  canarias: { superior: 10, medio: 10 },
  cantabria: { superior: 10, medio: 10 },
  "castilla-y-leon": { superior: 26, medio: 16 },
  "castilla-la-mancha": { superior: 10, medio: 10 },
  cataluna: { superior: 17, medio: 10 },
  ceuta: { superior: 22, medio: 22 },
  "comunidad-valenciana": { superior: 10, medio: 10 },
  galicia: { superior: 10, medio: 10 },
  baleares: { superior: 10, medio: 10 },
  "la-rioja": { superior: 70, medio: 80 },
  madrid: { superior: 28, medio: 28 },
  melilla: { superior: 22, medio: 22 },
  murcia: { superior: 10, medio: 10 },
  navarra: { superior: 10, medio: 10 },
};

const PROVINCIAS = {
  "01": "Álava",
  "02": "Albacete",
  "03": "Alicante",
  "04": "Almería",
  "05": "Ávila",
  "06": "Badajoz",
  "07": "Baleares",
  "08": "Barcelona",
  "09": "Burgos",
  "10": "Cáceres",
  "11": "Cádiz",
  "12": "Castellón",
  "13": "Ciudad Real",
  "14": "Córdoba",
  "15": "A Coruña",
  "16": "Cuenca",
  "17": "Girona",
  "18": "Granada",
  "19": "Guadalajara",
  "20": "Guipúzcoa",
  "21": "Huelva",
  "22": "Huesca",
  "23": "Jaén",
  "24": "León",
  "25": "Lleida",
  "26": "La Rioja",
  "27": "Lugo",
  "28": "Madrid",
  "29": "Málaga",
  "30": "Murcia",
  "31": "Navarra",
  "32": "Ourense",
  "33": "Asturias",
  "34": "Palencia",
  "35": "Las Palmas",
  "36": "Pontevedra",
  "37": "Salamanca",
  "38": "Santa Cruz de Tenerife",
  "39": "Cantabria",
  "40": "Segovia",
  "41": "Sevilla",
  "42": "Soria",
  "43": "Tarragona",
  "44": "Teruel",
  "45": "Toledo",
  "46": "Valencia",
  "47": "Valladolid",
  "48": "Vizcaya",
  "49": "Zamora",
  "50": "Zaragoza",
  "51": "Ceuta",
  "52": "Melilla",
};

const PROVINCIAS_POR_CCAA = {
  andalucia: ["04", "11", "14", "18", "21", "23", "29", "41"],
  aragon: ["22", "44", "50"],
  canarias: ["35", "38"],
  cantabria: ["39"],
  "castilla-y-leon": ["05", "09", "24", "34", "37", "40", "42", "47", "49"],
  "castilla-la-mancha": ["02", "13", "16", "19", "45"],
  cataluna: ["08", "17", "25", "43"],
  ceuta: ["51"],
  "comunidad-valenciana": ["03", "12", "46"],
  galicia: ["15", "27", "32", "36"],
  baleares: ["07"],
  "la-rioja": ["26"],
  madrid: ["28"],
  melilla: ["52"],
  murcia: ["30"],
  navarra: ["31"],
};

const FAMILIAS = [
  "Actividades Físicas y Deportivas",
  "Administración y Gestión",
  "Agraria",
  "Artes Gráficas",
  "Artes y Artesanías",
  "Comercio y Marketing",
  "Edificación y Obra Civil",
  "Electricidad y Electrónica",
  "Energía y Agua",
  "Fabricación Mecánica",
  "Hostelería y Turismo",
  "Imagen Personal",
  "Imagen y Sonido",
  "Industrias Alimentarias",
  "Industrias Extractivas",
  "Informática y Comunicaciones",
  "Instalación y Mantenimiento",
  "Inteligencia Artificial y Data",
  "Madera, Mueble y Corcho",
  "Marítimo-Pesquera",
  "Química",
  "Sanidad",
  "Seguridad y Medio Ambiente",
  "Servicios Socioculturales y a la Comunidad",
  "Textil, Confección y Piel",
  "Transporte y Mantenimiento de Vehículos",
  "Vidrio y Cerámica",
];

/* ───────────────────────────── Utilidades ───────────────────────────── */

function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const FAMILIA_POR_CLAVE = new Map(FAMILIAS.map((f) => [normalizar(f), f]));
FAMILIA_POR_CLAVE.set("servicios socioculturales a la comunidad", "Servicios Socioculturales y a la Comunidad");
FAMILIA_POR_CLAVE.set("servicios socioculturales y a la comunidad", "Servicios Socioculturales y a la Comunidad");
FAMILIA_POR_CLAVE.set("servicios socioculturales comunidad", "Servicios Socioculturales y a la Comunidad");

function hashCorto(texto, longitud = 7) {
  const hex = crypto.createHash("sha1").update(texto).digest("hex");
  return hex.slice(0, longitud).toUpperCase();
}

function claveCentro(nombre, localidad) {
  return `EDU-${hashCorto(`${normalizar(nombre)}|${normalizar(localidad)}`)}`;
}

function claveCiclo(nombreBase) {
  return `EDU-${hashCorto(`ciclo|${normalizar(nombreBase)}`)}`;
}

/* ───────────────────────────── Municipios → provincia ───────────────────────────── */

function construirIndiceMunicipios() {
  const municipios = require("@doncicuto/es-municipalities/lib/municipalitiesWithProvinces.json");
  const indice = new Map(); // clave normalizada -> Set(provCode)

  const añadir = (nombre, provCode) => {
    const norm = normalizar(nombre);
    if (!norm) return;
    if (!indice.has(norm)) indice.set(norm, new Set());
    indice.get(norm).add(provCode);
  };

  for (const m of municipios) {
    const nombre = String(m.name ?? "").trim();
    if (!nombre) continue;
    añadir(nombre, m.provCode);
    if (nombre.includes("/")) {
      for (const parte of nombre.split("/")) añadir(parte, m.provCode);
    }
    const coma = nombre.match(/^(.+?),\s*(.+)$/);
    if (coma) añadir(`${coma[2]} ${coma[1]}`, m.provCode);
    // "L'Hospitalet de Llobregat" también sin artículo inicial
    const sinArticulo = nombre.replace(/^(l'|o'|a'|es'|sa'|el |la |los |las |les |els |l'|o )/i, "");
    if (sinArticulo !== nombre) añadir(sinArticulo, m.provCode);
  }
  return indice;
}

/**
 * Localidades que Educaweb publica como barrios, pedanías, entidades menores o
 * con erratas y que no coinciden con un municipio del INE. Se resuelven a mano
 * a partir del centro educativo o de la fuente oficial.
 */
const ALIAS_LOCALIDADES = {
  // Aragón
  "aragon|movera": { provincia: "Zaragoza" },
  "aragon|san blas": { provincia: "Teruel" },
  "aragon|casetas": { provincia: "Zaragoza" },
  "aragon|ainsa": { provincia: "Huesca", nombre: "Aínsa" },
  "aragon|alaun": { provincia: "Zaragoza", nombre: "Alagón" },
  // Canarias
  "canarias|tejina": { provincia: "Santa Cruz de Tenerife" },
  "canarias|san bartolome de tirjana": { provincia: "Las Palmas", nombre: "San Bartolomé de Tirajana" },
  "canarias|cornisa del suroeste": { provincia: "Las Palmas", nombre: "Arguineguín" },
  "canarias|vecindario": { provincia: "Las Palmas" },
  "canarias|el turman": { provincia: "Las Palmas", nombre: "Agaete" },
  "canarias|los sauces": { provincia: "Santa Cruz de Tenerife" },
  "canarias|tamaraceite": { provincia: "Las Palmas" },
  "canarias|retamar": { provincia: "Santa Cruz de Tenerife" },
  "canarias|valle de jinamar telde": { provincia: "Las Palmas", nombre: "Telde" },
  "canarias|morro jable": { provincia: "Las Palmas" },
  "canarias|realejo alto": { provincia: "Santa Cruz de Tenerife", nombre: "Los Realejos" },
  "canarias|san andres": { provincia: "Santa Cruz de Tenerife" },
  "canarias|los gavilanes": { provincia: "Santa Cruz de Tenerife" },
  "canarias|barranco de las lajas": { provincia: "Santa Cruz de Tenerife" },
  "canarias|tias lanzarote": { provincia: "Las Palmas", nombre: "Tías" },
  "canarias|el puertillo": { provincia: "Las Palmas", nombre: "Bañaderos" },
  "canarias|villa de valverde": { provincia: "Santa Cruz de Tenerife", nombre: "Valverde" },
  "canarias|ravelo": { provincia: "Santa Cruz de Tenerife" },
  "canarias|corralejo": { provincia: "Las Palmas" },
  "canarias|cruz santa los realejos": { provincia: "Santa Cruz de Tenerife", nombre: "Cruz Santa" },
  "canarias|las palmas": { provincia: "Las Palmas", nombre: "Las Palmas de Gran Canaria" },
  "canarias|la aldea de san nicolas de tolentino": { provincia: "Las Palmas", nombre: "La Aldea de San Nicolás" },
  "canarias|valle guerra": { provincia: "Santa Cruz de Tenerife" },
  "canarias|maspalomas": { provincia: "Las Palmas" },
  "canarias|las remudas": { provincia: "Las Palmas" },
  "canarias|gran tarajal": { provincia: "Las Palmas" },
  "canarias|tarifa baja": { provincia: "Las Palmas" },
  "canarias|el medano": { provincia: "Santa Cruz de Tenerife", nombre: "El Médano" },
  "canarias|granadilla": { provincia: "Santa Cruz de Tenerife", nombre: "Granadilla de Abona" },
  "canarias|la cuesta": { provincia: "Santa Cruz de Tenerife" },
  "canarias|el sobradillo": { provincia: "Santa Cruz de Tenerife" },
  "canarias|el calero": { provincia: "Las Palmas" },
  "canarias|la cruz de la palma": { provincia: "Santa Cruz de Tenerife" },
  "canarias|cabo blanco": { provincia: "Santa Cruz de Tenerife" },
  "canarias|mas palomas": { provincia: "Las Palmas", nombre: "Maspalomas" },
  "canarias|la herradura": { provincia: "Las Palmas" },
  "canarias|maspalomas": { provincia: "Las Palmas" },
  // Andalucía
  "andalucia|gabia grande": { provincia: "Granada", nombre: "Gójar" },
  "andalucia|santiago de la espada": { provincia: "Jaén" },
  "andalucia|arroyo de la miel benalmadena costa": { provincia: "Málaga", nombre: "Arroyo de la Miel" },
  "andalucia|san lucar de barrameda": { provincia: "Cádiz", nombre: "Sanlúcar de Barrameda" },
  "andalucia|la canada de san urbano": { provincia: "Almería" },
  "andalucia|campanillas": { provincia: "Málaga" },
  "andalucia|san jose de la rinconada": { provincia: "Sevilla", nombre: "San José de la Rinconada" },
  "andalucia|torre del mar": { provincia: "Málaga" },
  "andalucia|cuevas de almanzora": { provincia: "Almería", nombre: "Cuevas del Almanzora" },
  "andalucia|san pedro de alcantara": { provincia: "Málaga" },
  "andalucia|mairena de alcor": { provincia: "Sevilla", nombre: "Mairena del Alcor" },
  "andalucia|puebla de vicar": { provincia: "Almería", nombre: "La Puebla de Vícar" },
  "andalucia|las lagunas": { provincia: "Málaga", nombre: "Las Lagunas de Mijas" },
  "andalucia|cogollos de vega": { provincia: "Granada", nombre: "Cogollos de la Vega" },
  "andalucia|santa maria del aguila": { provincia: "Almería" },
  "andalucia|pueblonuevo": { provincia: "Córdoba", nombre: "Peñarroya-Pueblonuevo" },
  "andalucia|utreta": { provincia: "Sevilla", nombre: "Utrera" },
  "andalucia|churriana": { provincia: "Málaga" },
  "andalucia|almayate alto": { provincia: "Málaga" },
  "andalucia|zalamea del real": { provincia: "Huelva", nombre: "Zalamea la Real" },
  "andalucia|la gangosa": { provincia: "Almería" },
  "andalucia|campohermoso": { provincia: "Almería" },
  "andalucia|la lusiana": { provincia: "Sevilla", nombre: "La Luisiana" },
  "andalucia|benalup casasviejas": { provincia: "Cádiz", nombre: "Benalup-Casas Viejas" },
  "andalucia|la barca de la florida": { provincia: "Cádiz" },
  "andalucia|las norias": { provincia: "Almería" },
  "andalucia|san juan de las cabezas": { provincia: "Sevilla", nombre: "Las Cabezas de San Juan" },
  "castilla-la-mancha|aguas nuevas": { provincia: "Albacete" },
  // Castilla y León
  "castilla-y-leon|la aguilera": { provincia: "Burgos" },
  "castilla-y-leon|villabalter": { provincia: "León" },
  "castilla-y-leon|bembribe": { provincia: "León", nombre: "Bembibre" },
  "castilla-y-leon|aldehuela de los guzmanes": { provincia: "Salamanca" },
  "castilla-y-leon|villamurirel de cerrato": { provincia: "Palencia", nombre: "Villamuriel de Cerrato" },
  "castilla-y-leon|la adraba": { provincia: "Ávila", nombre: "La Adrada" },
  "castilla-y-leon|villarcayo": { provincia: "Burgos" },
  "castilla-y-leon|almazcara": { provincia: "León", nombre: "Almázcara" },
  "castilla-y-leon|el burgo de osma": { provincia: "Soria" },
  "castilla-y-leon|armunia": { provincia: "León" },
  "castilla-y-leon|cistienra": { provincia: "León", nombre: "Cistierna" },
  "castilla-y-leon|el temblo": { provincia: "Ávila", nombre: "El Tiemblo" },
  [`castilla-y-leon|${normalizar("Veguellina de Órbigo")}`]: { provincia: "León", nombre: "Veguellina de Órbigo" },
  "castilla-y-leon|arcos del jalon": { provincia: "Soria", nombre: "Arcos de Jalón" },
  // Cataluña
  "cataluna|st vicenc de castellet": { provincia: "Barcelona", nombre: "Sant Vicenç de Castellet" },
  "cataluna|monells": { provincia: "Girona" },
  "cataluna|santa coloma de gramanet": { provincia: "Barcelona", nombre: "Santa Coloma de Gramenet" },
  // Comunidad Valenciana
  "comunidad-valenciana|puerto de sagunt": { provincia: "Valencia", nombre: "Port de Sagunt" },
  "comunidad-valenciana|la vila joiosa": { provincia: "Alicante", nombre: "La Vila Joiosa" },
  "comunidad-valenciana|villanueva de castello": { provincia: "Valencia", nombre: "Castelló de la Ribera" },
  "comunidad-valenciana|castellon de la plana": { provincia: "Castellón", nombre: "Castellón de la Plana" },
  "comunidad-valenciana|almufasses": { provincia: "Valencia", nombre: "Almussafes" },
  "comunidad-valenciana|jerica viver": { provincia: "Castellón", nombre: "Jérica" },
  "comunidad-valenciana|l alfast del pi": { provincia: "Alicante", nombre: "L'Alfàs del Pi" },
  "comunidad-valenciana|la vila joyosa": { provincia: "Alicante", nombre: "La Vila Joiosa" },
  "comunidad-valenciana|concentaina": { provincia: "Alicante", nombre: "Cocentaina" },
  // Galicia
  "galicia|tameiga": { provincia: "Pontevedra" },
  "galicia|san xenxo": { provincia: "Pontevedra", nombre: "Sanxenxo" },
  "galicia|boira": { provincia: "A Coruña", nombre: "Boiro" },
  "galicia|barcala": { provincia: "A Coruña" },
  "galicia|vilagarcia de aurosa": { provincia: "Pontevedra", nombre: "Vilagarcía de Arousa" },
  "galicia|illa de aurosa": { provincia: "Pontevedra", nombre: "Illa de Arousa" },
};

let indiceMunicipios = null;

function provinciaDeLocalidad(ccaa, localidad) {
  const norm = normalizar(localidad);
  const alias = ALIAS_LOCALIDADES[`${ccaa}|${norm}`];
  if (alias) return { provincia: alias.provincia, nombre: alias.nombre, match: "alias" };

  if (!indiceMunicipios) indiceMunicipios = construirIndiceMunicipios();
  const codes = PROVINCIAS_POR_CCAA[ccaa] ?? [];
  if (codes.length === 1) return { provincia: PROVINCIAS[codes[0]], match: "unica" };

  const candidatos = indiceMunicipios.get(norm);
  if (candidatos) {
    const dentro = [...candidatos].filter((c) => codes.includes(c));
    if (dentro.length === 1) return { provincia: PROVINCIAS[dentro[0]], match: "ine" };
    if (dentro.length > 1) {
      // Localidades homónimas en provincias distintas: usar la primera solo si
      // no hay forma de desambiguar; se registra para revisión manual.
      return { provincia: PROVINCIAS[dentro[0]], match: "ambigua", candidatos: dentro };
    }
  }

  // Variantes con artículo: "Palmas de Gran Canaria" ↔ "Las Palmas de Gran Canaria"
  for (const articulo of ["las ", "los ", "la ", "el ", "l'", "a ", "o ", "es ", "sa ", "les ", "els "]) {
    const conArticulo = `${articulo}${norm}`;
    const c = indiceMunicipios.get(conArticulo);
    if (c) {
      const dentro = [...c].filter((p) => codes.includes(p));
      if (dentro.length >= 1) return { provincia: PROVINCIAS[dentro[0]], match: "articulo" };
    }
  }

  return { provincia: null, match: "desconocida" };
}

/* ───────────────────────────── Parseo de tarjetas ───────────────────────────── */

const GRUPOS_TURNO = new Set(["diurno", "vespertino", "tarde", "tardes", "manana", "nocturno", "noche", "matutino", "vespertina", "diurna"]);
const GRUPOS_MODALIDAD = new Set(["presencial", "semipresencial", "dual", "fp dual", "distancia", "a distancia", "online", "virtual", "mixto", "mixta"]);

function parseTitulo(raw) {
  let titulo = String(raw ?? "").replace(/\s+/g, " ").trim();
  let turno = null;
  let modalidad = null;
  const bloques = [...titulo.matchAll(/\(([^()]*)\)/g)];
  for (const bloque of bloques) {
    const interior = bloque[1].trim();
    const partes = interior.split(/[,/]/).map((p) => p.trim());
    let reconocido = false;
    for (const parte of partes) {
      const norm = normalizar(parte);
      if (GRUPOS_TURNO.has(norm)) {
        reconocido = true;
        if (["tarde", "vespertino", "vespertina", "tardes"].includes(norm)) turno = "tarde";
        else if (["nocturno", "noche"].includes(norm)) turno = "nocturno";
        else turno = "manana";
      } else if (GRUPOS_MODALIDAD.has(norm)) {
        reconocido = true;
        if (["distancia", "a distancia", "online", "virtual"].includes(norm)) modalidad = "distancia";
        else if (["semipresencial", "mixto", "mixta"].includes(norm)) modalidad = "semipresencial";
        else if (["dual", "fp dual"].includes(norm)) modalidad = "dual";
        else modalidad = "presencial";
      }
    }
    if (reconocido) {
      titulo = titulo.replace(bloque[0], "").replace(/\s+/g, " ").trim();
    }
  }
  // Algunos títulos llevan el turno sin paréntesis tras un guion: "Ciclo - tarde"
  const guionTurno = titulo.match(/\s[-–—]\s*(diurno|vespertino|tarde|nocturno)\s*$/i);
  if (guionTurno) {
    const norm = normalizar(guionTurno[1]);
    turno = ["tarde", "vespertino"].includes(norm) ? "tarde" : ["nocturno"].includes(norm) ? "nocturno" : "manana";
    titulo = titulo.slice(0, guionTurno.index).trim();
  }
  return {
    nombre: titulo.replace(/\s+/g, " ").trim(),
    turno: turno ?? "manana",
    modalidad: modalidad ?? "presencial",
  };
}

function parseMarca($, el) {
  const $el = $(el);
  const code = $el.find("span").first().text().trim().toUpperCase();
  const clon = $el.clone();
  clon.find("span").remove();
  const raw = clon.text().replace(/\s+/g, "").trim();
  let nota = null;
  if (/^\d+(?:[.,]\d+)?$/.test(raw)) nota = Number(raw.replace(",", "."));
  return { code: code || null, raw, nota };
}

function parseTarjeta($, el, ctx) {
  const $c = $(el);
  const familiaRaw = $c.find(".xz-result__header").children("span").first().text().trim();
  const familia = FAMILIA_POR_CLAVE.get(normalizar(familiaRaw));
  if (!familia) ctx.avisos.add(`Familia no reconocida: "${familiaRaw}"`);

  const tituloRaw = $c.find(".xz-result__header h3").text().replace(/\s+/g, " ").trim();
  if (!tituloRaw) {
    ctx.avisos.add("Tarjeta sin título de ciclo");
    return [];
  }
  const { nombre, turno, modalidad } = parseTitulo(tituloRaw);
  const centro = $c.find(".xz-result__faculty span").first().text().replace(/\s+/g, " ").trim();
  const localidadRaw = $c.find(".xz-result__location span").first().text().replace(/\s+/g, " ").trim();
  const titularidadRaw = normalizar($c.find(".xz-result__ownership").text());
  const titularidad = titularidadRaw.includes("concertado")
    ? "concertado"
    : titularidadRaw.includes("publico")
      ? "publico"
      : null;
  if (!titularidad) ctx.avisos.add(`Titularidad no soportada: "${titularidadRaw}" en ${centro}`);
  if (!centro || !localidadRaw) {
    ctx.avisos.add(`Tarjeta sin centro o localidad: "${tituloRaw}"`);
    return [];
  }

  const linea = $c.find(".xz__h-line-t").first().text().replace(/\s+/g, " ").trim();
  const yearMatch = linea.match(/(\d{4})/);
  const year = yearMatch ? Number(yearMatch[1]) : 2025;
  const curso = `${year}-${year + 1}`;
  const viaMatch = linea.match(/V[ií]a\s+acceso\s+(.+)$/i);
  const viaLinea = viaMatch ? viaMatch[1].trim() : "Vía general";

  const mainEl = $c.find(".xz-result__new-marks__mark").first().children("div").first();
  const marcas = [];
  if (mainEl.length > 0) marcas.push(parseMarca($, mainEl));
  $c.find(".xz-result__new-marks__list > div").each((_, div) => marcas.push(parseMarca($, div)));

  const conNota = marcas.filter((m) => m.nota !== null);
  const elegidas = conNota.length > 0 ? conNota : [{ code: marcas[0]?.code ?? null, raw: "--", nota: null }];

  const escala = ESCALAS[ctx.ccaa]?.[ctx.level] ?? 10;
  const prov = provinciaDeLocalidad(ctx.ccaa, localidadRaw);
  const localidad = prov.nombre ?? localidadRaw;
  if (!prov.provincia) {
    ctx.avisos.add(`Localidad sin provincia: "${localidadRaw}" (${centro})`);
  } else if (prov.match === "ambigua") {
    ctx.avisos.add(`Localidad ambigua: "${localidadRaw}" → ${prov.provincia} (${prov.candidatos.join(",")})`);
  }

  const filas = [];
  for (const marca of elegidas) {
    if (marca.nota !== null && marca.nota > escala) {
      ctx.avisos.add(`Nota ${marca.nota} supera la escala ${escala}: ${ctx.ccaa}/${ctx.level} ${tituloRaw}`);
    }
    const viaAcceso = marca.code ? `Cupo ${marca.code}` : viaLinea;
    filas.push({
      comunidadId: ctx.ccaa,
      provincia: prov.provincia ?? "Sin provincia",
      localidad,
      centro: {
        nombre: centro,
        codigoCentro: claveCentro(centro, localidad),
        titularidad: titularidad ?? "publico",
      },
      ciclo: {
        nombre,
        codigoCiclo: claveCiclo(nombre),
        grado: ctx.level === "superior" ? "superior" : "medio",
        familiaProfesional: familia ?? "Administración y Gestión",
        modalidad,
        turno,
      },
      admision: {
        curso,
        adjudicacion: "Adjudicación publicada",
        viaAcceso,
        notaCorte: marca.nota,
        escalaMaxima: escala,
        estado: marca.nota === null ? "sin_datos_publicados" : "con_corte",
        fuente: ctx.fuente,
      },
    });
  }
  return filas;
}

/* ───────────────────────────── Descarga con caché ───────────────────────────── */

const UA = "Mozilla/5.0 (compatible; CorteFP-dataset/1.0; proyecto educativo; respeta robots y cachea)";

function parseArgs() {
  const args = Object.fromEntries(
    process.argv.slice(2).map((a) => {
      const [k, ...v] = a.replace(/^--/, "").split("=");
      return [k, v.join("=") || "true"];
    }),
  );
  const levels = (args.levels ?? "superior,medio").split(",").filter((l) => ["superior", "medio"].includes(l));
  const slugs = (args.slugs ?? Object.keys(EDUCAWEB_SLUGS).join(","))
    .split(",")
    .filter((s) => s in EDUCAWEB_SLUGS);
  return {
    levels,
    slugs,
    cacheDir: path.resolve(ROOT, args.cache ?? ".cache/educaweb"),
    outDir: path.resolve(ROOT, args.out ?? "data/ccaa"),
    concurrency: Math.max(1, Math.min(4, Number(args.concurrency ?? 3))),
    delayMs: Math.max(100, Number(args.delay ?? 250)),
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function descargarPagina(opts, slug, level, page) {
  const dir = path.join(opts.cacheDir, level, slug);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `p${page}.html`);
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8");

  const eduSlug = EDUCAWEB_SLUGS[slug];
  const url = `https://www.educaweb.com/notas-corte/ciclos-formativos-grado-${level}/${eduSlug}/${page > 1 ? `?p=${page}` : ""}`;
  let lastError;
  for (let intento = 1; intento <= 3; intento += 1) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": UA, "accept-language": "es-ES,es;q=0.9" },
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      fs.writeFileSync(file, html, "utf8");
      await sleep(opts.delayMs + Math.random() * 200);
      return html;
    } catch (error) {
      lastError = error;
      if (intento < 3) await sleep(1000 * intento);
    }
  }
  throw new Error(`No se pudo descargar ${url}: ${lastError?.message}`);
}

function parsePagina(html) {
  const $ = cheerio.load(html);
  $("style, script").remove();
  const totalMatch = $(".xz-count").first().text().match(/([\d.]+)\s*resultados?/i);
  const total = totalMatch ? Number(totalMatch[1].replace(/\./g, "")) : 0;
  const cards = $(".xz-result").toArray();
  return { $, total, cards };
}

async function scrapeCombinacion(opts, slug, level, hoy) {
  const ctx = {
    ccaa: slug,
    level,
    avisos: new Set(),
    fuente: {
      nombre: `Educaweb · Notas de corte de FP (${level === "superior" ? "Grado Superior" : "Grado Medio"}, ${NOMBRE_CCAA[slug]})`,
      url: `https://www.educaweb.com/notas-corte/ciclos-formativos-grado-${level}/${EDUCAWEB_SLUGS[slug]}/`,
      fechaActualizacion: hoy,
    },
  };

  const html1 = await descargarPagina(opts, slug, level, 1);
  const primera = parsePagina(html1);
  const porPagina = primera.cards.length || 30;
  const totalPaginas = Math.max(1, Math.ceil(primera.total / porPagina));
  const filas = [];
  for (const card of primera.cards) filas.push(...parseTarjeta(primera.$, card, ctx));

  for (let page = 2; page <= totalPaginas; page += 1) {
    const html = await descargarPagina(opts, slug, level, page);
    const { $, cards } = parsePagina(html);
    if (cards.length === 0) {
      ctx.avisos.add(`Página ${page} sin tarjetas (se detiene la paginación)`);
      break;
    }
    for (const card of cards) filas.push(...parseTarjeta($, card, ctx));
  }

  const tarjetas = primera.total;
  return { ctx, filas, tarjetas, totalPaginas, porPagina };
}

/* ───────────────────────────── Main ───────────────────────────── */

async function main() {
  const started = Date.now();
  const opts = parseArgs();
  const hoy = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  console.log(`→ Educaweb: ${opts.slugs.length} comunidades × ${opts.levels.length} niveles · caché ${path.relative(ROOT, opts.cacheDir)}`);

  // Cada combinación comunidad+nivel se procesa en secuencia de páginas; varias combinaciones en paralelo.
  const trabajos = [];
  for (const slug of opts.slugs) {
    for (const level of opts.levels) {
      trabajos.push({ slug, level });
    }
  }

  const resultados = [];
  let siguiente = 0;
  let completadas = 0;
  async function worker() {
    while (siguiente < trabajos.length) {
      const job = trabajos[siguiente];
      siguiente += 1;
      try {
        const res = await scrapeCombinacion(opts, job.slug, job.level, hoy);
        resultados.push({ ...job, ...res });
        completadas += 1;
        console.log(
          `  ✓ [${completadas}/${trabajos.length}] ${job.slug}/${job.level}: ${res.filas.length} filas de ${res.tarjetas} tarjetas (${res.totalPaginas} pág., ${res.ctx.avisos.size} avisos)`,
        );
        for (const aviso of [...res.ctx.avisos].slice(0, 8)) console.log(`      · ${aviso}`);
      } catch (error) {
        console.error(`  ✗ ${job.slug}/${job.level}: ${error.message}`);
        resultados.push({ ...job, error: error.message });
      }
    }
  }
  await Promise.all(Array.from({ length: opts.concurrency }, () => worker()));

  // Agrupar por comunidad
  const porComunidad = new Map();
  for (const res of resultados) {
    if (res.error) continue;
    if (!porComunidad.has(res.slug)) porComunidad.set(res.slug, []);
    porComunidad.get(res.slug).push(res);
  }

  let totalFilas = 0;
  fs.mkdirSync(opts.outDir, { recursive: true });
  for (const [slug, resList] of porComunidad.entries()) {
    // Deduplicar por clave funcional (centro+ciclo+modalidad+turno+curso+adjudicación+vía)
    const vistos = new Set();
    const registros = [];
    for (const res of resList.sort((a) => (a.level === "superior" ? -1 : 1))) {
      for (const fila of res.filas) {
        const key = [
          fila.centro.codigoCentro,
          fila.ciclo.codigoCiclo,
          fila.ciclo.modalidad,
          fila.ciclo.turno,
          fila.admision.curso,
          fila.admision.adjudicacion,
          fila.admision.viaAcceso,
        ].join("|");
        if (vistos.has(key)) continue;
        vistos.add(key);
        registros.push(fila);
      }
    }

    const dataset = {
      schemaVersion: 1,
      comunidadId: slug,
      isSampleData: false,
      fechaImportacion: hoy,
      fuenteGeneral: {
        nombre: "Educaweb · Notas de corte de Formación Profesional (recopilación de fuentes oficiales)",
        url: "https://www.educaweb.com/notas-corte/",
        fechaActualizacion: hoy,
      },
      origenCompilacion: {
        nombre: "Educaweb · Notas de corte de Formación Profesional (recopilación pública inicial)",
        url: "https://www.educaweb.com/notas-corte/",
        fechaRecopilacion: hoy,
      },
      registros,
    };
    const outFile = path.join(opts.outDir, `${slug}.json`);
    fs.writeFileSync(outFile, `${JSON.stringify(dataset)}\n`, "utf8");
    totalFilas += registros.length;
    const kb = Math.round(fs.statSync(outFile).size / 1024);
    console.log(`→ ${slug}.json: ${registros.length} registros (${kb} KB)`);
  }

  const errores = resultados.filter((r) => r.error).length;
  console.log(
    `\n${errores === 0 ? "✓" : "⚠"} Terminado en ${((Date.now() - started) / 1000).toFixed(1)} s · ${totalFilas} registros en ${porComunidad.size} comunidades${errores ? ` · ${errores} combinaciones con error` : ""}`,
  );
  if (errores > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
