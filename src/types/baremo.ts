import { z } from "zod";

import { ESTADOS_REGLA } from "./baremo-base";
import { ComunidadIdSchema, CURSO_REGEX } from "./fp";

export type {
  ComponenteAntiguedad,
  ComponenteBaremo,
  ComponenteMultiplicador,
  ComponenteNota,
  ComponenteOpcion,
  ComponentePuntosFijos,
  EnlaceNormativo,
  EstadoRegla,
  FuenteNormativa,
  GradoBaremo,
  IntegracionNota,
  MiNotaGuardada,
  OpcionFactor,
  OpcionPuntos,
  PasoBaremo,
  ReglaBaremo,
  ReglaGrado,
  ResultadoBaremo,
  TramoAntiguedad,
  ValoresBaremo,
  ViaBaremo,
} from "./baremo-base";

const enlaceSchema = z.object({
  texto: z.string().trim().min(2).max(120),
  url: z.string().url().max(600),
});

const baseComponente = {
  id: z
    .string()
    .trim()
    .regex(/^[a-z][a-zA-Z0-9]{1,31}$/, "id de componente no válido (camelCase, sin espacios)"),
  etiqueta: z.string().trim().min(4).max(180),
  ayuda: z.string().trim().min(4).max(500).optional(),
  enlace: enlaceSchema.optional(),
};

export const ComponenteBaremoSchema = z.discriminatedUnion("tipo", [
  z.object({
    ...baseComponente,
    tipo: z.literal("nota"),
    min: z.number().min(0).max(10).optional(),
    max: z.number().min(0).max(10).optional(),
    decimales: z.number().int().min(0).max(3).optional(),
  }),
  z.object({
    ...baseComponente,
    tipo: z.literal("opcion"),
    opciones: z
      .array(
        z.object({
          valor: z.string().trim().min(1).max(48),
          etiqueta: z.string().trim().min(1).max(200),
          puntos: z.number().min(0).max(100),
        }),
      )
      .min(2)
      .max(12),
  }),
  z.object({
    ...baseComponente,
    tipo: z.literal("antiguedad"),
    tramos: z
      .array(
        z.object({
          desdeAnios: z.number().int().min(0).max(80),
          hastaAnios: z.number().int().min(0).max(80).nullable(),
          etiqueta: z.string().trim().min(2).max(160),
          puntos: z.number().min(0).max(100),
        }),
      )
      .min(2)
      .max(8),
  }),
  z.object({
    ...baseComponente,
    tipo: z.literal("multiplicador"),
    baseId: z.string().trim().min(1).max(32),
    opciones: z
      .array(
        z.object({
          valor: z.string().trim().min(1).max(48),
          etiqueta: z.string().trim().min(1).max(220),
          factor: z.number().min(1).max(3),
        }),
      )
      .min(2)
      .max(4),
  }),
  z.object({
    ...baseComponente,
    tipo: z.literal("puntos_fijos"),
    puntos: z.number().min(0).max(100),
  }),
]);

export const ViaBaremoSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9-]{1,40}$/, "id de vía no válido (kebab-case)"),
  etiqueta: z.string().trim().min(4).max(180),
  descripcion: z.string().trim().min(4).max(400).optional(),
  componentes: z.array(ComponenteBaremoSchema).min(1).max(12),
});

