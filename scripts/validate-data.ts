#!/usr/bin/env tsx
/**
 * Validador e ingesta de notas de corte de FP.
 *
 * Ejemplos:
 *   npm run data:validate -- --file data/raw/galicia.csv --ccaa galicia \
 *     --fuente-fecha 2025-09-12 --out data/ccaa/galicia.json
 *
 *   npm run data:validate -- --file data/ccaa/galicia.json
 *   npm run data:validate -- --file data/raw/madrid.csv --ccaa madrid \
 *     --map scripts/mappings/madrid.json --fuente-fecha 2025-09-18 --out data/ccaa/madrid.json
 *   npm run data:validate:all
 *
 * CSV: cabeceras canónicas o alias en español; separador , ; o tabulador.
 * JSON: array de registros canónicos o sobre { schemaVersion, comunidadId, registros }.
 */
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import {
  CCAA_METADATA,
  esComunidadId,
  getCcaaMeta,
} from "../src/data/ccaa-metadata";
import { FAMILIAS_META } from "../src/data/familias";
import {
  getClaveUnicaRegistro,
  normalizarTexto,
} from "../src/lib/fp-utils";
import {
  DatasetComunidadSchema,
  FAMILIAS_PROFESIONALES,
  type DatasetComunidad,
  type FamiliaProfesional,
} from "../src/types/fp";

/* ───────────────────────────── CLI ───────────────────────────── */

interface Opciones {
  file?: string;
  ccaa?: string;
  out?: string;
  map?: string;
  all: boolean;
  sample: boolean;
  dryRun: boolean;
  fuenteNombre?: string;
  fuenteUrl?: string;
  fuenteFecha?: string;
}

function parseArgs(argv: string[]): Opciones {
  const opts: Opciones = { all: false, sample: false, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const valor = argv[i + 1];
      if (!valor || valor.startsWith("--")) throw new Error(`Falta el valor de ${arg}`);
      i += 1;
      return valor;
    };
    switch (arg) {
      case "--file":
        opts.file = next();
        break;
      case "--ccaa":
        opts.ccaa = next();
        break;
      case "--out":
        opts.out = next();
        break;
      case "--map":
        opts.map = next();
        break;
      case "--all":
        opts.all = true;
        break;
      case "--sample":
        opts.sample = true;
        break;
      case "--dry-run":
        opts.dryRun = true;
        break;
      case "--fuente-nombre":
        opts.fuenteNombre = next();
        break;
      case "--fuente-url":
        opts.fuenteUrl = next();
        break;
      case "--fuente-fecha":
        opts.fuenteFecha = next();
        break;
      case "--help":
      case "-h":
        imprimirAyuda();
        process.exit(0);
        break;
      default:
        throw new Error(`Opción desconocida: ${arg}. Usa --help para ver la ayuda.`);
    }
  }
  return opts;
}

function imprimirAyuda(): void {
  console.log(`
Validador de datos de CorteFP

Uso:
  npm run data:validate -- --file <ruta.csv|ruta.json> [opciones]
  npm run data:validate:all

Opciones:
  --file <ruta>          CSV o JSON de entrada (obligatorio salvo --all).
  --ccaa <slug>          Comunidad del archivo (obligatorio en CSV; ej. galicia, madrid).
  --out <ruta>           JSON normalizado de salida. Por defecto, data/ccaa/<slug>.json en CSV.
  --map <ruta.json>      Mapeo de columnas oficiales → campos canónicos:
                         { "columns": { "ciclo.nombre": "Titulació" }, "constants": { ... } }
  --fuente-nombre <txt>  Organismo/portal de origen si no viene en el CSV.
  --fuente-url <url>     URL oficial de la fuente si no viene en el CSV.
  --fuente-fecha <AAAA-MM-DD>  Fecha de actualización si no viene en el CSV.
  --sample               Marca el resultado como datos de ejemplo (isSampleData: true).
  --dry-run              Valida pero no escribe ningún archivo.
  --all                  Valida todos los JSON de data/ccaa/ (sin escribir).
  -h, --help             Muestra esta ayuda.

Campos canónicos (CSV):
  provincia, localidad, centro.nombre, centro.codigoCentro, centro.titularidad,
  centro.coordenadas ("longitud,latitud"), ciclo.nombre, ciclo.codigoCiclo,
  ciclo.grado, ciclo.familiaProfesional, ciclo.modalidad, ciclo.turno,
  admision.curso, admision.adjudicacion, admision.viaAcceso, admision.notaCorte,
  admision.escalaMaxima, admision.estado, admision.historico,
  admision.fuente.nombre, admision.fuente.url, admision.fuente.fechaActualizacion.
  comunidadId se toma de --ccaa si no aparece como columna.

Estados: con_corte | sin_corte_vacantes | por_prioridad | sin_datos_publicados.
Grados: basico | medio | superior | especializacion.
`);
}

