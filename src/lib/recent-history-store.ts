import {
  HISTORIAL_STORAGE_KEY,
  agregarBusqueda,
  agregarEntrada,
  cambiarActivo,
  crearEntradaCentroDesdeFiltro,
  crearEntradaCentroDesdeRegistro,
  crearEntradaCiclo,
  crearHistorialVacio,
  guardarHistorial,
  leerHistorial,
  normalizarHistorial,
  quitarBusqueda,
  quitarEntrada,
  vaciarConsultas,
  type AlmacenHistorial,
  type DatosEntradaCiclo,
  type HistorialReciente,
  type RegistroParaHistorial,
} from "@/lib/recent-history";

/**
 * Pequeño store externo para el historial local. No es un provider de React:
 * solo lo importan los componentes que leen o registran consultas, así que las
 * páginas que no muestran historial no cargan nada extra. `useSyncExternalStore`
 * (en `hooks/use-recent-history.ts`) se encarga de la hidratación sin parpadeo.
 */
const HISTORIAL_SERVIDOR: HistorialReciente = crearHistorialVacio();

let cache: HistorialReciente | null = null;
const oyentes = new Set<() => void>();
let oyenteAlmacenActivo = false;

function almacenLocal(): AlmacenHistorial | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function emitir(): void {
  for (const oyente of [...oyentes]) oyente();
}

function alCambiarAlmacen(evento: StorageEvent): void {
  if (evento.key === null || evento.key === HISTORIAL_STORAGE_KEY) {
    cache = null;
    emitir();
  }
}

/** Snapshot estable para `useSyncExternalStore` en cliente. */
export function obtenerHistorial(): HistorialReciente {
  if (typeof window === "undefined") return HISTORIAL_SERVIDOR;
  if (!cache) cache = leerHistorial(almacenLocal());
  return cache;
}

/** Snapshot constante para SSR y para la primera pasada de hidratación. */
export function obtenerHistorialServidor(): HistorialReciente {
  return HISTORIAL_SERVIDOR;
}

export function suscribirHistorial(oyente: () => void): () => void {
  oyentes.add(oyente);
  if (typeof window !== "undefined" && !oyenteAlmacenActivo) {
    window.addEventListener("storage", alCambiarAlmacen);
    oyenteAlmacenActivo = true;
  }
  return () => {
    oyentes.delete(oyente);
    if (oyentes.size === 0 && typeof window !== "undefined" && oyenteAlmacenActivo) {
      window.removeEventListener("storage", alCambiarAlmacen);
      oyenteAlmacenActivo = false;
    }
  };
}

function aplicar(
  mutador: (historial: HistorialReciente) => HistorialReciente,
): HistorialReciente {
  const actual = obtenerHistorial();
  if (typeof window === "undefined") return actual;
  const siguiente = mutador(actual);
  if (siguiente === actual) return actual;

  cache = siguiente;
  guardarHistorial(siguiente, almacenLocal());
  emitir();
  return siguiente;
}

/* ───────────── Acciones de escritura (las usan los componentes) ───────────── */

export function registrarCiclo(datos: DatosEntradaCiclo): void {
  const entrada = crearEntradaCiclo(datos);
  if (entrada) aplicar((historial) => agregarEntrada(historial, entrada));
}

export function registrarCentroDesdeRegistro(
  registro: RegistroParaHistorial,
  comunidadNombre: string,
): void {
  const entrada = crearEntradaCentroDesdeRegistro(registro, comunidadNombre);
  if (entrada) aplicar((historial) => agregarEntrada(historial, entrada));
}

export function registrarCentroDesdeFiltro(
  registro: RegistroParaHistorial,
  comunidadNombre: string,
): void {
  const entrada = crearEntradaCentroDesdeFiltro(registro, comunidadNombre);
  if (entrada) aplicar((historial) => agregarEntrada(historial, entrada));
}

export function registrarBusqueda(consulta: string): void {
  aplicar((historial) => agregarBusqueda(historial, consulta));
}

export function borrarEntrada(id: string): void {
  aplicar((historial) => quitarEntrada(historial, id));
}

export function borrarBusqueda(clave: string): void {
  aplicar((historial) => quitarBusqueda(historial, clave));
}

export function vaciarHistorial(): void {
  aplicar((historial) => vaciarConsultas(historial));
}

export function establecerHistorialActivo(activo: boolean): void {
  aplicar((historial) => cambiarActivo(historial, activo));
}

/** Restaura una foto previa (solo para «Deshacer» en memoria durante 5 s). */
export function restaurarHistorial(historial: HistorialReciente): void {
  const normalizado = normalizarHistorial(historial);
  aplicar(() => normalizado);
}
