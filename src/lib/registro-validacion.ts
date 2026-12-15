import {
  COMUNIDAD_IDS,
  ESTADOS_ADMISION,
  FAMILIAS_PROFESIONALES,
  FECHA_ISO_REGEX,
  GRADOS,
  MODALIDADES,
  TITULARIDADES,
  TURNOS,
} from "@/types/fp-base";
import type { RegistroAdmision } from "@/types/fp";

/**
 * Validación ligera de los registros guardados en `localStorage` (comparador y
 * lista de preferencias). No usamos Zod en cliente para no incluir su esquema
 * (~120 KB) en el bundle: los registros proceden siempre de la propia app y
 * aquí solo se comprueba la forma y la coherencia básica.
 */
export function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

const COMUNIDADES = new Set<string>(COMUNIDAD_IDS);
const GRADOS_SET = new Set<string>(GRADOS);
const FAMILIAS_SET = new Set<string>(FAMILIAS_PROFESIONALES);
const MODALIDADES_SET = new Set<string>(MODALIDADES);
const TURNOS_SET = new Set<string>(TURNOS);
const TITULARIDADES_SET = new Set<string>(TITULARIDADES);
const ESTADOS_SET = new Set<string>(ESTADOS_ADMISION);

export function esRegistroAdmision(valor: unknown): valor is RegistroAdmision {
  if (!esObjeto(valor)) return false;
  const { centro, ciclo, admision } = valor;
  if (
    typeof valor.comunidadId !== "string" ||
    !COMUNIDADES.has(valor.comunidadId) ||
    typeof valor.provincia !== "string" ||
    typeof valor.localidad !== "string" ||
    !esObjeto(centro) ||
    typeof centro.nombre !== "string" ||
    typeof centro.codigoCentro !== "string" ||
    typeof centro.titularidad !== "string" ||
    !TITULARIDADES_SET.has(centro.titularidad) ||
    !esObjeto(ciclo) ||
    typeof ciclo.nombre !== "string" ||
    typeof ciclo.codigoCiclo !== "string" ||
    typeof ciclo.grado !== "string" ||
    !GRADOS_SET.has(ciclo.grado) ||
    typeof ciclo.familiaProfesional !== "string" ||
    !FAMILIAS_SET.has(ciclo.familiaProfesional) ||
    typeof ciclo.modalidad !== "string" ||
    !MODALIDADES_SET.has(ciclo.modalidad) ||
    typeof ciclo.turno !== "string" ||
    !TURNOS_SET.has(ciclo.turno) ||
    !esObjeto(admision) ||
    typeof admision.curso !== "string" ||
    typeof admision.adjudicacion !== "string" ||
    typeof admision.viaAcceso !== "string" ||
    typeof admision.estado !== "string" ||
    !ESTADOS_SET.has(admision.estado) ||
    typeof admision.escalaMaxima !== "number" ||
    !Number.isFinite(admision.escalaMaxima) ||
    admision.escalaMaxima < 1 ||
    admision.escalaMaxima > 100 ||
    !esObjeto(admision.fuente) ||
    typeof admision.fuente.nombre !== "string" ||
    typeof admision.fuente.url !== "string" ||
    typeof admision.fuente.fechaActualizacion !== "string" ||
    !FECHA_ISO_REGEX.test(admision.fuente.fechaActualizacion)
  ) {
    return false;
  }

  const nota = admision.notaCorte;
  if (nota !== null && (typeof nota !== "number" || !Number.isFinite(nota))) return false;

  if (admision.estado === "con_corte") {
    if (typeof nota !== "number" || nota < 0 || nota > admision.escalaMaxima) return false;
  } else if (nota !== null) {
    return false;
  }

  if (admision.historico !== undefined) {
    if (!Array.isArray(admision.historico)) return false;
    for (const punto of admision.historico) {
      if (
        !esObjeto(punto) ||
        typeof punto.curso !== "string" ||
        (punto.notaCorte !== null &&
          (typeof punto.notaCorte !== "number" || !Number.isFinite(punto.notaCorte)))
      ) {
        return false;
      }
    }
  }

  return true;
}