/* ───────────────────────────── Utilidades ───────────────────────────── */

const hoyISO = () => new Date().toISOString().slice(0, 10);

function formatearErrores(error: z.ZodError, prefijo = ""): string[] {
  return error.issues.map((issue) => {
    const ruta = issue.path.length > 0 ? issue.path.join(".") : "(raíz)";
    return `${prefijo}${ruta}: ${issue.message}`;
  });
}

function buscarDuplicados(registros: DatasetComunidad["registros"]): string[] {
  const vistos = new Map<string, number>();
  const errores: string[] = [];
  registros.forEach((registro, index) => {
    const clave = getClaveUnicaRegistro(registro);
    const anterior = vistos.get(clave);
    if (anterior !== undefined) {
      errores.push(
        `registros.${index}: fila duplicada (misma oferta, vía y adjudicación que registros.${anterior})`,
      );
    } else {
      vistos.set(clave, index);
    }
  });
  return errores;
}

function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  return String(valor).replace(/\u00a0/g, " ").trim();
}

function parseNumero(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  const limpio = texto(valor).replace(/\s/g, "").replace(",", ".");
  if (limpio === "" || /^[-—–]+$/.test(limpio) || /^(null|n\/a|na|nd|s\/d)$/i.test(limpio)) {
    return null;
  }
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : Number.NaN;
}

/* ───────────────────────────── Normalizadores ───────────────────────────── */

const GRADO_ALIAS: Record<string, string> = {
  basico: "basico",
  "grado basico": "basico",
  "fp basica": "basico",
  "formacion profesional basica": "basico",
  "programa de formacion profesional basica": "basico",
  "titulo profesional basico": "basico",
  medio: "medio",
  "grado medio": "medio",
  "cf gm": "medio",
  "ciclo formativo de grado medio": "medio",
  "formacion profesional de grado medio": "medio",
  superior: "superior",
  "grado superior": "superior",
  cfgs: "superior",
  "ciclo formativo de grado superior": "superior",
  "formacion profesional de grado superior": "superior",
  especializacion: "especializacion",
  "curso de especializacion": "especializacion",
  "curso de especializacion en": "especializacion",
  "experto": "especializacion",
};

const MODALIDAD_ALIAS: Record<string, string> = {
  presencial: "presencial",
  semipresencial: "semipresencial",
  "semi presencial": "semipresencial",
  distancia: "distancia",
  "a distancia": "distancia",
  "online": "distancia",
  "virtual": "distancia",
  dual: "dual",
  "fp dual": "dual",
  "formacion profesional dual": "dual",
};

const TURNO_ALIAS: Record<string, string> = {
  manana: "manana",
  mañana: "manana",
  matutino: "manana",
  diurno: "manana",
  tarde: "tarde",
  vespertino: "tarde",
  nocturno: "nocturno",
  noche: "nocturno",
};

const TITULARIDAD_ALIAS: Record<string, string> = {
  publico: "publico",
  publica: "publico",
  "centro publico": "publico",
  "de titularidad publica": "publico",
  concertado: "concertado",
  concertada: "concertado",
  "centro concertado": "concertado",
  "de titularidad concertada": "concertado",
};

const ESTADO_ALIAS: Record<string, string> = {
  con_corte: "con_corte",
  "con corte": "con_corte",
  corte: "con_corte",
  "nota de corte": "con_corte",
  sin_corte_vacantes: "sin_corte_vacantes",
  "sin corte": "sin_corte_vacantes",
  vacantes: "sin_corte_vacantes",
  "sin corte vacantes": "sin_corte_vacantes",
  "admision directa": "sin_corte_vacantes",
  por_prioridad: "por_prioridad",
  "por prioridad": "por_prioridad",
  prioridad: "por_prioridad",
  sin_datos_publicados: "sin_datos_publicados",
  "sin datos": "sin_datos_publicados",
  "sin datos publicados": "sin_datos_publicados",
  "no publicado": "sin_datos_publicados",
  "no publicada": "sin_datos_publicados",
  "sin dato": "sin_datos_publicados",
};

function normalizarEnum(
  valor: unknown,
  alias: Record<string, string>,
): string {
  const original = texto(valor);
  if (!original) return "";
  const norm = normalizarTexto(original);
  return alias[norm] ?? original;
}

