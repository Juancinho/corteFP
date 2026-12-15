#!/usr/bin/env tsx
/**
 * Valida los archivos de `data/calendario/*.json` con Zod y comprueba reglas
 * editoriales básicas (fuente oficial https, coherencia de comunidad,
 * fechas de verificación no futuras y sin fases en cursos pendientes).
 *
 * Uso:
 *   npm run calendar:validate
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

import { CCAA_METADATA, esComunidadId, getCcaaMeta } from "../src/data/ccaa-metadata";
import { ArchivoCalendarioCcaaSchema } from "../src/types/calendario";

const DIRECTORIO = path.join(process.cwd(), "data", "calendario");

function formatearErrores(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const ruta = issue.path.length > 0 ? issue.path.join(".") : "(raíz)";
    return `${ruta}: ${issue.message}`;
  });
}

function main() {
  const hoy = new Date().toISOString().slice(0, 10);
  const archivos = fs.existsSync(DIRECTORIO)
    ? fs.readdirSync(DIRECTORIO).filter((nombre) => nombre.endsWith(".json")).sort()
    : [];
  let erroresTotales = 0;
  let fasesTotales = 0;
  const comunidadesConArchivo = new Set<string>();

  if (archivos.length === 0) {
    console.error("[calendario] No hay archivos en data/calendario/.");
    process.exitCode = 1;
    return;
  }

  for (const archivo of archivos) {
    const ruta = path.join(DIRECTORIO, archivo);
    const idEsperado = archivo.replace(/\.json$/, "");
    const errores: string[] = [];

    if (!esComunidadId(idEsperado)) {
      errores.push(`El nombre de archivo «${archivo}» no corresponde a un slug de comunidad válido.`);
    }

    let bruto: unknown;
    try {
      bruto = JSON.parse(fs.readFileSync(ruta, "utf8"));
    } catch (error) {
      errores.push(`JSON ilegible: ${(error as Error).message}`);
      console.error(`\n[calendario] ${archivo}:\n- ${errores.join("\n- ")}`);
      erroresTotales += errores.length;
      continue;
    }

    const parsed = ArchivoCalendarioCcaaSchema.safeParse(bruto);
    if (!parsed.success) {
      errores.push(...formatearErrores(parsed.error));
    } else {
      const data = parsed.data;
      if (data.comunidadId !== idEsperado) {
        errores.push(
          `comunidadId «${data.comunidadId}» no coincide con el nombre del archivo «${idEsperado}»`,
        );
      }
      const meta = getCcaaMeta(data.comunidadId);
      const hostPortal = meta ? new URL(meta.portalAdmision.url).hostname : null;

      for (const curso of data.cursos) {
        fasesTotales += curso.fases.length;
        if (curso.fuente.fechaVerificacion > hoy) {
          errores.push(`${curso.curso}: la fecha de verificación es futura (${curso.fuente.fechaVerificacion})`);
        }
        for (const [etiqueta, url] of [
          ["fuente.url", curso.fuente.url],
          ["fuente.documentoUrl", curso.fuente.documentoUrl],
        ] as const) {
          if (!url) continue;
          const host = new URL(url).hostname;
          if (hostPortal && host !== hostPortal) {
            console.warn(
              `[calendario] aviso ${archivo} ${curso.curso} ${etiqueta}: host ${host} distinto del portal de admisión (${hostPortal}). Revisa que sea un dominio oficial.`,
            );
          }
        }
        for (const fase of curso.fases) {
          if (fase.fuente && fase.fuente.fechaVerificacion > hoy) {
            errores.push(`${curso.curso}/${fase.id}: la fecha de verificación es futura`);
          }
        }
      }
      comunidadesConArchivo.add(data.comunidadId);
    }

    if (errores.length > 0) {
      erroresTotales += errores.length;
      console.error(`\n[calendario] ${archivo}:`);
      for (const error of errores) console.error(`- ${error}`);
    } else {
      const data = parsed.data!;
      const cursos = data.cursos
        .map((curso) => `${curso.curso} (${curso.estadoVerificacion}, ${curso.fases.length} fases)`)
        .join("; ");
      console.log(`[calendario] ${archivo}: OK · ${cursos}`);
    }
  }

  const sinArchivo = CCAA_METADATA.filter((meta) => !comunidadesConArchivo.has(meta.id));
  console.log(
    `\n[calendario] ${archivos.length} archivos, ${comunidadesConArchivo.size} comunidades con calendario, ${fasesTotales} fases verificadas.`,
  );
  console.log(
    `[calendario] Sin archivo todavía (${sinArchivo.length}): ${sinArchivo.map((m) => m.id).join(", ")}.`,
  );

  if (erroresTotales > 0) {
    console.error(`\n[calendario] ${erroresTotales} error(es) encontrados.`);
    process.exitCode = 1;
  }
}

main();
