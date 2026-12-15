import { getCcaaMeta } from "@/data/ccaa-metadata";
import {
  buildRegistroId,
  compararNotaConUsuario,
  normalizarTexto,
  ordenAdjudicacion,
} from "@/lib/fp-utils";
import { esObjeto, esRegistroAdmision } from "@/lib/registro-validacion";
import type {
  ComparacionNota,
  RegistroAdmision,
  RegistroFP,
} from "@/types/fp";
import type {
  ListaGuardada,
  ListaLeida,
  PreferenciaItem,
  ResultadoDecodificacionUrl,
} from "@/types/lista";

export const MAX_LISTA = 20;
export const MAX_CLAVES_URL = 20;
export const LISTA_VERSION = 1 as const;
export const LISTA_STORAGE_KEY = "cortefp-lista-v1";
export const CLAVE_PREFERENCIA_PREFIJO = "p-";
export const CLAVE_PREFERENCIA_REGEX = /^p-[0-9a-z]{14}$/;
const CLAVE_NOTA_REGEX = /^(10|[a-z-]+:\d{1,3})$/;
const FECHA_ISO_CORTA = /^\d{4}-\d{2}-\d{2}$/;

/** Ayuda genérica por escala (la específica por comunidad tiene prioridad). */
export const ESCALA_AYUDA: Record<number, string> = {
  10: "Escala general sobre 10: nota media o de acceso; cada comunidad aplica después sus cupos, prioridades y desempates.",
  16: "Baremo sobre 16: Madrid Grado Básico o Castilla y León Grado Medio (son baremos distintos; cada comunidad usa el suyo).",
  17: "Baremo sobre 17: Cataluña Grado Superior (la nota se multiplica por 1,7 si la modalidad o familia es preferente).",
  22: "Baremo sobre 22: Ceuta y Melilla o Cursos de Especialización de Castilla-La Mancha (son baremos distintos; cada comunidad usa el suyo).",
  26: "Baremo sobre 26: Castilla y León Grado Superior (nota media más méritos).",
  28: "Baremo sobre 28: Madrid Grado Medio y Grado Superior (nota media más méritos; máximo 28 solo en ciclos bilingües con C2).",
  70: "Baremo sobre 70: La Rioja Grado Superior (hasta 60 por año de finalización o vía + hasta 10 de nota media).",
  80: "Baremo sobre 80: La Rioja Grado Medio (hasta 70 por año de finalización o vía + hasta 10 de nota media).",
  90: "Baremo sobre 90: La Rioja Grado Básico (bloque único de 80 a 10 por edad, curso de ESO y centro + hasta 10 de nota media).",
};