const familiaPorClave = new Map<string, FamiliaProfesional>();
for (const nombre of FAMILIAS_PROFESIONALES) {
  familiaPorClave.set(normalizarTexto(nombre), nombre);
  familiaPorClave.set(normalizarTexto(nombre).replace(/ /g, "-"), nombre);
}
for (const meta of FAMILIAS_META) {
  familiaPorClave.set(normalizarTexto(meta.id), meta.nombre);
  familiaPorClave.set(meta.id, meta.nombre);
}
// Alias habituales en portales oficiales.
familiaPorClave.set("informatica y comunicaciones", "Informática y Comunicaciones");
familiaPorClave.set("inteligencia artificial y big data", "Inteligencia Artificial y Data");
familiaPorClave.set("inteligencia artificial y data", "Inteligencia Artificial y Data");
familiaPorClave.set("madera mueble y corcho", "Madera, Mueble y Corcho");
familiaPorClave.set("maritimo pesquera", "Marítimo-Pesquera");
familiaPorClave.set("servicios socioculturales a la comunidad", "Servicios Socioculturales y a la Comunidad");
familiaPorClave.set("servicios socioculturales y a la comunidad", "Servicios Socioculturales y a la Comunidad");
familiaPorClave.set("textil confeccion y piel", "Textil, Confección y Piel");
familiaPorClave.set("transporte y mantenimiento de vehiculos", "Transporte y Mantenimiento de Vehículos");
familiaPorClave.set("vidrio y ceramica", "Vidrio y Cerámica");

function normalizarFamilia(valor: unknown): string {
  const original = texto(valor).replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (!original) return "";
  const norm = normalizarTexto(original);
  return (
    familiaPorClave.get(norm) ??
    familiaPorClave.get(norm.replace(/ /g, "-")) ??
    original
  );
}

const comunidadPorClave = new Map<string, string>();
for (const meta of CCAA_METADATA) {
  comunidadPorClave.set(meta.id, meta.id);
  comunidadPorClave.set(normalizarTexto(meta.id), meta.id);
  comunidadPorClave.set(normalizarTexto(meta.nombre), meta.id);
  comunidadPorClave.set(normalizarTexto(meta.nombreOficial), meta.id);
  comunidadPorClave.set(meta.codigoCcAA, meta.id);
}
comunidadPorClave.set("catalunya", "cataluna");
comunidadPorClave.set("cataluna", "cataluna");
comunidadPorClave.set("valencia", "comunidad-valenciana");
comunidadPorClave.set("comunitat valenciana", "comunidad-valenciana");
comunidadPorClave.set("pais vasco", "pais-vasco");
comunidadPorClave.set("euskadi", "pais-vasco");
comunidadPorClave.set("illes balears", "baleares");
comunidadPorClave.set("islas baleares", "baleares");
comunidadPorClave.set("la rioja", "la-rioja");
comunidadPorClave.set("rioja", "la-rioja");
comunidadPorClave.set("region de murcia", "murcia");
comunidadPorClave.set("castilla la mancha", "castilla-la-mancha");
comunidadPorClave.set("castilla y leon", "castilla-y-leon");

function normalizarComunidad(valor: unknown): string {
  const original = texto(valor);
  if (!original) return "";
  return (
    comunidadPorClave.get(original) ??
    comunidadPorClave.get(normalizarTexto(original)) ??
    original
  );
}

function parseCoordenadas(valor: unknown): [number, number] | undefined {
  const raw = texto(valor);
  if (!raw) return undefined;
  const partes = raw.split(/[;|,]/).map((p) => p.trim());
  if (partes.length !== 2) return undefined;
  const a = parseNumero(partes[0]);
  const b = parseNumero(partes[1]);
  if (a === null || b === null || Number.isNaN(a) || Number.isNaN(b)) return undefined;
  return [a, b];
}

