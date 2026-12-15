/**
 * Tipos del motor de baremo, sin dependencias de Zod ni de Node.
 * Se separan de `types/baremo.ts` para que la página de la calculadora pueda
 * importarlos en cliente sin arrastrar los esquemas de validación al navegador.
 */
import { GRADOS } from "./fp-base";

export type GradoBaremo = (typeof GRADOS)[number];

export const CURSO_BAREMO_ACTUAL = "2026-2027" as const;

export const ESTADOS_REGLA = ["verificado", "pendiente_verificacion"] as const;
export type EstadoRegla = (typeof ESTADOS_REGLA)[number];

export interface EnlaceNormativo {
  texto: string;
  url: string;
}

interface ComponenteBase {
  id: string;
  etiqueta: string;
  ayuda?: string;
  enlace?: EnlaceNormativo;
}

export interface ComponenteNota extends ComponenteBase {
  tipo: "nota";
  min?: number;
  max?: number;
  decimales?: number;
}

export interface OpcionPuntos {
  valor: string;
  etiqueta: string;
  puntos: number;
}

export interface ComponenteOpcion extends ComponenteBase {
  tipo: "opcion";
  opciones: OpcionPuntos[];
}

export interface TramoAntiguedad {
  /** Años transcurridos desde la obtención del título: 0 = mismo año. */
  desdeAnios: number;
  /** null = sin límite superior. */
  hastaAnios: number | null;
  etiqueta: string;
  puntos: number;
}

export interface ComponenteAntiguedad extends ComponenteBase {
  tipo: "antiguedad";
  tramos: TramoAntiguedad[];
}

export interface OpcionFactor {
  valor: string;
  etiqueta: string;
  factor: number;
}

export interface ComponenteMultiplicador extends ComponenteBase {
  tipo: "multiplicador";
  /** id del componente `nota` sobre el que se aplica el factor. */
  baseId: string;
  opciones: OpcionFactor[];
}

export interface ComponentePuntosFijos extends ComponenteBase {
  tipo: "puntos_fijos";
  puntos: number;
}

export type ComponenteBaremo =
  | ComponenteNota
  | ComponenteOpcion
  | ComponenteAntiguedad
  | ComponenteMultiplicador
  | ComponentePuntosFijos;

export interface ViaBaremo {
  id: string;
  etiqueta: string;
  descripcion?: string;
  componentes: ComponenteBaremo[];
}

export interface IntegracionNota {
  permitida: boolean;
  motivo?: string;
}

export interface ReglaGrado {
  escalaMaxima: number;
  /** Frase corta que resume el baremo de este grado. */
  resumen?: string;
  avisos?: string[];
  integracionNota?: IntegracionNota;
  vias: ViaBaremo[];
}

export interface FuenteNormativa {
  titulo: string;
  url: string;
  fechaPublicacion?: string;
  nota?: string;
}

export interface ReglaBaremo {
  schemaVersion: 1;
  id: string;
  comunidadId: string;
  curso: string;
  version: string;
  estado: EstadoRegla;
  fechaVerificacion: string;
  normativa: FuenteNormativa[];
  avisos?: string[];
  grados: Partial<Record<GradoBaremo, ReglaGrado>>;
}

/** Valores del formulario tal y como llegan del estado/URL (strings). */
export type ValoresBaremo = Record<string, string>;

export interface PasoBaremo {
  componenteId: string;
  etiqueta: string;
  detalle: string;
  puntos: number;
}

export interface ResultadoBaremo {
  estado: "ok" | "incompleto" | "no_aplicable";
  reglaId: string;
  comunidadId: string;
  curso: string;
  grado: GradoBaremo | null;
  viaId: string | null;
  total: number;
  escalaMaxima: number;
  maximoVia: number;
  pasos: PasoBaremo[];
  /** ids de componentes sin completar. */
  faltan: string[];
  /** mensajes de validación por id de componente. */
  errores: Record<string, string>;
  avisos: string[];
}

/** Resumen que se guarda como «mi nota» en localStorage. */
export interface MiNotaGuardada {
  version: 1;
  valor: number;
  escala: number;
  comunidadId: string;
  grado: GradoBaremo;
  origen: "calculadora";
  reglaId: string;
  curso: string;
  maximoVia: number;
  actualizadoEn: string;
}

export const MI_NOTA_STORAGE_KEY = "cortefp-mi-nota-v1";
export const MI_NOTA_EVENT = "cortefp:minota";