/** Ayuda breve por comunidad y escala, alineada con data/baremo y ccaa-metadata. */
const ESCALA_AYUDA_COMUNIDAD: Record<string, string> = {
  "madrid:16":
    "Baremo de Madrid para Grado Básico (máximo 16): 10 si se cursó 3.º de ESO o 5 si fue 2.º, más hasta 6 por edad. No usa nota media.",
  "madrid:28":
    "Baremo de Madrid para Grado Medio y Superior (máximo 28): nota media (hasta 10) + año de titulación (5/4/2) + Madrid o empadronamiento (5) + vinculación (hasta 3) + idioma en ciclos bilingües (hasta 5). Solo llega a 28 con C2; sin bilingüe el máximo es 23.",
  "cataluna:17":
    "Baremo de Cataluña para Grado Superior (máximo 17): la nota media se multiplica por 1,7 si la modalidad de Bachillerato o la familia del Grado Medio es preferente.",
  "castilla-y-leon:16":
    "Baremo de Castilla y León para Grado Medio (máximo 16): nota media (hasta 10) + familia numerosa (2) + preferencia del Grado Básico (2, solo Técnico Básico) + título en Castilla y León (2) o provincia limítrofe (1).",
  "castilla-y-leon:26":
    "Baremo de Castilla y León para Grado Superior (máximo 26): nota media (hasta 10) + modalidad prioritaria (5) + materia prioritaria (2) + Grado Medio de la misma opción (5) + familia numerosa (2) + título en Castilla y León (2) o provincia limítrofe (1).",
  "castilla-la-mancha:22":
    "Baremo de Castilla-La Mancha para Cursos de Especialización (máximo 22): nota media (hasta 10) + 12 si el título se obtuvo en Castilla-La Mancha o 2 si fue fuera.",
  "ceuta:22":
    "Baremo del Ministerio en Ceuta (máximo 22): nota media (hasta 10) + 5 si el título es de 2024, 2025 o 2026 (3 si es de 2023 o antes) + 5 por título en la ciudad o empadronamiento + 2 por vinculación.",
  "melilla:22":
    "Baremo del Ministerio en Melilla (máximo 22): nota media (hasta 10) + 5 si el título es de 2024, 2025 o 2026 (3 si es de 2023 o antes) + 5 por título en la ciudad o empadronamiento + 2 por vinculación.",
  "la-rioja:70":
    "Baremo de La Rioja para Grado Superior (máximo 70): hasta 60 según el año de finalización (60/50/40/30) o la vía de acceso, más hasta 10 de nota media.",
  "la-rioja:80":
    "Baremo de La Rioja para Grado Medio (máximo 80): hasta 70 según el año de finalización (70/60/50/40) o la vía de acceso, más hasta 10 de nota media.",
  "la-rioja:90":
    "Baremo de La Rioja para Grado Básico (máximo 90): un bloque único de 80 a 10 según edad, curso de ESO (3.º o 2.º) y centro de origen (La Rioja u otra comunidad), más hasta 10 de nota media.",
};

export function getAyudaEscala(escala: number, comunidadId?: string): string {
  if (comunidadId) {
    const especifica = ESCALA_AYUDA_COMUNIDAD[`${comunidadId}:${escala}`];
    if (especifica) return especifica;
  }
  return (
    ESCALA_AYUDA[escala] ??
    `La nota de corte se expresa sobre ${escala} según el baremo de esa comunidad.`
  );
}

/* ───────────────────────── Fechas ───────────────────────── */

