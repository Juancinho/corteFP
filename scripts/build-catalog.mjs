#!/usr/bin/env node
/**
 * Construye el catálogo oficial de ciclos de FP a partir de las 27 familias de
 * TodoFP (Ministerio de Educación, Formación Profesional y Deportes).
 *
 *   node scripts/build-catalog.mjs
 *   → data/catalogo-ciclos.json
 *
 * Incluye Grado Básico, Grado Medio, Grado Superior y Cursos de Especialización.
 * No contiene notas de corte: solo la oferta oficial para que ningún ciclo quede
 * fuera de la aplicación aunque aún no tenga notas publicadas.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = "https://www.todofp.es";

const FAMILIAS_POR_SLUG = {
  "actividades-fisicas-deportivas": "Actividades Físicas y Deportivas",
  "administracion-gestion": "Administración y Gestión",
  agraria: "Agraria",
  "artes-graficas": "Artes Gráficas",
  "artes-artesanias": "Artes y Artesanías",
  "comercio-marketing": "Comercio y Marketing",
  "edificacion-obra-civil": "Edificación y Obra Civil",
  "electricidad-electronica": "Electricidad y Electrónica",
  "energia-agua": "Energía y Agua",
  "fabricacion-mecanica": "Fabricación Mecánica",
  "hosteleria-turismo": "Hostelería y Turismo",
  "imagen-personal": "Imagen Personal",
  "imagen-sonido": "Imagen y Sonido",
  "industrias-alimentarias": "Industrias Alimentarias",
  "industrias-extractivas": "Industrias Extractivas",
  "informatica-comunicaciones": "Informática y Comunicaciones",
  "instalacion-mantenimiento": "Instalación y Mantenimiento",
  "inteligencia-artificial-data": "Inteligencia Artificial y Data",
  "madera-mueble-corcho": "Madera, Mueble y Corcho",
  "maritimo-pesquera": "Marítimo-Pesquera",
  quimica: "Química",
  sanidad: "Sanidad",
  "seguridad-medio-ambiente": "Seguridad y Medio Ambiente",
  "servicios-socioculturales-comunidad": "Servicios Socioculturales y a la Comunidad",
  "textil-confeccion-piel": "Textil, Confección y Piel",
  "transporte-mantenimiento-vehiculos": "Transporte y Mantenimiento de Vehículos",
  "vidrio-ceramica": "Vidrio y Cerámica",
};

const UA = "Mozilla/5.0 (compatible; CorteFP-catalogo/1.0; proyecto educativo)";

function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function nivelDesdeAlt(alt) {
  const n = normalizar(alt);
  if (n.includes("grado basico") || n.includes("profesional basico")) return "basico";
  if (n.includes("grado medio")) return "medio";
  if (n.includes("grado superior")) return "superior";
  if (n.includes("especializacion")) return "especializacion";
  return null;
}

function nivelDesdeTitulo(titulo) {
  const n = normalizar(titulo);
  if (n.startsWith("tecnico superior") || n.startsWith("tecnico deportivo superior")) return "superior";
  if (n.startsWith("tecnico en") || n.startsWith("tecnico deportivo en")) return "medio";
  if (n.startsWith("titulo profesional basico")) return "basico";
  if (n.startsWith("curso de especializacion")) return "especializacion";
  return null;
}

function idDesde(titulo, grado) {
  return `${grado}-${crypto.createHash("sha1").update(`${normalizar(titulo)}|${grado}`).digest("hex").slice(0, 8)}`;
}

async function fetchHtml(url) {
  let lastError;
  for (let intento = 1; intento <= 3; intento += 1) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": UA, "accept-language": "es-ES,es;q=0.9" },
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (error) {
      lastError = error;
      if (intento < 3) await new Promise((r) => setTimeout(r, 900 * intento));
    }
  }
  throw new Error(`No se pudo descargar ${url}: ${lastError?.message}`);
}

const hoy = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());

const ciclos = [];
const avisos = [];
const slugs = Object.keys(FAMILIAS_POR_SLUG);

let index = 0;
async function worker() {
  while (index < slugs.length) {
    const slug = slugs[index];
    index += 1;
    const familia = FAMILIAS_POR_SLUG[slug];
    const url = `${BASE}/que-estudiar/familias-profesionales/${slug}.html`;
    const html = await fetchHtml(url);
    const $ = cheerio.load(html);
    let nivelActual = null;
    let filas = 0;

    $("table tr").each((_, tr) => {
      const $tr = $(tr);
      const celdas = $tr.find("td");
      if (celdas.length === 0) return;

      // El nivel se marca con una imagen al inicio de cada bloque de la tabla.
      $tr.find("img").each((__, img) => {
        const nivel = nivelDesdeAlt($(img).attr("alt"));
        if (nivel) nivelActual = nivel;
      });

      const $enlaceTitulo = celdas.first().find("a").first();
      const titulo = $enlaceTitulo.text().replace(/\s+/g, " ").trim();
      if (!titulo) return;

      const grado = nivelActual ?? nivelDesdeTitulo(titulo);
      if (!grado) {
        avisos.push(`${slug}: no se pudo determinar el nivel de «${titulo}»`);
        return;
      }
      const href = $enlaceTitulo.attr("href") ?? "";
      const urlTodoFp = href.startsWith("http") ? href : `${BASE}${href}`;
      const urlDondeEstudiar = $tr
        .find('a[href*="buscarCentros"], a[href*="todofp.es"]')
        .map((__, a) => $(a).attr("href") ?? "")
        .get()
        .find((h) => h.includes("buscarCentros"));
      const urlRealDecreto = $tr
        .find('a[href*="boe.es"]')
        .map((__, a) => $(a).attr("href") ?? "")
        .get()
        .find(Boolean);

      filas += 1;
      ciclos.push({
        id: idDesde(titulo, grado),
        nombre: titulo,
        grado,
        familiaProfesional: familia,
        urlTodoFp,
        ...(urlDondeEstudiar
          ? { urlDondeEstudiar: urlDondeEstudiar.startsWith("http") ? urlDondeEstudiar : `${BASE}${urlDondeEstudiar}` }
          : {}),
        ...(urlRealDecreto ? { urlRealDecreto } : {}),
      });
    });

    console.log(`  ✓ ${slug}: ${filas} ciclos (${familia})`);
    await new Promise((r) => setTimeout(r, 150));
  }
}

console.log("→ Leyendo catálogo oficial de familias profesionales de TodoFP…");
await Promise.all([worker(), worker(), worker()]);

// Deduplicar por título + grado
const vistos = new Set();
const unicos = [];
for (const ciclo of ciclos) {
  const clave = `${normalizar(ciclo.nombre)}|${ciclo.grado}`;
  if (vistos.has(clave)) continue;
  vistos.add(clave);
  unicos.push(ciclo);
}
unicos.sort(
  (a, b) =>
    ["basico", "medio", "superior", "especializacion"].indexOf(a.grado) -
      ["basico", "medio", "superior", "especializacion"].indexOf(b.grado) ||
    a.familiaProfesional.localeCompare(b.familiaProfesional, "es") ||
    a.nombre.localeCompare(b.nombre, "es"),
);

const catalogo = {
  schemaVersion: 1,
  fuente: {
    nombre: "TodoFP · Ministerio de Educación, Formación Profesional y Deportes",
    url: `${BASE}/que-estudiar/familias-profesionales.html`,
    fechaActualizacion: hoy,
  },
  total: unicos.length,
  ciclos: unicos,
};

const outFile = path.join(ROOT, "data", "catalogo-ciclos.json");
fs.writeFileSync(outFile, `${JSON.stringify(catalogo, null, 2)}\n`, "utf8");

const porGrado = unicos.reduce((acc, c) => {
  acc[c.grado] = (acc[c.grado] ?? 0) + 1;
  return acc;
}, {});
const porFamilia = new Set(unicos.map((c) => c.familiaProfesional));
console.log(
  `\n✓ ${unicos.length} ciclos oficiales · ${porFamilia.size} familias · ${JSON.stringify(porGrado)} → ${path.relative(ROOT, outFile)}`,
);
for (const aviso of avisos) console.log(`  · ${aviso}`);
