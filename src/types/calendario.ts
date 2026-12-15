import { z } from "zod";

import {
  ESTADOS_VERIFICACION_CALENDARIO,
  PRECISIONES_FECHA_CALENDARIO,
  PROCESOS_ADMISION,
  TIPOS_FASE_CALENDARIO,
} from "./calendario-base";
import { COMUNIDAD_IDS, CURSO_REGEX, FECHA_ISO_REGEX, GRADOS, MODALIDADES } from "./fp-base";
import type { ComunidadId } from "./fp";

export const fechaCalendarioISO = z
  .string()
  .regex(FECHA_ISO_REGEX, "Usa el formato AAAA-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
    message: "La fecha no existe en el calendario",
  });

const HoraSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Usa el formato HH:MM en hora de Madrid (24 h)");

const UrlHttpsSchema = z
  .string()
  .trim()
  .url("La URL de la fuente no es válida")
  .max(700)
  .refine((valor) => /^https:\/\//i.test(valor), "La URL de la fuente debe usar https://");

/** Fuente oficial de un curso o, si cambia, de una fase concreta. */
export const FuenteCalendarioSchema = z.object({
  nombre: z.string().trim().min(3, "Indica el organismo o portal oficial").max(180),
  url: UrlHttpsSchema,
  /** Documento oficial concreto (resolución, instrucciones, PDF) cuando existe. */
  documentoUrl: UrlHttpsSchema.optional(),
  /** Fecha (AAAA-MM-DD) en la que una persona comprobó la fuente por última vez. */
  fechaVerificacion: fechaCalendarioISO,
});
export type FuenteCalendario = z.infer<typeof FuenteCalendarioSchema>;

export const FaseCalendarioSchema = z
  .object({
    /** Identificador estable y único dentro del archivo: minúsculas, números y guiones. */
    id: z
      .string()
      .trim()
      .min(3)
      .max(90)
      .regex(/^[a-z0-9][a-z0-9-]*$/, "Usa minúsculas, números y guiones"),
    tipo: z.enum(TIPOS_FASE_CALENDARIO),
    titulo: z.string().trim().min(4).max(140),
    descripcion: z.string().trim().max(600).optional(),
    /** Redacción literal o aclaración cuando la fecha es aproximada o abierta. */
    notaPrecision: z.string().trim().min(3).max(180).optional(),
    colectivo: z.string().trim().min(2).max(60).default("General"),
    /** Vacío = todas las enseñanzas (no se filtra por nivel). */
    niveles: z.array(z.enum(GRADOS)).max(4).default([]),
    modalidad: z.enum(MODALIDADES).nullable().default(null),
    proceso: z.enum(PROCESOS_ADMISION).default("ordinario"),
    fechaInicio: fechaCalendarioISO,
    /** `null` solo cuando la fuente no publica fecha de cierre (precisión «abierta»). */
    fechaFin: fechaCalendarioISO.nullable(),
    horaInicio: HoraSchema.nullable().optional(),
    horaFin: HoraSchema.nullable().optional(),
    precision: z.enum(PRECISIONES_FECHA_CALENDARIO).default("dia_completo"),
    /** Fuente específica de la fase; si falta, hereda la del curso. */
    fuente: FuenteCalendarioSchema.optional(),
  })
  .superRefine((fase, ctx) => {
    if (new Set(fase.niveles).size !== fase.niveles.length) {
      ctx.addIssue({
        code: "custom",
        path: ["niveles"],
        message: "Hay niveles duplicados en la fase",
      });
    }

    if (fase.precision === "abierta") {
      if (fase.fechaFin !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["fechaFin"],
          message: "Una fase abierta (sin cierre publicado) debe llevar fechaFin: null",
        });
      }
    } else if (fase.fechaFin === null) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaFin"],
        message: "Indica fechaFin o usa la precisión «abierta»",
      });
    }

    if (fase.fechaFin !== null && fase.fechaFin < fase.fechaInicio) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaFin"],
        message: "fechaFin no puede ser anterior a fechaInicio",
      });
    }

    const tieneHora = Boolean(fase.horaInicio || fase.horaFin);
    if (fase.precision === "con_hora" && !tieneHora) {
      ctx.addIssue({
        code: "custom",
        path: ["precision"],
        message: "La precisión «con_hora» exige horaInicio o horaFin",
      });
    }
    if (fase.precision !== "con_hora" && tieneHora) {
      ctx.addIssue({
        code: "custom",
        path: ["precision"],
        message: "Solo las fases con precisión «con_hora» pueden indicar horaInicio o horaFin",
      });
    }
    if (
      fase.horaInicio &&
      fase.horaFin &&
      fase.horaFin <= fase.horaInicio &&
      fase.fechaInicio === fase.fechaFin
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["horaFin"],
        message: "horaFin debe ser posterior a horaInicio cuando la fase empieza y termina el mismo día",
      });
    }

    if (fase.precision === "aproximada" && !fase.notaPrecision) {
      ctx.addIssue({
        code: "custom",
        path: ["notaPrecision"],
        message: "Las fechas aproximadas deben reproducir la redacción de la fuente en notaPrecision",
      });
    }
  });