/** Fecha local en formato AAAA-MM-DD (sin desplazamiento de zona horaria). */
export function hoyISO(fecha = new Date()): string {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/* ───────────────────────── Claves ───────────────────────── */

function fnv1a(texto: string, semilla: number, primo = 0x01000193): number {
  let hash = semilla;
  for (let i = 0; i < texto.length; i += 1) {
    hash ^= texto.charCodeAt(i);
    hash = Math.imul(hash, primo);
  }
  return hash >>> 0;
}

/**
 * Base normalizada de la preferencia: oferta + vía, SIN curso ni adjudicación.
 * Incluye el grado para desambiguar códigos de ciclo que pudieran repetirse.
 */
export function getBaseClavePreferencia(registro: RegistroAdmision): string {
  const { comunidadId, centro, ciclo, admision } = registro;
  return [
    comunidadId,
    centro.codigoCentro,
    ciclo.codigoCiclo,
    ciclo.grado,
    ciclo.modalidad,
    ciclo.turno,
    admision.viaAcceso,
  ]
    .map((parte) => normalizarTexto(parte))
    .join("|");
}

/**
 * Clave estable de una preferencia (64 bits en dos FNV-1a de 32 bits):
 * `p-` + 14 caracteres base 36. Estable entre cursos y adjudicaciones.
 */
export function getClavePreferencia(registro: RegistroAdmision): string {
  const base = getBaseClavePreferencia(registro);
  const h1 = fnv1a(base, 0x811c9dc5);
  const h2 = fnv1a(`#${base}`, 0x9e3779b9);
  return `${CLAVE_PREFERENCIA_PREFIJO}${h1.toString(36).padStart(7, "0")}${h2
    .toString(36)
    .padStart(7, "0")}`;
}

/** Clave de la nota del usuario: común sobre 10 o por comunidad + escala. */
export function getClaveNota(
  registro: Pick<RegistroFP, "comunidadId" | "admision">,
): string {
  const { comunidadId, admision } = registro;
  return admision.escalaMaxima === 10 ? "10" : `${comunidadId}:${admision.escalaMaxima}`;
}

export function getEscalaDeClaveNota(clave: string): number | null {
  if (!CLAVE_NOTA_REGEX.test(clave)) return null;
  if (clave === "10") return 10;
  const escala = Number(clave.slice(clave.lastIndexOf(":") + 1));
  return Number.isInteger(escala) && escala >= 1 && escala <= 100 ? escala : null;
}

export interface EtiquetaNota {
  clave: string;
  escala: number;
  /** Comunidad del baremo; ausente en la escala común sobre 10. */
  comunidadId?: string;
  /** p. ej. "Sobre 10" o "Madrid · sobre 28". */
  etiqueta: string;
  ayuda: string;
}

export function getEtiquetaClaveNota(clave: string): EtiquetaNota | null {
  const escala = getEscalaDeClaveNota(clave);
  if (escala === null) return null;
  if (clave === "10") {
    return { clave, escala, etiqueta: "Sobre 10", ayuda: getAyudaEscala(10) };
  }
  const comunidadId = clave.slice(0, clave.lastIndexOf(":"));
  const meta = getCcaaMeta(comunidadId);
  return {
    clave,
    escala,
    comunidadId,
    etiqueta: `${meta?.nombre ?? comunidadId} · sobre ${escala}`,
    ayuda: getAyudaEscala(escala, comunidadId),
  };
}

/* ───────────────────────── Preferencias ───────────────────────── */

export function crearPreferencia(
  registro: RegistroFP,
  comunidadNombre: string,
  capturadoEl: string = hoyISO(),
): PreferenciaItem {
  const meta = getCcaaMeta(registro.comunidadId);
  const id = buildRegistroId(registro);
  return {
    clave: getClavePreferencia(registro),
    id,
    comunidadId: registro.comunidadId,
    comunidadNombre: meta?.nombre ?? comunidadNombre,
    registro: { ...registro, id },
    capturadoEl: FECHA_ISO_CORTA.test(capturadoEl) ? capturadoEl : hoyISO(),
  };
}

export type ResultadoAgregar =
  | { estado: "anadida"; items: PreferenciaItem[] }
  | { estado: "actualizada"; items: PreferenciaItem[] }
  | { estado: "llena"; items: PreferenciaItem[] };

/** Añade al final; si la clave ya existe actualiza la instantánea en su posición. */
export function agregarPreferencia(
  items: PreferenciaItem[],
  nueva: PreferenciaItem,
  max: number = MAX_LISTA,
): ResultadoAgregar {
  const indice = items.findIndex((item) => item.clave === nueva.clave);
  if (indice >= 0) {
    const copia = [...items];
    copia[indice] = nueva;
    return { estado: "actualizada", items: copia };
  }
  if (items.length >= max) return { estado: "llena", items };
  return { estado: "anadida", items: [...items, nueva] };
}

export interface ResultadoFusion {
  items: PreferenciaItem[];
  anadidos: number;
  duplicados: number;
  noCaben: number;
}

/** Fusiona una lista entrante al final, sin duplicar claves y respetando el máximo. */
export function fusionarPreferencias(
  actuales: PreferenciaItem[],
  entrantes: PreferenciaItem[],
  max: number = MAX_LISTA,
): ResultadoFusion {
  const vistos = new Set(actuales.map((item) => item.clave));
  const items = [...actuales];
  let anadidos = 0;
  let duplicados = 0;
  let noCaben = 0;

  for (const entrante of entrantes) {
    if (vistos.has(entrante.clave)) {
      duplicados += 1;
      continue;
    }
    vistos.add(entrante.clave);
    if (items.length >= max) {
      noCaben += 1;
      continue;
    }
    items.push(entrante);
    anadidos += 1;
  }

  return { items, anadidos, duplicados, noCaben };
}

/** Mueve un elemento de `from` a `to` sin mutar el array. */
export function moverElemento<T>(items: T[], from: number, to: number): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length ||
    !Number.isInteger(from) ||
    !Number.isInteger(to)
  ) {
    return items;
  }
  const copia = [...items];
  const [movido] = copia.splice(from, 1);
  if (movido === undefined) return items;
  copia.splice(to, 0, movido);
  return copia;
}

