#!/usr/bin/env tsx
/**
 * Valida los históricos sidecar de `data/historico/*.json` con Zod y comprueba
 * cuántas series enlazan con registros actuales de su comunidad.
 *
 *   npm run data:validate:historico
 */
import fs from "node:fs";
import path from "node:path";

import { esComunidadId } from "../src/data/ccaa-metadata";
import { getRegistrosComunidad } from "../src/data/repository";
import { analizarHistorico, resolverHistorico } from "../src/lib/historico";
import {
  DatasetHistoricoSchema,
  type DatasetHistorico,
} from "../src/types/fp";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIR = path.join(ROOT, "data", "historico");

function main() {
  if (!fs.existsSync(DIR)) {
    console.log("No existe data/historico: nada que validar.");
    return;
  }
  const archivos = fs.readdirSync(DIR).filter((nombre) => nombre.endsWith(".json")).sort();
  if (archivos.length === 0) {
    console.log("data/historico está vacío: nada que validar.");
    return;
  }

  let errores = 0;
  let totalSeries = 0;
  let totalPuntos = 0;

  for (const archivo of archivos) {
    const slug = archivo.replace(/\.json$/, "");
    const ruta = path.join(DIR, archivo);
    if (!esComunidadId(slug)) {
      console.error(`✗ ${archivo}: «${slug}» no es un id de comunidad válido`);
      errores += 1;
      continue;
    }
    let json: unknown;
    try {
      json = JSON.parse(fs.readFileSync(ruta, "utf8"));
    } catch (error) {
      console.error(`✗ ${archivo}: JSON inválido (${(error as Error).message})`);
      errores += 1;
      continue;
    }
    const resultado = DatasetHistoricoSchema.safeParse(json);
    if (!resultado.success) {
      console.error(`✗ ${archivo}: no cumple el esquema`);
      for (const issue of resultado.error.issues) {
        console.error(`  - ${issue.path.join(".") || "(raíz)"}: ${issue.message}`);
      }
      errores += 1;
      continue;
    }
    const dataset: DatasetHistorico = resultado.data;
    if (dataset.comunidadId !== slug) {
      console.error(
        `✗ ${archivo}: comunidadId «${dataset.comunidadId}» no coincide con el nombre del archivo`,
      );
      errores += 1;
      continue;
    }

    const registros = getRegistrosComunidad(slug);
    let enlazadas = 0;
    let conTendencia = 0;
    for (const serie of dataset.series) {
      const analisis = analizarHistorico(serie.puntos, 10);
      if (analisis.minimoParaTendencia) conTendencia += 1;
      const coincide = registros.some((registro) => {
        const resuelto = resolverHistorico(registro, dataset);
        return resuelto?.id === serie.id;
      });
      if (coincide) enlazadas += 1;
    }

    totalSeries += dataset.series.length;
    totalPuntos += dataset.series.reduce((suma, serie) => suma + serie.puntos.length, 0);
    console.log(
      `${dataset.isSampleData ? "⚠" : "✓"} ${archivo}: ${dataset.series.length} series, ${dataset.series.reduce(
        (suma, serie) => suma + serie.puntos.length,
        0,
      )} puntos, ${enlazadas}/${dataset.series.length} series enlazan con registros actuales, ${conTendencia} con 3+ cursos consecutivos${
        dataset.isSampleData ? " (DATOS DE EJEMPLO, no oficiales)" : ""
      }`,
    );
    if (enlazadas < dataset.series.length) {
      console.warn(
        `  Aviso: ${dataset.series.length - enlazadas} serie(s) no coinciden con ninguna oferta actual de ${slug}; revisa códigos o nombres.`,
      );
    }
  }

  console.log(
    `\nHistórico: ${archivos.length} archivo(s), ${totalSeries} series, ${totalPuntos} puntos, ${errores} error(es).`,
  );
  if (errores > 0) process.exitCode = 1;
}

main();
