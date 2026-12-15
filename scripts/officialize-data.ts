/**
 * Actualiza la referencia de fuente de cada dataset de comunidad para que
 * apunte a la web oficial de su administración educativa (admisión / notas de
 * corte), conservando en `origenCompilacion` la trazabilidad de la recopilación
 * inicial a partir de fuentes públicas compiladas.
 *
 * Uso:
 *   npm run data:officialize
 */
import fs from "node:fs";
import path from "node:path";

import { getCcaaMeta } from "../src/data/ccaa-metadata";
import { DatasetComunidadSchema, type DatasetComunidad } from "../src/types/fp";

const DATA_DIR = path.join(process.cwd(), "data", "ccaa");
const FUENTE_RECOPILACION = {
  nombre: "Educaweb · Notas de corte de Formación Profesional (recopilación pública inicial)",
  url: "https://www.educaweb.com/notas-corte/",
};

function leerJson(ruta: string): unknown {
  return JSON.parse(fs.readFileSync(ruta, "utf8"));
}

function main() {
  const archivos = fs
    .readdirSync(DATA_DIR)
    .filter((nombre) => nombre.endsWith(".json"))
    .sort();

  let actualizados = 0;
  let registros = 0;

  for (const archivo of archivos) {
    const ruta = path.join(DATA_DIR, archivo);
    const bruto = leerJson(ruta) as Record<string, unknown>;
    const parsed = DatasetComunidadSchema.safeParse(bruto);
    if (!parsed.success) {
      console.error(`[officialize] ${archivo} no es válido; ejecuta antes npm run data:validate:all`);
      process.exitCode = 1;
      continue;
    }

    const dataset = parsed.data;
    // Si ya existe un origenCompilacion, no lo pisamos al volver a ejecutar.
    const existente = (bruto as { origenCompilacion?: DatasetComunidad["origenCompilacion"] })
      .origenCompilacion;
    const origenCompilacion =
      existente ??
      {
        nombre: FUENTE_RECOPILACION.nombre,
        url: FUENTE_RECOPILACION.url,
        fechaRecopilacion: dataset.fechaImportacion ?? "2026-12-14",
      };

    const meta = getCcaaMeta(dataset.comunidadId);
    if (!meta) {
      console.error(`[officialize] Sin metadatos para ${dataset.comunidadId}`);
      process.exitCode = 1;
      continue;
    }

    const fecha = dataset.fechaImportacion ?? "2026-12-14";
    const fuenteGeneral = {
      nombre: meta.portalAdmision.nombre,
      url: meta.portalAdmision.url,
      fechaActualizacion: existente?.fechaRecopilacion ?? fecha,
    };

    const hostAdmision = new URL(meta.portalAdmision.url).hostname;
    const esDocumentoOficialEspecifico = (url: string) => {
      try {
        const parsed = new URL(url);
        return (
          parsed.protocol === "https:" &&
          parsed.hostname === hostAdmision &&
          parsed.href !== meta.portalAdmision.url
        );
      } catch {
        return false;
      }
    };

    const actualizado = {
      ...dataset,
      fuenteGeneral,
      origenCompilacion,
      registros: dataset.registros.map((registro) => {
        // Las notas incorporadas de documentos oficiales concretos (Excel/PDF de
        // Aragón, Madrid o Castilla-La Mancha) conservan su enlace de origen.
        if (meta.notasPublicas && esDocumentoOficialEspecifico(registro.admision.fuente.url)) {
          return registro;
        }
        return {
          ...registro,
          admision: {
            ...registro.admision,
            fuente: meta.notasPublicas
              ? { ...fuenteGeneral }
              : {
                  nombre: meta.portalOficial.nombre,
                  url: meta.portalOficial.url,
                  fechaActualizacion: fuenteGeneral.fechaActualizacion,
                },
          },
        };
      }),
    };

    fs.writeFileSync(ruta, `${JSON.stringify(actualizado, null, 2)}\n`, "utf8");
    actualizados += 1;
    registros += actualizado.registros.length;
    console.log(
      `[officialize] ${archivo}: ${actualizado.registros.length} registros → ${meta.portalAdmision.url}`,
    );
  }

  console.log(`\n[officialize] ${actualizados} archivos y ${registros} registros actualizados.`);
}

main();