/* ───────────────────────── Notas y margen ───────────────────────── */

export function parsearNota(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(limpio)) return null;
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : null;
}

export function validarNota(
  escala: number,
  texto: string | number,
): { ok: true; valor: number } | { ok: false; error: string } {
  const numero = typeof texto === "number" ? texto : parsearNota(texto);
  if (numero === null || !Number.isFinite(numero)) {
    return { ok: false, error: "Escribe una nota numérica." };
  }
  const redondeado = Math.round(numero * 100) / 100;
  if (redondeado < 0 || redondeado > escala) {
    return { ok: false, error: `La nota debe estar entre 0 y ${escala}.` };
  }
  return { ok: true, valor: redondeado };
}

/** Descarta notas que no correspondan a escalas presentes en la lista. */
export function depurarNotas(
  items: PreferenciaItem[],
  notas: Record<string, number>,
): Record<string, number> {
  const usadas = new Set(items.map((item) => getClaveNota(item.registro)));
  const salida: Record<string, number> = {};
  for (const clave of usadas) {
    const valor = notas[clave];
    if (typeof valor !== "number" || !Number.isFinite(valor)) continue;
    const escala = getEscalaDeClaveNota(clave);
    if (escala === null) continue;
    if (valor < 0 || valor > escala) continue;
    salida[clave] = Math.round(valor * 100) / 100;
  }
  return salida;
}

export type ResultadoMargen =
  | { tipo: "sin_corte" }
  | { tipo: "sin_nota"; clave: string; escala: number }
  | ({
      tipo: "margen";
      clave: string;
      escala: number;
      nota: number;
    } & ComparacionNota);

/**
 * Margen frente al último corte en la escala propia del registro.
 * No convierte notas entre baremos: si no hay nota para esa escala, no inventa margen.
 */
export function calcularMargen(
  registro: RegistroFP,
  notas: Record<string, number>,
): ResultadoMargen {
  const clave = getClaveNota(registro);
  const escala = registro.admision.escalaMaxima;
  const { estado, notaCorte } = registro.admision;
  if (estado !== "con_corte" || notaCorte === null) {
    return { tipo: "sin_corte" };
  }
  const nota = notas[clave];
  if (typeof nota !== "number" || !Number.isFinite(nota)) {
    return { tipo: "sin_nota", clave, escala };
  }
  const comparacion = compararNotaConUsuario(registro, nota, escala, true);
  return { tipo: "margen", clave, escala, nota, ...comparacion };
}

export interface NotaUsada extends EtiquetaNota {
  valor: number;
}

/** Notas informadas que corresponden a escalas presentes en la lista, ordenadas. */
export function getNotasUsadas(
  items: PreferenciaItem[],
  notas: Record<string, number>,
): NotaUsada[] {
  const claves = new Set(items.map((item) => getClaveNota(item.registro)));
  const salida: NotaUsada[] = [];
  for (const clave of claves) {
    const valor = notas[clave];
    if (typeof valor !== "number" || !Number.isFinite(valor)) continue;
    const etiqueta = getEtiquetaClaveNota(clave);
    if (!etiqueta) continue;
    if (valor < 0 || valor > etiqueta.escala) continue;
    salida.push({ ...etiqueta, valor });
  }
  return salida.sort((a, b) => a.escala - b.escala || a.etiqueta.localeCompare(b.etiqueta, "es"));
}