export type FaseCalendario = z.infer<typeof FaseCalendarioSchema>;
export type FaseCalendarioInput = z.input<typeof FaseCalendarioSchema>;

export const CursoCalendarioSchema = z
  .object({
    curso: z.string().regex(CURSO_REGEX, "Curso con formato AAAA-AAAA (ej. 2026-2027)"),
    estadoVerificacion: z.enum(ESTADOS_VERIFICACION_CALENDARIO),
    /** Fecha de publicación oficial de la convocatoria o resolución, si consta. */
    fechaPublicacionOficial: fechaCalendarioISO.optional(),
    /** Fecha de la última modificación oficial conocida del calendario. */
    fechaUltimaModificacionOficial: fechaCalendarioISO.optional(),
    fuente: FuenteCalendarioSchema,
    /** Alcance, avisos de modificación o notas editoriales honestas. */
    notas: z.string().trim().max(900).optional(),
    fases: z.array(FaseCalendarioSchema).max(80),
  })
  .superRefine((cursoCalendario, ctx) => {
    const [inicio, fin] = cursoCalendario.curso.split("-").map(Number);
    if (fin !== inicio + 1) {
      ctx.addIssue({
        code: "custom",
        path: ["curso"],
        message: "Los dos años del curso deben ser consecutivos (ej. 2026-2027)",
      });
    }

    if (cursoCalendario.estadoVerificacion === "verificado" && cursoCalendario.fases.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["fases"],
        message: "Un curso verificado debe incluir al menos una fase",
      });
    }
    if (
      cursoCalendario.estadoVerificacion === "pendiente_publicacion_oficial" &&
      cursoCalendario.fases.length > 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fases"],
        message:
          "Un curso pendiente de publicación oficial no puede incluir fechas; no copies las del curso anterior",
      });
    }

    const verificacion = cursoCalendario.fuente.fechaVerificacion;
    if (
      cursoCalendario.fechaPublicacionOficial &&
      cursoCalendario.fechaPublicacionOficial > verificacion
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaPublicacionOficial"],
        message: "La fecha de publicación oficial no puede ser posterior a la fecha de verificación",
      });
    }
    if (
      cursoCalendario.fechaUltimaModificacionOficial &&
      cursoCalendario.fechaUltimaModificacionOficial > verificacion
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaUltimaModificacionOficial"],
        message:
          "La fecha de modificación oficial no puede ser posterior a la fecha de verificación",
      });
    }
    if (
      cursoCalendario.fechaPublicacionOficial &&
      cursoCalendario.fechaUltimaModificacionOficial &&
      cursoCalendario.fechaUltimaModificacionOficial < cursoCalendario.fechaPublicacionOficial
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaUltimaModificacionOficial"],
        message: "La modificación oficial no puede ser anterior a la publicación oficial",
      });
    }
  });
export type CursoCalendario = z.infer<typeof CursoCalendarioSchema>;
export type CursoCalendarioInput = z.input<typeof CursoCalendarioSchema>;

/** Archivo `data/calendario/<slug>.json`: un archivo por comunidad. */
export const ArchivoCalendarioCcaaSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    comunidadId: z.enum(COMUNIDAD_IDS),
    cursos: z.array(CursoCalendarioSchema).min(1).max(6),
  })
  .superRefine((archivo, ctx) => {
    const cursosVistos = new Set<string>();
    archivo.cursos.forEach((curso, cursoIndex) => {
      if (cursosVistos.has(curso.curso)) {
        ctx.addIssue({
          code: "custom",
          path: ["cursos", cursoIndex, "curso"],
          message: `Curso duplicado: ${curso.curso}`,
        });
      }
      cursosVistos.add(curso.curso);
    });

    const idsVistos = new Map<string, string>();
    archivo.cursos.forEach((curso, cursoIndex) => {
      curso.fases.forEach((fase, faseIndex) => {
        const anterior = idsVistos.get(fase.id);
        if (anterior) {
          ctx.addIssue({
            code: "custom",
            path: ["cursos", cursoIndex, "fases", faseIndex, "id"],
            message: `id de fase duplicado: ${fase.id} (ya usado en ${anterior})`,
          });
        } else {
          idsVistos.set(fase.id, curso.curso);
        }
      });
    });
  });
export type ArchivoCalendarioCcaa = z.infer<typeof ArchivoCalendarioCcaaSchema>;
export type ArchivoCalendarioCcaaInput = z.input<typeof ArchivoCalendarioCcaaSchema>;

export type ArchivoCalendario<T> =
  | { estado: "ok"; data: T }
  | { estado: "inexistente" }
  | { estado: "invalido"; errores: string[] };

/** Vista serializable que consumen las páginas y el explorador cliente. */
export interface CalendarioComunidad {
  id: ComunidadId;
  nombre: string;
  color: string;
  portalAdmision: { nombre: string; url: string };
  /** true si existe un `data/calendario/<slug>.json` válido para la comunidad. */
  tieneCalendario: boolean;
  /** Cursos ordenados del más reciente al más antiguo. */
  cursos: CursoCalendario[];
}

export interface ResumenCalendario {
  territorios: number;
  conCalendario: number;
  conPendiente: number;
  fasesVerificadas: number;
  ultimaVerificacion: string | null;
}