function parseHistorico(valor: unknown): unknown {
  if (valor === null || valor === undefined) return undefined;
  if (Array.isArray(valor)) return valor;
  const raw = texto(valor);
  if (!raw) return undefined;
  if (raw.startsWith("[")) {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  // Formato compacto: "2022-2023:7,8|2023-2024:8,1|2024-2025:—"
  const items = raw.split("|").map((bloque) => {
    const [curso, ...resto] = bloque.split(":");
    return {
      curso: texto(curso),
      notaCorte: parseNumero(resto.join(":")),
    };
  });
  return items;
}

/* ───────────────────────────── Alias de columnas ───────────────────────────── */

const ALIAS_COLUMNAS: Record<string, string> = {
  comunidadid: "comunidadId",
  comunidad: "comunidadId",
  "comunidad autonoma": "comunidadId",
  ccaa: "comunidadId",
  provincia: "provincia",
  localidad: "localidad",
  municipio: "localidad",
  ciudad: "localidad",
  "centro nombre": "centro.nombre",
  "nombre centro": "centro.nombre",
  centro: "centro.nombre",
  instituto: "centro.nombre",
  "centro codigocentro": "centro.codigoCentro",
  "codigo centro": "centro.codigoCentro",
  "cod centro": "centro.codigoCentro",
  "codigo del centro": "centro.codigoCentro",
  "centro titularidad": "centro.titularidad",
  titularidad: "centro.titularidad",
  "centro coordenadas": "centro.coordenadas",
  coordenadas: "centro.coordenadas",
  "centro web": "centro.web",
  "web centro": "centro.web",
  "web del centro": "centro.web",
  "url centro": "centro.web",
  "ciclo web": "ciclo.webCiclo",
  "web ciclo": "ciclo.webCiclo",
  "web del ciclo": "ciclo.webCiclo",
  "url ciclo": "ciclo.webCiclo",
  "ciclo nombre": "ciclo.nombre",
  "nombre ciclo": "ciclo.nombre",
  ciclo: "ciclo.nombre",
  "ciclo formativo": "ciclo.nombre",
  titulacion: "ciclo.nombre",
  "ciclo codigociclo": "ciclo.codigoCiclo",
  "codigo ciclo": "ciclo.codigoCiclo",
  "cod ciclo": "ciclo.codigoCiclo",
  "clave ciclo": "ciclo.codigoCiclo",
  "ciclo grado": "ciclo.grado",
  grado: "ciclo.grado",
  nivel: "ciclo.grado",
  "nivel educativo": "ciclo.grado",
  "ciclo familiaprofesional": "ciclo.familiaProfesional",
  familia: "ciclo.familiaProfesional",
  "familia profesional": "ciclo.familiaProfesional",
  "ciclo modalidad": "ciclo.modalidad",
  modalidad: "ciclo.modalidad",
  "ciclo turno": "ciclo.turno",
  turno: "ciclo.turno",
  horario: "ciclo.turno",
  "admision curso": "admision.curso",
  curso: "admision.curso",
  "curso escolar": "admision.curso",
  "admision adjudicacion": "admision.adjudicacion",
  adjudicacion: "admision.adjudicacion",
  fase: "admision.adjudicacion",
  convocatoria: "admision.adjudicacion",
  "admision viaacceso": "admision.viaAcceso",
  via: "admision.viaAcceso",
  "via de acceso": "admision.viaAcceso",
  cupo: "admision.viaAcceso",
  "admision notacorte": "admision.notaCorte",
  nota: "admision.notaCorte",
  "nota corte": "admision.notaCorte",
  "nota de corte": "admision.notaCorte",
  corte: "admision.notaCorte",
  "admision escalamaxima": "admision.escalaMaxima",
  escala: "admision.escalaMaxima",
  "escala maxima": "admision.escalaMaxima",
  baremo: "admision.escalaMaxima",
  "admision estado": "admision.estado",
  estado: "admision.estado",
  situacion: "admision.estado",
  "admision historico": "admision.historico",
  historico: "admision.historico",
  "serie historica": "admision.historico",
  evolucion: "admision.historico",
  "admision fuente nombre": "admision.fuente.nombre",
  fuente: "admision.fuente.nombre",
  organismo: "admision.fuente.nombre",
  "admision fuente url": "admision.fuente.url",
  url: "admision.fuente.url",
  enlace: "admision.fuente.url",
  "url fuente": "admision.fuente.url",
  "admision fuente fechaactualizacion": "admision.fuente.fechaActualizacion",
  "fecha actualizacion": "admision.fuente.fechaActualizacion",
  "fecha de actualizacion": "admision.fuente.fechaActualizacion",
  "fecha fuente": "admision.fuente.fechaActualizacion",
};

const CAMPOS_CANONICOS = new Set(Object.values(ALIAS_COLUMNAS));

function canonizarCabecera(cabecera: string): string | undefined {
  const norm = normalizarTexto(cabecera);
  return ALIAS_COLUMNAS[norm];
}

interface MapeoColumnas {
  columns?: Record<string, string>;
  constants?: Record<string, unknown>;
}

function detectarDelimitador(contenido: string): string {
  const primeraLinea = contenido.split(/\r?\n/)[0] ?? "";
  const candidatos = [";", ",", "\t"];
  let mejor = ",";
  let max = -1;
  for (const c of candidatos) {
    const conteo = primeraLinea.split(c).length - 1;
    if (conteo > max) {
      max = conteo;
      mejor = c;
    }
  }
  return mejor;
}

/* ───────────────────────────── Ingesta CSV ───────────────────────────── */

interface ResultadoIngesta {
  dataset: DatasetComunidad;
  avisos: string[];
}

function fechaDeHoyEnMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function ingerirCsv(contenido: string, opts: Opciones): ResultadoIngesta {
  if (!opts.ccaa) {
    throw new Error("En CSV indica siempre --ccaa <slug> (ej. --ccaa galicia).");
  }
  if (!esComunidadId(opts.ccaa)) {
    throw new Error(
      `Comunidad desconocida «${opts.ccaa}». Valores: ${CCAA_METADATA.map((c) => c.id).join(", ")}`,
    );
  }
  const meta = getCcaaMeta(opts.ccaa);
  if (!meta) throw new Error(`Comunidad desconocida: ${opts.ccaa}`);

  const mapeo: MapeoColumnas = opts.map
    ? (JSON.parse(fs.readFileSync(path.resolve(opts.map), "utf8")) as MapeoColumnas)
    : {};

  const delimiter = detectarDelimitador(contenido);
  const filas = parse(contenido, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    delimiter,
    relax_column_count: true,
    trim: true,
  }) as Record<string, string>[];

  if (filas.length === 0) throw new Error("El CSV no contiene filas de datos.");

  const cabeceras = Object.keys(filas[0] ?? {});
  const columnaACanonica = new Map<string, string>();
  const noReconocidas: string[] = [];

  // Primero el mapeo explícito (por nombre exacto de columna), después alias.
  const mapeoPorColumna = new Map<string, string>();
  for (const [campo, columna] of Object.entries(mapeo.columns ?? {})) {
    if (!CAMPOS_CANONICOS.has(campo) && campo !== "comunidadId") {
      throw new Error(`El mapeo usa un campo canónico desconocido: «${campo}»`);
    }
    mapeoPorColumna.set(columna, campo);
  }

  for (const cabecera of cabeceras) {
    const canonica = mapeoPorColumna.get(cabecera) ?? canonizarCabecera(cabecera);
    if (canonica) columnaACanonica.set(cabecera, canonica);
    else noReconocidas.push(cabecera);
  }

  const avisos: string[] = [];
  if (noReconocidas.length > 0) {
    avisos.push(
      `Columnas ignoradas (sin alias canónico): ${noReconocidas.join(", ")}. Usa --map si alguna es necesaria.`,
    );
  }

  const constantes = mapeo.constants ?? {};
  const fechaImportacion = fechaDeHoyEnMadrid();
  const fechaFuentePorDefecto = opts.fuenteFecha ?? constantes["admision.fuente.fechaActualizacion"];

  const filasNormalizadas: unknown[] = filas.map((fila, indice) => {
    const valor = (campo: string): unknown => {
      for (const [cabecera, canonica] of columnaACanonica) {
        if (canonica === campo) {
          const v = fila[cabecera];
          if (v !== undefined && texto(v) !== "") return v;
        }
      }
      return constantes[campo];
    };

    const comunidad = normalizarComunidad(valor("comunidadId") || opts.ccaa);
    const coordsRaw = valor("centro.coordenadas");
    const coordenadas = parseCoordenadas(coordsRaw);
    const webCentro = texto(valor("centro.web"));
    const webCiclo = texto(valor("ciclo.webCiclo"));

    const notaCorte = parseNumero(valor("admision.notaCorte"));
    const estado = normalizarEnum(valor("admision.estado"), ESTADO_ALIAS) ||
      (notaCorte === null ? "sin_datos_publicados" : "con_corte");
    const escalaRaw = parseNumero(valor("admision.escalaMaxima"));
    const escalaMaxima = escalaRaw === null || Number.isNaN(escalaRaw) ? 10 : escalaRaw;

    const fuenteNombre =
      texto(valor("admision.fuente.nombre")) || opts.fuenteNombre || meta.portalOficial.nombre;
    const fuenteUrl =
      texto(valor("admision.fuente.url")) || opts.fuenteUrl || meta.portalOficial.url;
    const fuenteFecha =
      texto(valor("admision.fuente.fechaActualizacion")) ||
      (typeof fechaFuentePorDefecto === "string" ? fechaFuentePorDefecto : "");

    return {
      comunidadId: comunidad,
      provincia: texto(valor("provincia")),
      localidad: texto(valor("localidad")),
      centro: {
        nombre: texto(valor("centro.nombre")),
        codigoCentro: texto(valor("centro.codigoCentro")),
        titularidad: normalizarEnum(valor("centro.titularidad"), TITULARIDAD_ALIAS) || "publico",
        ...(coordenadas ? { coordenadas } : {}),
        ...(webCentro ? { web: webCentro } : {}),
      },
      ciclo: {
        nombre: texto(valor("ciclo.nombre")),
        codigoCiclo: texto(valor("ciclo.codigoCiclo")),
        grado: normalizarEnum(valor("ciclo.grado"), GRADO_ALIAS),
        familiaProfesional: normalizarFamilia(valor("ciclo.familiaProfesional")),
        modalidad: normalizarEnum(valor("ciclo.modalidad"), MODALIDAD_ALIAS) || "presencial",
        turno: normalizarEnum(valor("ciclo.turno"), TURNO_ALIAS) || "manana",
        ...(webCiclo ? { webCiclo } : {}),
      },
      admision: {
        curso: texto(valor("admision.curso")),
        adjudicacion: texto(valor("admision.adjudicacion")),
        viaAcceso: texto(valor("admision.viaAcceso")),
        notaCorte: Number.isNaN(notaCorte) ? texto(valor("admision.notaCorte")) : notaCorte,
        escalaMaxima,
        estado,
        ...(valor("admision.historico") !== undefined
          ? { historico: parseHistorico(valor("admision.historico")) }
          : {}),
        fuente: {
          nombre: fuenteNombre,
          url: fuenteUrl,
          fechaActualizacion: fuenteFecha,
        },
      },
      __fila: indice + 2, // +1 cabecera, +1 índice base 1
    };
  });

  // Validación individual para señalar la fila del CSV con precisión.
  const erroresFila: string[] = [];
  const validos: unknown[] = [];
  filasNormalizadas.forEach((fila, indice) => {
    const registro = { ...(fila as Record<string, unknown>) };
    const numeroFila = registro.__fila;
    delete registro.__fila;
    // Validamos la fila con el mismo esquema que usa el dataset.
    const prueba = DatasetComunidadSchema.safeParse({
      schemaVersion: 1,
      comunidadId: comunidadDeFila(registro, opts.ccaa as string),
      isSampleData: false,
      registros: [registro],
    });
    if (prueba.success) {
      validos.push(registro);
    } else {
      const filaCsv = typeof numeroFila === "number" ? numeroFila : indice + 2;
      for (const error of prueba.error.issues) {
        const ruta = error.path
          .filter((p) => p !== "registros" && p !== 0)
          .join(".");
        erroresFila.push(`fila ${filaCsv} · ${ruta || "(registro)"}: ${error.message}`);
      }
    }
  });

  if (erroresFila.length > 0) {
    const error = new Error(
      `El CSV tiene ${erroresFila.length} error(es) de validación. No se ha escrito nada.`,
    ) as Error & { detalles?: string[] };
    error.detalles = erroresFila;
    throw error;
  }

  // Fuente general: la del CSV/CLI o, si no, la primera fuente de las filas.
  const primeraFuente = (validos[0] as { admision?: { fuente?: Record<string, string> } })?.admision
    ?.fuente;
  const fuenteGeneral = {
    nombre:
      opts.fuenteNombre ||
      (typeof constantes["fuenteGeneral.nombre"] === "string"
        ? constantes["fuenteGeneral.nombre"]
        : primeraFuente?.nombre ?? meta.portalOficial.nombre),
    url:
      opts.fuenteUrl ||
      (typeof constantes["fuenteGeneral.url"] === "string"
        ? constantes["fuenteGeneral.url"]
        : primeraFuente?.url ?? meta.portalOficial.url),
    fechaActualizacion:
      opts.fuenteFecha ||
      (typeof constantes["fuenteGeneral.fechaActualizacion"] === "string"
        ? constantes["fuenteGeneral.fechaActualizacion"]
        : primeraFuente?.fechaActualizacion ?? ""),
  };

  const candidato = {
    schemaVersion: 1,
    comunidadId: opts.ccaa,
    isSampleData: opts.sample,
    fechaImportacion,
    fuenteGeneral,
    registros: validos,
  };

  return validarDataset(candidato, avisos);
}

