import type { ComunidadId, RegistroFP } from "./fp";

/**
 * Elemento guardado en «Mi lista de preferencias».
 * `clave` es estable entre cursos y adjudicaciones; `id` es el id del registro
 * capturado (para enlaces `?registro=` y para el comparador).
 */
export interface PreferenciaItem {
  clave: string;
  id: string;
  comunidadId: ComunidadId;
  comunidadNombre: string;
  registro: RegistroFP;
  capturadoEl: string;
}

/** Contenido persistido en `localStorage["cortefp-lista-v1"]`. */
export interface ListaGuardada {
  v: 1;
  items: PreferenciaItem[];
  /** claveNota -> nota en su escala (p. ej. { "10": 7.4, "madrid:28": 21.44 }). */
  notas: Record<string, number>;
  actualizadoEl: string;
}

export type ListaNoticeTipo =
  | "added"
  | "updated"
  | "removed"
  | "cleared"
  | "undone"
  | "full"
  | "imported"
  | "replaced"
  | "nota";

export interface ListaNotice {
  tipo: ListaNoticeTipo;
  mensaje: string;
  deshacer?: boolean;
}

export type EstadoListaLeida = "vacia" | "ok" | "migrada" | "corrupta" | "incompatible";

export interface ListaLeida {
  estado: EstadoListaLeida;
  items: PreferenciaItem[];
  notas: Record<string, number>;
}

export type ResultadoResolucion =
  | {
      clave: string;
      estado: "ok";
      comunidadNombre: string;
      registro: RegistroFP;
    }
  | {
      clave: string;
      estado: "no_disponible";
    };

export interface RespuestaListaApi {
  v: number;
  items: ResultadoResolucion[];
}

export type ResultadoDecodificacionUrl =
  | { estado: "vacia" }
  | { estado: "invalida" }
  | { estado: "version_desconocida"; version: string }
  | {
      estado: "ok";
      claves: string[];
      ignoradas: number;
      duplicadas: number;
      sobrantes: number;
    };
