import type { ComunidadId, EstadoAdmision, FamiliaProfesional, Grado, Modalidad, Turno } from "@/types/fp";

/** Radios permitidos por «Centros cerca de mí» (km en línea recta). */
export const RADIOS_KM = [10, 25, 50, 100] as const;
export type RadioKm = (typeof RADIOS_KM)[number];
export const RADIO_POR_DEFECTO: RadioKm = 25;

/** Precisión de la ubicación de un centro. */
export type PrecisionUbicacion = "centro" | "municipio" | "entidad";

export type TipoLocalidad = "municipio" | "cp" | "entidad";

/** Origen de una búsqueda «cerca de mí» (municipio, código postal o entidad). */
export interface LocalidadCerca {
  /** Identificador estable y compartible: `m-28079`, `cp-28001`, `e-2521103`. */
  id: string;
  tipo: TipoLocalidad;
  nombre: string;
  provincia: string;
  comunidadId: ComunidadId | null;
  lat: number;
  lon: number;
  /** Texto secundario para el desplegable (p. ej. «Madrid · Comunidad de Madrid»). */
  detalle?: string;
}

export interface OfertaCerca {
  /** `id` del registro representativo (el de menor corte) para abrir la ficha. */
  registroId: string;
  ciclo: string;
  codigoCiclo: string;
  grado: Grado;
  familiaProfesional: FamiliaProfesional;
  modalidad: Modalidad;
  turno: Turno;
  curso: string;
  /** Nota mínima y máxima entre las vías/cupos agrupados (null si no hay corte numérico). */
  notaMin: number | null;
  notaMax: number | null;
  escalaMaxima: number;
  estado: EstadoAdmision;
  /** Número de filas (vías/cupos/adjudicaciones) agrupadas en esta oferta. */
  vias: number;
}

export interface CentroCerca {
  comunidadId: ComunidadId;
  comunidadNombre: string;
  codigoCentro: string;
  nombre: string;
  localidad: string;
  provincia: string;
  lat: number;
  lon: number;
  precision: PrecisionUbicacion;
  distanciaKm: number;
  ofertas: OfertaCerca[];
  ofertasTotal: number;
}

export interface CoberturaCerca {
  centros: number;
  conUbicacion: number;
  exactos: number;
  municipio: number;
  entidad: number;
  sinUbicacion: number;
}

export interface RespuestaCerca {
  origen: {
    id: string | null;
    tipo: TipoLocalidad | "geolocalizacion";
    nombre: string;
    provincia: string;
    comunidadId: ComunidadId | null;
    lat: number;
    lon: number;
  };
  radioKm: RadioKm;
  totales: {
    centrosEnRadio: number;
    centrosMostrados: number;
    ofertas: number;
    pagina: number;
    paginas: number;
    hayMas: boolean;
  };
  cobertura: CoberturaCerca;
  comunidades: Record<string, string>;
  centros: CentroCerca[];
  avisos: {
    sinUbicacionEnCatalogo: number;
  };
}

export interface RespuestaLocalidades {
  items: LocalidadCerca[];
}
