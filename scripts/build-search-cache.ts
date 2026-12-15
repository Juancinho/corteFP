#!/usr/bin/env tsx
/**
 * Precalcula el índice y las sugerencias del buscador global en `data/`.
 * Se ejecuta en `prebuild` para que `/api/busqueda` responda en milisegundos
 * desde el primer arranque (sin cargar y validar los 16 JSON en cada cold start).
 *
 *   tsx scripts/build-search-cache.ts
 */
import fs from "node:fs";
import path from "node:path";

import { getSearchIndex, getSugerenciasBusqueda } from "../src/data/repository";

const DATA_DIR = path.join(process.cwd(), "data");
const inicio = performance.now();
const indice = getSearchIndex();
const sugerencias = getSugerenciasBusqueda();

fs.writeFileSync(path.join(DATA_DIR, "busqueda-indice.json"), JSON.stringify(indice), "utf8");
fs.writeFileSync(
  path.join(DATA_DIR, "busqueda-sugerencias.json"),
  JSON.stringify(sugerencias),
  "utf8",
);

console.log(
  `[búsqueda] índice con ${indice.length} destinos y ${sugerencias.items.length} sugerencias generado en ${Math.round(performance.now() - inicio)} ms`,
);