/* ───────────────────────── Persistencia ───────────────────────── */

export function serializarLista(
  items: PreferenciaItem[],
  notas: Record<string, number>,
  ahora: Date = new Date(),
): string {
  const guardada: ListaGuardada = {
    v: LISTA_VERSION,
    items,
    notas: depurarNotas(items, notas),
    actualizadoEl: ahora.toISOString(),
  };
  return JSON.stringify(guardada);
}

function normalizarItem(bruto: unknown, fechaDefecto: string): PreferenciaItem | null {
  if (!esObjeto(bruto)) return null;
  const registroBruto = esObjeto(bruto.registro) ? bruto.registro : bruto;
  if (!esRegistroAdmision(registroBruto)) return null;
  const meta = getCcaaMeta(registroBruto.comunidadId);
  if (!meta) return null;
  const id = buildRegistroId(registroBruto);
  const muestra = (registroBruto as { isSampleData?: unknown }).isSampleData;
  const isSampleData = typeof muestra === "boolean" ? muestra : false;
  const registro: RegistroFP = {
    ...registroBruto,
    admision: {
      ...registroBruto.admision,
      notaCorte: registroBruto.admision.notaCorte ?? null,
    },
    id,
    isSampleData,
  };
  const capturado =
    typeof bruto.capturadoEl === "string" && FECHA_ISO_CORTA.test(bruto.capturadoEl)
      ? bruto.capturadoEl
      : fechaDefecto;
  return {
    clave: getClavePreferencia(registro),
    id,
    comunidadId: registro.comunidadId,
    comunidadNombre: meta.nombre,
    registro,
    capturadoEl: capturado,
  };
}

function normalizarItems(brutos: unknown[], fechaDefecto: string): PreferenciaItem[] {
  const vistos = new Set<string>();
  const items: PreferenciaItem[] = [];
  for (const bruto of brutos) {
    if (items.length >= MAX_LISTA) break;
    const item = normalizarItem(bruto, fechaDefecto);
    if (!item || vistos.has(item.clave)) continue;
    vistos.add(item.clave);
    items.push(item);
  }
  return items;
}

function normalizarNotas(brutas: unknown, items: PreferenciaItem[]): Record<string, number> {
  if (!esObjeto(brutas)) return depurarNotas(items, {});
  const notas: Record<string, number> = {};
  for (const [clave, valor] of Object.entries(brutas)) {
    if (typeof valor !== "number" || !Number.isFinite(valor)) continue;
    notas[clave] = valor;
  }
  return depurarNotas(items, notas);
}

/**
 * Lee y valida `localStorage["cortefp-lista-v1"]`.
 * - `corrupta`: JSON ilegible o forma no reconocida.
 * - `incompatible`: versión futura; no se interpreta ni se debe sobrescribir.
 * - `migrada`: formato legado (array o sin `v`), se normaliza a v1.
 */
export function leerListaGuardada(raw: string | null, fechaDefecto: string = hoyISO()): ListaLeida {
  if (raw === null || raw === "") {
    return { estado: "vacia", items: [], notas: {} };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { estado: "corrupta", items: [], notas: {} };
  }

  if (Array.isArray(parsed)) {
    const items = normalizarItems(parsed, fechaDefecto);
    return { estado: "migrada", items, notas: depurarNotas(items, {}) };
  }

  if (!esObjeto(parsed)) {
    return { estado: "corrupta", items: [], notas: {} };
  }

  const version = parsed.v;
  if (typeof version === "number" && version > LISTA_VERSION) {
    return { estado: "incompatible", items: [], notas: {} };
  }
  if (version !== undefined && version !== LISTA_VERSION) {
    return { estado: "corrupta", items: [], notas: {} };
  }
  if (!Array.isArray(parsed.items)) {
    return { estado: "corrupta", items: [], notas: {} };
  }

  const items = normalizarItems(parsed.items, fechaDefecto);
  const notas = normalizarNotas(parsed.notas, items);
  return {
    estado: version === LISTA_VERSION ? "ok" : "migrada",
    items,
    notas,
  };
}

