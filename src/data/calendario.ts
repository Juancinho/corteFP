import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

import { CCAA_METADATA, getCcaaMeta } from "@/data/ccaa-metadata";
import {
  ArchivoCalendarioCcaaSchema,
  type ArchivoCalendario,
  type ArchivoCalendarioCcaa,
  type CalendarioComunidad,
  type ResumenCalendario,
} from "@/types/calendario";
import type { ComunidadId } from "@/types/fp";

const DIRECTORIO_CALENDARIO = path.join(process.cwd(), "data", "calendario");

const cacheArchivos = new Map<ComunidadId, ArchivoCalendario<ArchivoCalendarioCcaa>>();
const cacheVistas = new Map<ComunidadId, CalendarioComunidad>();

function formatearErroresZod(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const ruta = issue.path.length > 0 ? issue.path.join(".") : "(raíz)";
    return `${ruta}: ${issue.message}`;
  });
}

function leerCalendarioSinCache(id: ComunidadId): ArchivoCalendario<ArchivoCalendarioCcaa> {
  const ruta = path.join(DIRECTORIO_CALENDARIO, `${id}.json`);
  if (!fs.existsSync(ruta)) return { estado: "inexistente" };

  let json: unknown;
  try {
    json = JSON.parse(fs.readFileSync(ruta, "utf8"));
  } catch (error) {
    return {
      estado: "invalido",
      errores: [`No se pudo leer el JSON: ${(error as Error).message}`],
    };
  }

  const resultado = ArchivoCalendarioCcaaSchema.safeParse(json);
  if (!resultado.success) {
    return { estado: "invalido", errores: formatearErroresZod(resultado.error) };
  }

  if (resultado.data.comunidadId !== id) {
    return {
      estado: "invalido",
      errores: [
        `comunidadId: el archivo declara «${resultado.data.comunidadId}» y debería ser «${id}»`,
      ],
    };
  }

  return { estado: "ok", data: resultado.data };
}

/** Lee y valida `data/calendario/<slug>.json`. El resultado se memoriza por proceso. */
export function leerCalendarioComunidad(id: ComunidadId): ArchivoCalendario<ArchivoCalendarioCcaa> {
  const enCache = cacheArchivos.get(id);
  if (enCache) return enCache;

  const resultado = leerCalendarioSinCache(id);
  if (resultado.estado === "invalido") {
    console.error(
      `[calendario] data/calendario/${id}.json no es válido:\n- ${resultado.errores.join("\n- ")}`,
    );
  }
  cacheArchivos.set(id, resultado);
  return resultado;
}

/**
 * Vista de calendario de una comunidad. Si no hay archivo o es inválido,
 * devuelve una vista honesta sin cursos para mostrar el estado vacío.
 */
export function getCalendarioComunidad(id: ComunidadId): CalendarioComunidad {
  const enCache = cacheVistas.get(id);
  if (enCache) return enCache;

  const meta = getCcaaMeta(id);
  if (!meta) throw new Error(`Comunidad desconocida: ${id}`);

  const archivo = leerCalendarioComunidad(id);
  const cursos =
    archivo.estado === "ok"
      ? [...archivo.data.cursos].sort((a, b) => b.curso.localeCompare(a.curso, "es"))
      : [];

  const vista: CalendarioComunidad = {
    id: meta.id,
    nombre: meta.nombre,
    color: meta.color,
    portalAdmision: { ...meta.portalAdmision },
    tieneCalendario: archivo.estado === "ok",
    cursos,
  };
  cacheVistas.set(id, vista);
  return vista;
}

export function getCalendariosComunidades(): CalendarioComunidad[] {
  return CCAA_METADATA.map((meta) => getCalendarioComunidad(meta.id));
}

export function getResumenCalendario(): ResumenCalendario {
  const vistas = getCalendariosComunidades();
  let conCalendario = 0;
  let conPendiente = 0;
  let fasesVerificadas = 0;
  let ultimaVerificacion: string | null = null;

  for (const vista of vistas) {
    const verificados = vista.cursos.filter((c) => c.estadoVerificacion === "verificado");
    if (verificados.length > 0) conCalendario += 1;
    if (vista.cursos.some((c) => c.estadoVerificacion === "pendiente_publicacion_oficial")) {
      conPendiente += 1;
    }
    for (const curso of vista.cursos) {
      fasesVerificadas += curso.fases.length;
      const fechas = [curso.fuente.fechaVerificacion, ...curso.fases.map((f) => f.fuente?.fechaVerificacion ?? "")].filter(Boolean);
      for (const fecha of fechas) {
        if (!ultimaVerificacion || fecha > ultimaVerificacion) ultimaVerificacion = fecha;
      }
    }
  }

  return {
    territorios: vistas.length,
    conCalendario,
    conPendiente,
    fasesVerificadas,
    ultimaVerificacion,
  };
}