function comunidadDeFila(registro: Record<string, unknown>, fallback: string): string {
  return typeof registro.comunidadId === "string" && registro.comunidadId
    ? registro.comunidadId
    : fallback;
}

/* ───────────────────────────── Ingesta JSON ───────────────────────────── */

function ingerirJson(contenido: string, opts: Opciones): ResultadoIngesta {
  let parsed: unknown;
  try {
    parsed = JSON.parse(contenido);
  } catch (error) {
    throw new Error(`JSON inválido: ${(error as Error).message}`);
  }

  const avisos: string[] = [];
  let candidato: unknown;

  if (Array.isArray(parsed)) {
    if (!opts.ccaa) {
      throw new Error("Si el JSON es un array de registros indica --ccaa <slug>.");
    }
    candidato = {
      schemaVersion: 1,
      comunidadId: opts.ccaa,
      isSampleData: opts.sample,
      fechaImportacion: fechaDeHoyEnMadrid(),
      registros: parsed.map((fila) => ({
        ...(typeof fila === "object" && fila !== null ? fila : {}),
        comunidadId:
          typeof fila === "object" && fila !== null && "comunidadId" in fila
            ? (fila as { comunidadId?: unknown }).comunidadId
            : opts.ccaa,
      })),
    };
  } else if (typeof parsed === "object" && parsed !== null && "registros" in parsed) {
    const bruto = parsed as Record<string, unknown>;
    const registros = Array.isArray(bruto.registros)
      ? bruto.registros.map((fila) => ({
          ...(typeof fila === "object" && fila !== null ? fila : {}),
          comunidadId:
            typeof fila === "object" && fila !== null && "comunidadId" in fila
              ? (fila as { comunidadId?: unknown }).comunidadId
              : opts.ccaa,
        }))
      : bruto.registros;
    candidato = {
      ...bruto,
      schemaVersion: bruto.schemaVersion ?? 1,
      comunidadId: bruto.comunidadId ?? opts.ccaa,
      isSampleData: opts.sample ? true : (bruto.isSampleData ?? false),
      registros,
    };
  } else {
    throw new Error(
      "El JSON debe ser un array de registros o un objeto con la propiedad «registros».",
    );
  }

  return validarDataset(candidato, avisos);
}