/* ───────────────────────── URL para compartir ───────────────────────── */

/** Codifica la lista en el parámetro `l`: `1.p-…,p-…`. `null` si está vacía. */
export function codificarListaUrl(items: Pick<PreferenciaItem, "clave">[]): string | null {
  const claves = items.slice(0, MAX_CLAVES_URL).map((item) => item.clave);
  if (claves.length === 0) return null;
  return `${LISTA_VERSION}.${claves.join(",")}`;
}

export function decodificarListaUrl(raw: string | null | undefined): ResultadoDecodificacionUrl {
  const valor = (raw ?? "").trim();
  if (!valor) return { estado: "vacia" };

  const punto = valor.indexOf(".");
  if (punto <= 0) return { estado: "invalida" };
  const version = valor.slice(0, punto);
  if (!/^\d+$/.test(version)) return { estado: "invalida" };
  if (version !== String(LISTA_VERSION)) {
    return { estado: "version_desconocida", version };
  }

  const tokens = valor.slice(punto + 1).split(",");
  const vistas = new Set<string>();
  const claves: string[] = [];
  let ignoradas = 0;
  let duplicadas = 0;
  let sobrantes = 0;

  for (const token of tokens) {
    const clave = token.trim();
    if (!CLAVE_PREFERENCIA_REGEX.test(clave)) {
      if (clave !== "") ignoradas += 1;
      continue;
    }
    if (vistas.has(clave)) {
      duplicadas += 1;
      continue;
    }
    vistas.add(clave);
    if (claves.length >= MAX_CLAVES_URL) {
      sobrantes += 1;
      continue;
    }
    claves.push(clave);
  }

  if (claves.length === 0) return { estado: "invalida" };
  return { estado: "ok", claves, ignoradas, duplicadas, sobrantes };
}

/* ───────────────────────── Resolución de registros ───────────────────────── */

/**
 * Entre varias filas de la misma clave (mismo centro, ciclo, grado, modalidad,
 * turno y vía), elige la más vigente: curso más reciente, adjudicación más
 * definitiva, con corte numérico, fuente más actualizada y, por último, id.
 */
export function elegirRegistroVigente<T extends RegistroFP>(registros: T[]): T | null {
  if (registros.length === 0) return null;
  const copia = [...registros];
  copia.sort((a, b) => {
    const curso = b.admision.curso.localeCompare(a.admision.curso);
    if (curso !== 0) return curso;
    const adjudicacion =
      ordenAdjudicacion(b.admision.adjudicacion) - ordenAdjudicacion(a.admision.adjudicacion);
    if (adjudicacion !== 0) return adjudicacion;
    const corteA = a.admision.estado === "con_corte" ? 1 : 0;
    const corteB = b.admision.estado === "con_corte" ? 1 : 0;
    if (corteA !== corteB) return corteB - corteA;
    const fuente = b.admision.fuente.fechaActualizacion.localeCompare(
      a.admision.fuente.fechaActualizacion,
    );
    if (fuente !== 0) return fuente;
    return a.id.localeCompare(b.id);
  });
  return copia[0] ?? null;
}

/** Índice clave de preferencia -> registro vigente. */
export function construirIndicePreferencias(
  registros: RegistroFP[],
): Map<string, RegistroFP> {
  const porClave = new Map<string, RegistroFP[]>();
  for (const registro of registros) {
    const clave = getClavePreferencia(registro);
    const lista = porClave.get(clave);
    if (lista) lista.push(registro);
    else porClave.set(clave, [registro]);
  }
  const indice = new Map<string, RegistroFP>();
  for (const [clave, lista] of porClave) {
    const vigente = elegirRegistroVigente(lista);
    if (vigente) indice.set(clave, vigente);
  }
  return indice;
}
