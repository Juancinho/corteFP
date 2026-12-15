#!/usr/bin/env tsx
/**
 * Precalcula el índice de «Centros cerca de mí» en `data/cerca-indice.json`:
 * centros con su ubicación (del catálogo `data/centros-geo.json`) y ofertas
 * agrupadas por ciclo/modalidad/turno/curso. Se ejecuta en `prebuild` para que
 * `/api/cerca` responda rápido desde el primer arranque sin cargar y validar
 * los 16 JSON de notas en cada cold start.
 *
 *   tsx scripts/build-nearby-cache.ts
 */
import fs from "node:fs";
import path from "node:path";

import { construirIndiceCercaActual } from "../src/data/cerca-repository";

const inicio = performance.now();
const indice = construirIndiceCercaActual();
const destino = path.join(process.cwd(), "data", "cerca-indice.json");
fs.writeFileSync(destino, JSON.stringify(indice), "utf8");

const { cobertura } = indice;
console.log(
  `[cerca] índice con ${cobertura.centros} centros (${cobertura.exactos} exactos, ${cobertura.municipio} municipio, ${cobertura.entidad} entidad, ${cobertura.sinUbicacion} sin ubicación) y ${indice.centros.reduce((t, c) => t + c.of.length, 0)} ofertas agrupadas generado en ${Math.round(performance.now() - inicio)} ms`,
);