export const ReglaGradoSchema = z
  .object({
    escalaMaxima: z.number().min(1).max(100),
    resumen: z.string().trim().min(4).max(400).optional(),
    avisos: z.array(z.string().trim().min(4).max(400)).max(8).optional(),
    integracionNota: z
      .object({
        permitida: z.boolean(),
        motivo: z.string().trim().min(4).max(400).optional(),
      })
      .optional(),
    vias: z.array(ViaBaremoSchema).min(1).max(8),
  })
  .superRefine((grado, ctx) => {
    const vias = new Set<string>();
    for (const [indiceVia, via] of grado.vias.entries()) {
      if (vias.has(via.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["vias", indiceVia, "id"],
          message: `vía duplicada: ${via.id}`,
        });
      }
      vias.add(via.id);

      const ids = new Set<string>();
      for (const [indiceComponente, componente] of via.componentes.entries()) {
        if (ids.has(componente.id)) {
          ctx.addIssue({
            code: "custom",
            path: ["vias", indiceVia, "componentes", indiceComponente, "id"],
            message: `componente duplicado en la vía ${via.id}: ${componente.id}`,
          });
        }
        ids.add(componente.id);

        if (componente.tipo === "antiguedad") {
          const tramos = [...componente.tramos].sort((a, b) => a.desdeAnios - b.desdeAnios);
          if (tramos[0]?.desdeAnios !== 0) {
            ctx.addIssue({
              code: "custom",
              path: ["vias", indiceVia, "componentes", indiceComponente, "tramos"],
              message: "los tramos de antigüedad deben empezar en 0 años",
            });
          }
          for (let i = 1; i < tramos.length; i += 1) {
            const anterior = tramos[i - 1]!;
            const actual = tramos[i]!;
            if (anterior.hastaAnios === null || actual.desdeAnios > anterior.hastaAnios + 1) {
              ctx.addIssue({
                code: "custom",
                path: ["vias", indiceVia, "componentes", indiceComponente, "tramos"],
                message: "los tramos de antigüedad deben ser contiguos",
              });
            }
          }
          if (tramos[tramos.length - 1]?.hastaAnios !== null) {
            ctx.addIssue({
              code: "custom",
              path: ["vias", indiceVia, "componentes", indiceComponente, "tramos"],
              message: "el último tramo de antigüedad debe estar abierto",
            });
          }
        }
      }

      for (const [indiceComponente, componente] of via.componentes.entries()) {
        if (componente.tipo !== "multiplicador") continue;
        const base = via.componentes.find((c) => c.id === componente.baseId);
        if (!base || base.tipo !== "nota") {
          ctx.addIssue({
            code: "custom",
            path: ["vias", indiceVia, "componentes", indiceComponente, "baseId"],
            message: `el multiplicador debe referirse a un componente de tipo nota de la misma vía (${componente.baseId})`,
          });
        }
      }
    }
  });

export const ReglaBaremoSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9-]+-\d{4}-\d{4}$/, "id de regla no válido (comunidad-curso)"),
    comunidadId: ComunidadIdSchema,
    curso: z.string().regex(CURSO_REGEX, "Curso con formato AAAA-AAAA"),
    version: z.string().trim().min(1).max(32),
    estado: z.enum(ESTADOS_REGLA),
    fechaVerificacion: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD")
      .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
        message: "La fecha no existe en el calendario",
      }),
    normativa: z
      .array(
        z.object({
          titulo: z.string().trim().min(4).max(260),
          url: z.string().url().max(600),
          fechaPublicacion: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD")
            .optional(),
          nota: z.string().trim().min(4).max(400).optional(),
        }),
      )
      .min(1, "La regla debe citar al menos una fuente oficial"),
    avisos: z.array(z.string().trim().min(4).max(400)).max(8).optional(),
    grados: z
      .object({
        basico: ReglaGradoSchema.optional(),
        medio: ReglaGradoSchema.optional(),
        superior: ReglaGradoSchema.optional(),
        especializacion: ReglaGradoSchema.optional(),
      })
      .refine((grados) => Object.values(grados).some(Boolean), {
        message: "La regla debe definir al menos un grado",
      }),
  })
  .superRefine((regla, ctx) => {
    if (!regla.id.startsWith(`${regla.comunidadId}-`)) {
      ctx.addIssue({
        code: "custom",
        path: ["id"],
        message: "El id de la regla debe empezar por el comunidadId",
      });
    }
  });

export type ReglaBaremoInput = z.input<typeof ReglaBaremoSchema>;