function validarDataset(candidato: unknown, avisos: string[]): ResultadoIngesta {
  const resultado = DatasetComunidadSchema.safeParse(candidato);
  if (!resultado.success) {
    const error = new Error(
      `El archivo tiene ${resultado.error.issues.length} error(es) de esquema. No se ha escrito nada.`,
    ) as Error & { detalles?: string[] };
    error.detalles = formatearErrores(resultado.error);
    throw error;
  }

  const dataset = resultado.data;
  const duplicados = buscarDuplicados(dataset.registros);
  if (duplicados.length > 0) {
    const error = new Error(
      `El archivo tiene ${duplicados.length} fila(s) duplicada(s). No se ha escrito nada.`,
    ) as Error & { detalles?: string[] };
    error.detalles = duplicados;
    throw error;
  }

  const sinCorte = dataset.registros.filter((r) => r.admision.estado !== "con_corte").length;
  if (sinCorte > 0) {
    avisos.push(`${sinCorte} registro(s) sin nota numérica (vacantes, prioridad o sin datos).`);
  }
  if (dataset.isSampleData) {
    avisos.push("Marcado como isSampleData: true (datos de ejemplo, no oficiales).");
  }
  const escalas = [...new Set(dataset.registros.map((r) => r.admision.escalaMaxima))].sort(
    (a, b) => a - b,
  );
  if (escalas.length > 1) {
    avisos.push(
      `El archivo mezcla escalas (${escalas.join(", ")}). Revisa que sea intencionado: el comparador normalizará a base 10.`,
    );
  } else if (escalas[0] !== 10) {
    avisos.push(`Escala máxima predominante: ${escalas[0]} (se mostrará un badge explicativo).`);
  }
  const cursos = [...new Set(dataset.registros.map((r) => r.admision.curso))];
  if (cursos.length > 1) {
    avisos.push(`El archivo contiene varios cursos: ${cursos.join(", ")}.`);
  }
  return { dataset, avisos };
}

