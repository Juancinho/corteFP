import { GRADO_LABEL } from "@/lib/constants";
import { COMUNIDAD_IDS, GRADOS } from "@/types/fp-base";

/**
 * Historial local de consultas recientes.
 *
 * Este módulo es puro (sin `window`, sin React y sin Zod) para poder probarlo
 * en Node y para que el cliente no arrastre esquemas de validación. El acceso a
 * `localStorage` vive en `recent-history-store.ts`.
 */
export const HISTORIAL_STORAGE_KEY = "cortefp-recent-v1";
export const HISTORIAL_VERSION = 1 as const;

export const MAX_HISTORIAL = 20;
export const MAX_POR_TIPO = 10;
export const MAX_BUSQUEDAS = 8;
export const MAX_CONSULTA = 80;
export const MIN_CONSULTA = 2;

export type GradoHistorial = (typeof GRADOS)[number];
export type ComunidadHistorial = (typeof COMUNIDAD_IDS)[number];

export interface EntradaCiclo {
  tipo: "ciclo";
  /** Clave estable de deduplicación: comunidad + grado + código normalizado. */
  id: string;
  titulo: string;
  grado: GradoHistorial;
  familia: string;
  comunidadId: ComunidadHistorial;
  comunidadNombre: string;
  codigoCiclo: string;
}

export interface EntradaCentro {
  tipo: "centro";
  /** Clave estable de deduplicación: comunidad + código de centro. */
  id: string;
  titulo: string;
  comunidadId: ComunidadHistorial;
  comunidadNombre: string;
  codigoCentro: string;
  localidad: string;
  /** Último registro abierto de este centro, si se consultó una ficha concreta. */
  registroId?: string;
  cicloNombre?: string;
  grado?: GradoHistorial;
  codigoCiclo?: string;
}

export type EntradaHistorial = EntradaCiclo | EntradaCentro;

export interface BusquedaReciente {
  consulta: string;
  /** Clave normalizada (minúsculas es-ES y espacios colapsados). */
  clave: string;
}

export interface HistorialReciente {
  v: typeof HISTORIAL_VERSION;
  activo: boolean;
  items: EntradaHistorial[];
  busquedas: BusquedaReciente[];
}

export interface AlmacenHistorial {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
  removeItem(clave: string): void;
}

/** Subconjunto de `RegistroFP` necesario para registrar una consulta. */
export interface RegistroParaHistorial {
  id: string;
  comunidadId: ComunidadHistorial;
  localidad: string;
  centro: {
    nombre: string;
    codigoCentro: string;
  };
  ciclo: {
    nombre: string;
    codigoCiclo: string;
    grado: GradoHistorial;
    familiaProfesional: string;
  };
}

