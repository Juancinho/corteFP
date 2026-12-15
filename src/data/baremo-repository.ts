import fs from "node:fs";
import path from "node:path";

import { CURSO_BAREMO_ACTUAL, type ReglaBaremo } from "@/types/baremo-base";
import { ReglaBaremoSchema } from "@/types/baremo";
import { COMUNIDAD_IDS } from "@/types/fp-base";
import { getCcaaMeta } from "@/data/ccaa-metadata";

const BAREMO_DIR = path.join(process.cwd(), "data", "baremo");

const cacheReglas = new Map<string, ReglaBaremo | null>();
const cacheListas = new Map<string, ReglaBaremo[]>();

/** Cursos disponibles en `data/baremo/` (orden descendente). */
export function getCursosBaremo(): string[] {
  if (!fs.existsSync(BAREMO_DIR)) return [];
  return fs
    .readdirSync(BAREMO_DIR, { withFileTypes: true })
    .filter((entrada) => entrada.isDirectory() && /^\d{4}-\d{4}$/.test(entrada.name))
    .map((entrada) => entrada.name)
    .sort()
    .reverse();
}

export function getCursoBaremoPorDefecto(): string {
  return getCursosBaremo()[0] ?? CURSO_BAREMO_ACTUAL;
}

function leerRegla(comunidadId: string, curso: string): ReglaBaremo | null {
  const clave = `${curso}/${comunidadId}`;
  if (cacheReglas.has(clave)) return cacheReglas.get(clave) ?? null;

  const ruta = path.join(BAREMO_DIR, curso, `${comunidadId}.json`);
  if (!fs.existsSync(ruta)) {
    cacheReglas.set(clave, null);
    return null;
  }

  try {
    const json: unknown = JSON.parse(fs.readFileSync(ruta, "utf8"));
    const resultado = ReglaBaremoSchema.safeParse(json);
    if (!resultado.success) {
      console.error(
        `[baremo] data/baremo/${curso}/${comunidadId}.json no es válido:\n- ${resultado.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("\n- ")}`,
      );
      cacheReglas.set(clave, null);
      return null;
    }
    if (resultado.data.curso !== curso || resultado.data.comunidadId !== comunidadId) {
      console.error(
        `[baremo] data/baremo/${curso}/${comunidadId}.json declara curso o comunidad incoherentes`,
      );
      cacheReglas.set(clave, null);
      return null;
    }
    cacheReglas.set(clave, resultado.data);
    return resultado.data;
  } catch (error) {
    console.error(`[baremo] No se pudo leer ${ruta}: ${(error as Error).message}`);
    cacheReglas.set(clave, null);
    return null;
  }
}

/** Todas las reglas válidas de un curso, en el orden de COMUNIDAD_IDS. */
export function getReglasBaremo(curso: string = getCursoBaremoPorDefecto()): ReglaBaremo[] {
  if (cacheListas.has(curso)) return cacheListas.get(curso) ?? [];
  const reglas = COMUNIDAD_IDS.map((id) => leerRegla(id, curso)).filter(
    (regla): regla is ReglaBaremo => regla !== null,
  );
  cacheListas.set(curso, reglas);
  return reglas;
}

export function getReglaBaremo(
  comunidadId: string,
  curso: string = getCursoBaremoPorDefecto(),
): ReglaBaremo | null {
  if (!(COMUNIDAD_IDS as readonly string[]).includes(comunidadId)) return null;
  return leerRegla(comunidadId, curso);
}

export function getComunidadesConBaremo(
  curso: string = getCursoBaremoPorDefecto(),
): { id: string; nombre: string; regla: ReglaBaremo }[] {
  return getReglasBaremo(curso).flatMap((regla) => {
    const meta = getCcaaMeta(regla.comunidadId);
    return meta ? [{ id: regla.comunidadId, nombre: meta.nombre, regla }] : [];
  });
}

/** Comunidades sin regla publicada todavía, con el motivo honesto que se muestra en el índice. */
export const COMUNIDADES_BAREMO_PENDIENTES: Record<string, string> = {
  andalucia:
    "Baremo por cupos y prioridades con nota media sobre 10: pendiente de verificar y modelar las prioridades de la convocatoria 2026-2027.",
  aragon:
    "Baremo por ordenación sucesiva (expediente, año de finalización y sorteo) sobre 10: pendiente de modelar.",
  asturias:
    "Sin listado público de notas de corte y con baremo propio de residencia y prioridades: pendiente de verificar la convocatoria 2026-2027.",
  baleares:
    "Ordenación por vías y prioridades con nota media sobre 10: pendiente de verificar y modelar.",
  canarias:
    "Ordenación por cupos y prioridades con nota media sobre 10: pendiente de verificar la convocatoria 2026-2027.",
  cantabria:
    "Ordenación por cupos y prioridades con nota media sobre 10: pendiente de verificar la convocatoria 2026-2027.",
  "comunidad-valenciana":
    "Ordenación por cupos y prioridades con nota media sobre 10: pendiente de modelar los cupos y prioridades de la Orden 10/2024.",
  extremadura:
    "Su convocatoria 2026-2027 suma hasta 9 puntos por años de finalización (escala hasta 19) y no es un baremo sobre 10; pendiente de modelar.",
  galicia:
    "Ordenación por grupos y prioridades con nota media sobre 10: pendiente de verificar y modelar.",
  murcia:
    "Ordenación por vías, subgrupos prioritarios y nota media sobre 10: pendiente de modelar los anexos de prioridades.",
  navarra:
    "Baremo compuesto por dígitos de prioridad y nota de acceso sobre 10: pendiente de verificar y modelar.",
  "pais-vasco":
    "Sin listado público de notas de corte y con prioridades por modalidad y expediente: pendiente de verificar la convocatoria 2026-2027.",
};
