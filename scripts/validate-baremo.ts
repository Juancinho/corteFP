#!/usr/bin/env tsx
/**
 * Valida las reglas de baremo de `data/baremo/<curso>/<comunidad>.json`.
 * Uso: npm run data:validate:baremo
 */
import fs from "node:fs";
import path from "node:path";

import { COMUNIDAD_IDS } from "../src/types/fp-base";
import { ReglaBaremoSchema } from "../src/types/baremo";

const BASE = path.join(process.cwd(), "data", "baremo");

function main() {
  if (!fs.existsSync(BASE)) {
    console.error("No existe data/baremo/");
    process.exit(1);
  }

  const cursos = fs
    .readdirSync(BASE, { withFileTypes: true })
    .filter((entrada) => entrada.isDirectory() && /^\d{4}-\d{4}$/.test(entrada.name))
    .map((entrada) => entrada.name)
    .sort();

  let errores = 0;
  let archivos = 0;

  for (const curso of cursos) {
    const dir = path.join(BASE, curso);
    for (const archivo of fs.readdirSync(dir).filter((nombre) => nombre.endsWith(".json"))) {
      archivos += 1;
      const ruta = path.join(dir, archivo);
      const comunidadEsperada = archivo.replace(/\.json$/, "");
      try {
        const json: unknown = JSON.parse(fs.readFileSync(ruta, "utf8"));
        const resultado = ReglaBaremoSchema.safeParse(json);
        if (!resultado.success) {
          errores += 1;
          console.error(`✗ ${curso}/${archivo}`);
          for (const issue of resultado.error.issues) {
            console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
          }
          continue;
        }
        const regla = resultado.data;
        if (!(COMUNIDAD_IDS as readonly string[]).includes(comunidadEsperada)) {
          errores += 1;
          console.error(`✗ ${curso}/${archivo}: comunidad desconocida`);
          continue;
        }
        if (regla.comunidadId !== comunidadEsperada || regla.curso !== curso) {
          errores += 1;
          console.error(`✗ ${curso}/${archivo}: comunidad o curso no coinciden con la carpeta`);
          continue;
        }
        console.log(`✓ ${curso}/${archivo} (${regla.estado}, ${regla.fechaVerificacion})`);
      } catch (error) {
        errores += 1;
        console.error(`✗ ${curso}/${archivo}: ${(error as Error).message}`);
      }
    }
  }

  console.log(`\n${archivos - errores}/${archivos} reglas válidas.`);
  if (errores > 0) process.exit(1);
}

main();