/* ───────────────────────────── Comandos ───────────────────────────── */

function resumenDataset(dataset: DatasetComunidad): string {
  const meta = getCcaaMeta(dataset.comunidadId);
  const conCorte = dataset.registros.filter((r) => r.admision.estado === "con_corte").length;
  const ciclos = new Set(dataset.registros.map((r) => r.ciclo.codigoCiclo)).size;
  const centros = new Set(dataset.registros.map((r) => r.centro.codigoCentro)).size;
  const escalas = [...new Set(dataset.registros.map((r) => r.admision.escalaMaxima))].sort(
    (a, b) => a - b,
  );
  return [
    `${meta?.nombre ?? dataset.comunidadId} (${dataset.comunidadId})`,
    `${dataset.registros.length} registros`,
    `${conCorte} con corte`,
    `${ciclos} ciclos`,
    `${centros} centros`,
    `escala ${escalas.join("/") || "—"}`,
    `curso ${[...new Set(dataset.registros.map((r) => r.admision.curso))].join(", ")}`,
    dataset.isSampleData ? "DATOS DE EJEMPLO" : "datos reales",
  ].join(" · ");
}

function validarTodos(): number {
  const dir = path.resolve("data/ccaa");
  if (!fs.existsSync(dir)) {
    console.error("No existe data/ccaa/.");
    return 1;
  }
  const archivos = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  if (archivos.length === 0) {
    console.error("No hay archivos JSON en data/ccaa/.");
    return 1;
  }
  let fallos = 0;
  for (const archivo of archivos) {
    const slug = archivo.replace(/\.json$/, "");
    try {
      if (!esComunidadId(slug)) throw new Error(`El nombre «${archivo}» no corresponde a ninguna comunidad`);
      const contenido = fs.readFileSync(path.join(dir, archivo), "utf8");
      const { dataset, avisos } = ingerirJson(contenido, {
        all: true,
        sample: false,
        dryRun: true,
        ccaa: slug,
      });
      if (dataset.comunidadId !== slug) {
        throw new Error(
          `El archivo se llama ${archivo} pero declara comunidadId «${dataset.comunidadId}».`,
        );
      }
      console.log(`✓ ${archivo}: ${resumenDataset(dataset)}`);
      for (const aviso of avisos) console.log(`  · ${aviso}`);
    } catch (error) {
      fallos += 1;
      const err = error as Error & { detalles?: string[] };
      console.error(`✗ ${archivo}: ${err.message}`);
      for (const detalle of err.detalles ?? []) console.error(`   - ${detalle}`);
    }
  }
  console.log(
    `\n${archivos.length - fallos}/${archivos.length} archivos válidos${fallos > 0 ? ` · ${fallos} con errores` : ""}.`,
  );
  return fallos > 0 ? 1 : 0;
}

