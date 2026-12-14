/**
 * Genera los activos geográficos ligeros de la aplicación:
 *   - src/data/spain-ccaa.topo.json  (TopoJSON simplificado, 19 territorios)
 *   - src/data/ccaa-siluetas.json    (silueta SVG de cada comunidad)
 *
 * Uso: npm run map:build
 * Requiere conexión a Internet la primera vez (descarga el GeoJSON original y mapshaper vía npx).
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { geoConicConformal, geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const SRC_URL =
  "https://raw.githubusercontent.com/codeforgermany/click_that_hood/main/public/data/spain-communities.geojson";

const SLUG_BY_CODE = {
  "01": "andalucia",
  "02": "aragon",
  "03": "asturias",
  "04": "baleares",
  "05": "canarias",
  "06": "cantabria",
  "07": "castilla-y-leon",
  "08": "castilla-la-mancha",
  "09": "cataluna",
  "10": "comunidad-valenciana",
  "11": "extremadura",
  "12": "galicia",
  "13": "madrid",
  "14": "murcia",
  "15": "navarra",
  "16": "pais-vasco",
  "17": "la-rioja",
  "18": "ceuta",
  "19": "melilla",
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cortefp-map-"));
const normalizedPath = path.join(tmp, "normalized.geojson");
const topoPath = path.join(tmp, "spain-ccaa.topo.json");

console.log("→ Descargando geometría original…");
const raw = await fetch(SRC_URL).then((r) => {
  if (!r.ok) throw new Error(`No se pudo descargar el GeoJSON (${r.status})`);
  return r.json();
});

const geojson = {
  type: "FeatureCollection",
  features: raw.features.map((f) => {
    const code = String(f.properties.cod_ccaa).padStart(2, "0");
    const id = SLUG_BY_CODE[code];
    if (!id) throw new Error(`Código de comunidad desconocido: ${code}`);
    return { type: "Feature", properties: { id }, geometry: f.geometry };
  }),
};
if (geojson.features.length !== 19) {
  throw new Error(`Se esperaban 19 territorios y llegaron ${geojson.features.length}`);
}
fs.writeFileSync(normalizedPath, JSON.stringify(geojson));

console.log("→ Simplificando y cuantizando TopoJSON con mapshaper…");
execSync(
  `npx --yes mapshaper "${normalizedPath}" -simplify 10% keep-shapes -o "${topoPath}" format=topojson quantization=100000`,
  { stdio: "pipe" },
);

const topology = JSON.parse(fs.readFileSync(topoPath, "utf8"));
const objectKey = Object.keys(topology.objects)[0];
topology.objects = { ccaa: topology.objects[objectKey] };
fs.writeFileSync(
  path.join(root, "src/data/spain-ccaa.topo.json"),
  JSON.stringify(topology),
);

console.log("→ Generando siluetas SVG por comunidad…");
const fc = feature(topology, topology.objects.ccaa);
const silhouettes = {};
for (const f of fc.features) {
  const id = f.properties.id;
  const isCanarias = id === "canarias";
  const projection = isCanarias
    ? geoMercator().fitExtent(
        [
          [14, 14],
          [242, 166],
        ],
        f,
      )
    : geoConicConformal()
        .parallels([39, 42])
        .rotate([-3.5, 0])
        .fitExtent(
          [
            [16, 14],
            [240, 166],
          ],
          f,
        );
  const d = geoPath(projection)(f);
  if (!d) throw new Error(`Silueta vacía para ${id}`);
  silhouettes[id] = { viewBox: "0 0 256 180", path: d };
}

fs.writeFileSync(
  path.join(root, "src/data/ccaa-siluetas.json"),
  JSON.stringify(silhouettes),
);
fs.rmSync(tmp, { recursive: true, force: true });
console.log("✓ Mapa y siluetas generados en src/data/");