export type ConsultaDetectada =
  | { tipo: "centro"; registro: RegistroParaHistorial }
  | { tipo: "centro-filtro"; registro: RegistroParaHistorial }
  | {
      tipo: "ciclo";
      codigoCiclo: string;
      grado: GradoHistorial;
      titulo: string;
      familia: string;
    };

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function limpiarTexto(valor: unknown, max: number): string {
  if (typeof valor !== "string") return "";
  return valor
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

/** Misma normalización que `normalizarTexto` de `fp-utils`, sin importar todo el módulo. */
export function normalizarCodigo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function esGradoHistorial(valor: unknown): valor is GradoHistorial {
  return typeof valor === "string" && (GRADOS as readonly string[]).includes(valor);
}

export function esComunidadHistorial(valor: unknown): valor is ComunidadHistorial {
  return typeof valor === "string" && (COMUNIDAD_IDS as readonly string[]).includes(valor);
}

export function crearHistorialVacio(): HistorialReciente {
  return { v: HISTORIAL_VERSION, activo: true, items: [], busquedas: [] };
}

function limpiarComunidad(valor: unknown): ComunidadHistorial | null {
  return esComunidadHistorial(valor) ? valor : null;
}

function idCiclo(
  comunidadId: ComunidadHistorial,
  grado: GradoHistorial,
  codigoCiclo: string,
): string {
  return `ciclo:${comunidadId}:${grado}:${normalizarCodigo(codigoCiclo)}`;
}

function idCentro(comunidadId: ComunidadHistorial, codigoCentro: string): string {
  return `centro:${comunidadId}:${normalizarCodigo(codigoCentro)}`;
}

export interface DatosEntradaCiclo {
  comunidadId: unknown;
  comunidadNombre: unknown;
  codigoCiclo: unknown;
  grado: unknown;
  titulo: unknown;
  familia?: unknown;
}

export function crearEntradaCiclo(datos: DatosEntradaCiclo): EntradaCiclo | null {
  const comunidadId = limpiarComunidad(datos.comunidadId);
  if (!comunidadId || !esGradoHistorial(datos.grado)) return null;

  const codigoCiclo = limpiarTexto(datos.codigoCiclo, 24);
  const titulo = limpiarTexto(datos.titulo, 200);
  const comunidadNombre = limpiarTexto(datos.comunidadNombre, 80);
  if (!normalizarCodigo(codigoCiclo) || !titulo || !comunidadNombre) return null;

  return {
    tipo: "ciclo",
    id: idCiclo(comunidadId, datos.grado, codigoCiclo),
    titulo,
    grado: datos.grado,
    familia: limpiarTexto(datos.familia, 80),
    comunidadId,
    comunidadNombre,
    codigoCiclo,
  };
}

interface DatosBaseCentro {
  comunidadId: unknown;
  comunidadNombre: unknown;
  codigoCentro: unknown;
  titulo: unknown;
  localidad: unknown;
}

interface ContextoRegistroCentro {
  registroId: unknown;
  cicloNombre: unknown;
  grado: unknown;
  codigoCiclo: unknown;
}

function crearEntradaCentroBase(datos: DatosBaseCentro): EntradaCentro | null {
  const comunidadId = limpiarComunidad(datos.comunidadId);
  if (!comunidadId) return null;

  const codigoCentro = limpiarTexto(datos.codigoCentro, 24);
  const titulo = limpiarTexto(datos.titulo, 180);
  const comunidadNombre = limpiarTexto(datos.comunidadNombre, 80);
  const localidad = limpiarTexto(datos.localidad, 120);
  if (!normalizarCodigo(codigoCentro) || !titulo || !comunidadNombre) return null;

  return {
    tipo: "centro",
    id: idCentro(comunidadId, codigoCentro),
    titulo,
    comunidadId,
    comunidadNombre,
    codigoCentro,
    localidad,
  };
}

function conContextoRegistro(
  entrada: EntradaCentro,
  contexto: ContextoRegistroCentro | undefined,
): EntradaCentro {
  if (!contexto) return entrada;

  const registroId = limpiarTexto(contexto.registroId, 64);
  const cicloNombre = limpiarTexto(contexto.cicloNombre, 200);
  const codigoCiclo = limpiarTexto(contexto.codigoCiclo, 24);
  if (
    !registroId ||
    !cicloNombre ||
    !codigoCiclo ||
    !normalizarCodigo(codigoCiclo) ||
    !esGradoHistorial(contexto.grado)
  ) {
    return entrada;
  }

  return {
    ...entrada,
    registroId,
    cicloNombre,
    grado: contexto.grado,
    codigoCiclo,
  };
}

/**
 * Registra un centro a partir de la ficha de un registro concreto. La identidad
 * es el centro (comunidad + código), de modo que cambiar de vía o de ciclo
 * dentro de la misma ficha actualiza la entrada en vez de duplicarla.
 */
export function crearEntradaCentroDesdeRegistro(
  registro: RegistroParaHistorial,
  comunidadNombre: string,
): EntradaCentro | null {
  const base = crearEntradaCentroBase({
    comunidadId: registro.comunidadId,
    comunidadNombre,
    codigoCentro: registro.centro.codigoCentro,
    titulo: registro.centro.nombre,
    localidad: registro.localidad,
  });
  if (!base) return null;
  return conContextoRegistro(base, {
    registroId: registro.id,
    cicloNombre: registro.ciclo.nombre,
    grado: registro.ciclo.grado,
    codigoCiclo: registro.ciclo.codigoCiclo,
  });
}

/**
 * Registra un centro al que se ha llegado filtrando por su nombre (por ejemplo
 * desde el buscador global), sin una ficha de registro concreta.
 */
export function crearEntradaCentroDesdeFiltro(
  registro: RegistroParaHistorial,
  comunidadNombre: string,
): EntradaCentro | null {
  return crearEntradaCentroBase({
    comunidadId: registro.comunidadId,
    comunidadNombre,
    codigoCentro: registro.centro.codigoCentro,
    titulo: registro.centro.nombre,
    localidad: registro.localidad,
  });
}

function validarEntrada(bruto: unknown): EntradaHistorial | null {
  if (!esObjeto(bruto)) return null;

  if (bruto.tipo === "ciclo") {
    return crearEntradaCiclo({
      comunidadId: bruto.comunidadId,
      comunidadNombre: bruto.comunidadNombre,
      codigoCiclo: bruto.codigoCiclo,
      grado: bruto.grado,
      titulo: bruto.titulo,
      familia: bruto.familia,
    });
  }

  if (bruto.tipo === "centro") {
    const base = crearEntradaCentroBase({
      comunidadId: bruto.comunidadId,
      comunidadNombre: bruto.comunidadNombre,
      codigoCentro: bruto.codigoCentro,
      titulo: bruto.titulo,
      localidad: bruto.localidad,
    });
    if (!base) return null;
    return conContextoRegistro(base, {
      registroId: bruto.registroId,
      cicloNombre: bruto.cicloNombre,
      grado: bruto.grado,
      codigoCiclo: bruto.codigoCiclo,
    });
  }

  return null;
}

function recortarItems(candidatos: unknown[]): EntradaHistorial[] {
  const items: EntradaHistorial[] = [];
  const vistos = new Set<string>();
  const porTipo: Record<EntradaHistorial["tipo"], number> = { ciclo: 0, centro: 0 };

  for (const bruto of candidatos) {
    const entrada = validarEntrada(bruto);
    if (!entrada || vistos.has(entrada.id)) continue;
    if (porTipo[entrada.tipo] >= MAX_POR_TIPO) continue;
    vistos.add(entrada.id);
    porTipo[entrada.tipo] += 1;
    items.push(entrada);
    if (items.length >= MAX_HISTORIAL) break;
  }

  return items;
}

export function prepararBusqueda(consulta: string): BusquedaReciente | null {
  const limpia = limpiarTexto(consulta, MAX_CONSULTA);
  if (limpia.length < MIN_CONSULTA) return null;
  return { consulta: limpia, clave: limpia.toLocaleLowerCase("es-ES") };
}

function recortarBusquedas(candidatos: unknown[]): BusquedaReciente[] {
  const busquedas: BusquedaReciente[] = [];
  const claves = new Set<string>();

  for (const bruto of candidatos) {
    if (!esObjeto(bruto) || typeof bruto.consulta !== "string") continue;
    const preparada = prepararBusqueda(bruto.consulta);
    if (!preparada || claves.has(preparada.clave)) continue;
    claves.add(preparada.clave);
    busquedas.push(preparada);
    if (busquedas.length >= MAX_BUSQUEDAS) break;
  }

  return busquedas;
}

/**
 * Valida y normaliza cualquier valor leído de `localStorage`. Un JSON corrupto,
 * una versión desconocida o una entrada manipulada nunca rompen la aplicación:
 * se descartan y se conserva el resto.
 */
export function normalizarHistorial(bruto: unknown): HistorialReciente {
  if (!esObjeto(bruto) || bruto.v !== HISTORIAL_VERSION) return crearHistorialVacio();

  const activo = typeof bruto.activo === "boolean" ? bruto.activo : true;
  if (!activo) {
    return { v: HISTORIAL_VERSION, activo: false, items: [], busquedas: [] };
  }

  return {
    v: HISTORIAL_VERSION,
    activo: true,
    items: Array.isArray(bruto.items) ? recortarItems(bruto.items) : [],
    busquedas: Array.isArray(bruto.busquedas) ? recortarBusquedas(bruto.busquedas) : [],
  };
}

function almacenLocalPorDefecto(): AlmacenHistorial | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function leerHistorial(
  almacen: AlmacenHistorial | null = almacenLocalPorDefecto(),
): HistorialReciente {
  if (!almacen) return crearHistorialVacio();
  try {
    const raw = almacen.getItem(HISTORIAL_STORAGE_KEY);
    if (!raw) return crearHistorialVacio();
    return normalizarHistorial(JSON.parse(raw) as unknown);
  } catch {
    return crearHistorialVacio();
  }
}

/** Guarda el historial ya normalizado. Devuelve `false` si no hay almacenamiento. */
export function guardarHistorial(
  historial: HistorialReciente,
  almacen: AlmacenHistorial | null = almacenLocalPorDefecto(),
): boolean {
  if (!almacen) return false;
  try {
    almacen.setItem(HISTORIAL_STORAGE_KEY, JSON.stringify(normalizarHistorial(historial)));
    return true;
  } catch {
    return false;
  }
}

export function agregarEntrada(
  historial: HistorialReciente,
  entrada: EntradaHistorial,
): HistorialReciente {
  if (!historial.activo) return historial;
  const valida = validarEntrada(entrada);
  if (!valida) return historial;

  const items = recortarItems([valida, ...historial.items]);
  return { ...historial, items };
}

export function agregarBusqueda(
  historial: HistorialReciente,
  consulta: string,
): HistorialReciente {
  if (!historial.activo) return historial;
  const preparada = prepararBusqueda(consulta);
  if (!preparada) return historial;

  const primera = historial.busquedas[0];
  if (primera?.clave === preparada.clave && primera.consulta === preparada.consulta) {
    return historial;
  }

  const busquedas = [preparada, ...historial.busquedas.filter((b) => b.clave !== preparada.clave)]
    .slice(0, MAX_BUSQUEDAS);
  return { ...historial, busquedas };
}

export function quitarEntrada(historial: HistorialReciente, id: string): HistorialReciente {
  const items = historial.items.filter((item) => item.id !== id);
  return items.length === historial.items.length ? historial : { ...historial, items };
}

export function quitarBusqueda(historial: HistorialReciente, clave: string): HistorialReciente {
  const busquedas = historial.busquedas.filter((busqueda) => busqueda.clave !== clave);
  return busquedas.length === historial.busquedas.length
    ? historial
    : { ...historial, busquedas };
}

export function vaciarConsultas(historial: HistorialReciente): HistorialReciente {
  if (historial.items.length === 0 && historial.busquedas.length === 0) return historial;
  return { ...historial, items: [], busquedas: [] };
}

export function cambiarActivo(
  historial: HistorialReciente,
  activo: boolean,
): HistorialReciente {
  if (historial.activo === activo) return historial;
  if (activo) return { ...historial, activo: true };
  return { v: HISTORIAL_VERSION, activo: false, items: [], busquedas: [] };
}

export function construirHrefCiclo(
  entrada: Pick<EntradaCiclo, "comunidadId" | "codigoCiclo" | "grado">,
): string {
  return `/comunidades/${entrada.comunidadId}?q=${encodeURIComponent(entrada.codigoCiclo)}&grado=${entrada.grado}`;
}

export function construirHrefCentro(
  entrada: Pick<
    EntradaCentro,
    "comunidadId" | "registroId" | "codigoCiclo" | "grado" | "titulo"
  >,
): string {
  const partes: string[] = [];
  if (entrada.registroId) {
    partes.push(`registro=${encodeURIComponent(entrada.registroId)}`);
    if (entrada.codigoCiclo) partes.push(`q=${encodeURIComponent(entrada.codigoCiclo)}`);
    if (entrada.grado) partes.push(`grado=${entrada.grado}`);
  } else {
    partes.push(`q=${encodeURIComponent(entrada.titulo)}`);
  }
  return `/comunidades/${entrada.comunidadId}?${partes.join("&")}`;
}

export function construirHrefEntrada(entrada: EntradaHistorial): string {
  return entrada.tipo === "ciclo" ? construirHrefCiclo(entrada) : construirHrefCentro(entrada);
}

export function subtituloEntrada(entrada: EntradaHistorial): string {
  if (entrada.tipo === "ciclo") {
    return `${GRADO_LABEL[entrada.grado]} · ${entrada.comunidadNombre}`;
  }
  if (entrada.cicloNombre) {
    return `${entrada.cicloNombre} · ${entrada.localidad || entrada.comunidadNombre}`;
  }
  return `${entrada.localidad} · ${entrada.comunidadNombre}`;
}

/**
 * Decide qué consulta representa una URL de comunidad. Prioridad:
 * 1) ficha de registro válida (`?registro=`), 2) código de ciclo exacto
 * (`?q=` + grado opcional), 3) nombre de centro exacto y no ambiguo (`?q=`).
 *
 * Si un `?registro=` ya no existe pero la URL conserva `?q=` de respaldo, se
 * devuelve la consulta de ciclo para que el historial siga siendo útil.
 */
export function detectarConsultaDesdeUrl(
  params: { q?: string | null; grado?: string | null; registro?: string | null },
  registros: readonly RegistroParaHistorial[],
): ConsultaDetectada | null {
  const registroId = limpiarTexto(params.registro, 64);
  if (registroId) {
    const encontrado = registros.find((registro) => registro.id === registroId);
    if (encontrado) return { tipo: "centro", registro: encontrado };
  }

  const q = limpiarTexto(params.q, 200);
  const qNormalizada = normalizarCodigo(q);
  if (!qNormalizada) return null;

  const gradoParam = esGradoHistorial(params.grado) ? params.grado : null;
  const candidatos = gradoParam
    ? registros.filter((registro) => registro.ciclo.grado === gradoParam)
    : registros;

  const porCodigo = candidatos.filter(
    (registro) => normalizarCodigo(registro.ciclo.codigoCiclo) === qNormalizada,
  );
  if (porCodigo.length > 0) {
    const claves = new Set(
      porCodigo.map(
        (registro) =>
          `${registro.ciclo.grado}|${normalizarCodigo(registro.ciclo.codigoCiclo)}`,
      ),
    );
    if (claves.size !== 1) return null;
    const primero = porCodigo[0]!;
    return {
      tipo: "ciclo",
      codigoCiclo: primero.ciclo.codigoCiclo,
      grado: primero.ciclo.grado,
      titulo: primero.ciclo.nombre,
      familia: primero.ciclo.familiaProfesional,
    };
  }

  const porCentro = registros.filter(
    (registro) => normalizarCodigo(registro.centro.nombre) === qNormalizada,
  );
  if (porCentro.length > 0) {
    const codigos = new Set(
      porCentro.map((registro) => normalizarCodigo(registro.centro.codigoCentro)),
    );
    if (codigos.size !== 1) return null;
    return { tipo: "centro-filtro", registro: porCentro[0]! };
  }

  return null;
}