function main(): number {
  let opts: Opciones;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${(error as Error).message}`);
    return 1;
  }

  if (opts.all) return validarTodos();

  if (!opts.file) {
    imprimirAyuda();
    console.error("Error: indica --file <ruta> o usa --all.");
    return 1;
  }

  const rutaEntrada = path.resolve(opts.file);
  if (!fs.existsSync(rutaEntrada)) {
    console.error(`Error: no existe el archivo ${rutaEntrada}`);
    return 1;
  }

  try {
    const contenido = fs.readFileSync(rutaEntrada, "utf8");
    const esCsv = /\.csv$/i.test(rutaEntrada) || /\.tsv$/i.test(rutaEntrada);
    const { dataset, avisos } = esCsv
      ? ingerirCsv(contenido, opts)
      : ingerirJson(contenido, opts);

    const rutaSalida = opts.out
      ? path.resolve(opts.out)
      : esCsv
        ? path.resolve("data/ccaa", `${dataset.comunidadId}.json`)
        : null;

    console.log(`✓ Válido: ${resumenDataset(dataset)}`);
    for (const aviso of avisos) console.log(`  · ${aviso}`);

    if (opts.dryRun) {
      console.log("  · --dry-run: no se ha escrito ningún archivo.");
    } else if (rutaSalida) {
      fs.mkdirSync(path.dirname(rutaSalida), { recursive: true });
      fs.writeFileSync(rutaSalida, `${JSON.stringify(dataset, null, 2)}\n`, "utf8");
      console.log(`→ Escrito: ${path.relative(process.cwd(), rutaSalida)}`);
    } else {
      console.log("  · Sin --out: solo se ha validado (no se ha escrito nada).");
    }
    return 0;
  } catch (error) {
    const err = error as Error & { detalles?: string[] };
    console.error(`✗ ${err.message}`);
    for (const detalle of err.detalles ?? []) console.error(`   - ${detalle}`);
    return 1;
  }
}

process.exitCode = main();

export { parseNumero, parseHistorico, normalizarTexto, fechaDeHoyEnMadrid, hoyISO };
