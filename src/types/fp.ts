import { z } from "zod";

/**
 * Comunidades y ciudades autónomas. El slug es el identificador estable que
 * conecta metadatos, archivos de datos (`data/ccaa/<slug>.json`) y rutas web.
 */
export const COMUNIDAD_IDS = [
  "andalucia",
  "aragon",
  "asturias",
  "baleares",
  "canarias",
  "cantabria",
  "castilla-y-leon",
  "castilla-la-mancha",
  "cataluna",
  "comunidad-valenciana",
  "extremadura",
  "galicia",
  "madrid",
  "murcia",
  "navarra",
  "pais-vasco",
  "la-rioja",
  "ceuta",
  "melilla",
] as const;

export const ComunidadIdSchema = z.enum(COMUNIDAD_IDS);
export type ComunidadId = z.infer<typeof ComunidadIdSchema>;

export const GRADOS = ["basico", "medio", "superior", "especializacion"] as const;
export const GradoSchema = z.enum(GRADOS);
export type Grado = z.infer<typeof GradoSchema>;

/**
 * Familias profesionales del catálogo de TodoFP.
 * Son 26 familias consolidadas más «Inteligencia Artificial y Data», la nueva
 * familia aprobada en 2025 y ya publicada por TodoFP. Se aceptan las 27 para no
 * rechazar datos oficiales reales; la interfaz las etiqueta convenientemente.
 */
export const FAMILIAS_PROFESIONALES = [
  "Actividades Físicas y Deportivas",
  "Administración y Gestión",
  "Agraria",
  "Artes Gráficas",
  "Artes y Artesanías",
  "Comercio y Marketing",
  "Edificación y Obra Civil",
  "Electricidad y Electrónica",
  "Energía y Agua",
  "Fabricación Mecánica",
  "Hostelería y Turismo",
  "Imagen Personal",
  "Imagen y Sonido",
  "Industrias Alimentarias",
  "Industrias Extractivas",
  "Informática y Comunicaciones",
  "Instalación y Mantenimiento",
  "Inteligencia Artificial y Data",
  "Madera, Mueble y Corcho",
  "Marítimo-Pesquera",
  "Química",
  "Sanidad",
  "Seguridad y Medio Ambiente",
  "Servicios Socioculturales y a la Comunidad",
  "Textil, Confección y Piel",
  "Transporte y Mantenimiento de Vehículos",
  "Vidrio y Cerámica",
] as const;

export const FamiliaProfesionalSchema = z.enum(FAMILIAS_PROFESIONALES);
export type FamiliaProfesional = z.infer<typeof FamiliaProfesionalSchema>;

export const FAMILIA_EMERGENTE: FamiliaProfesional = "Inteligencia Artificial y Data";

export const MODALIDADES = ["presencial", "semipresencial", "distancia", "dual"] as const;
export const ModalidadSchema = z.enum(MODALIDADES);
export type Modalidad = z.infer<typeof ModalidadSchema>;

export const TURNOS = ["manana", "tarde", "nocturno"] as const;
export const TurnoSchema = z.enum(TURNOS);
export type Turno = z.infer<typeof TurnoSchema>;

export const TITULARIDADES = ["publico", "concertado"] as const;
export const TitularidadSchema = z.enum(TITULARIDADES);
export type Titularidad = z.infer<typeof TitularidadSchema>;

export const ESTADOS_ADMISION = [
  "con_corte",
  "sin_corte_vacantes",
  "por_prioridad",
  "sin_datos_publicados",
] as const;
export const EstadoAdmisionSchema = z.enum(ESTADOS_ADMISION);
export type EstadoAdmision = z.infer<typeof EstadoAdmisionSchema>;

export const CURSO_REGEX = /^\d{4}-\d{4}$/;
export const FECHA_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const fechaISO = z
  .string()
  .regex(FECHA_ISO_REGEX, "Usa el formato AAAA-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
    message: "La fecha no existe en el calendario",
  });

export const FuenteSchema = z.object({
  nombre: z.string().trim().min(3, "Indica el organismo o portal de origen").max(180),
  url: z.string().url("La URL de la fuente no es válida").max(600),
  fechaActualizacion: fechaISO,
});
export type Fuente = z.infer<typeof FuenteSchema>;

const UrlHttpSchema = z
  .string()
  .trim()
  .url("La URL no es válida")
  .max(600)
  .refine((valor) => /^https?:\/\//i.test(valor), "La URL debe empezar por http:// o https://");

export const CentroSchema = z.object({
  nombre: z.string().trim().min(3).max(180),
  codigoCentro: z.string().trim().min(3, "Código de centro demasiado corto").max(24),
  titularidad: TitularidadSchema,
  /** [longitud, latitud] en WGS84. Opcional: solo si el portal publica coordenadas. */
  coordenadas: z
    .tuple([z.number().min(-20).max(6), z.number().min(27).max(45)])
    .optional(),
  /** Web oficial del centro, si se conoce. */
  web: UrlHttpSchema.optional(),
});
export type Centro = z.infer<typeof CentroSchema>;

export const CicloSchema = z.object({
  nombre: z.string().trim().min(4).max(200),
  codigoCiclo: z.string().trim().min(2).max(24),
  grado: GradoSchema,
  familiaProfesional: FamiliaProfesionalSchema,
  modalidad: ModalidadSchema,
  turno: TurnoSchema,
  /** Página concreta del ciclo en la web del centro, si existe. */
  webCiclo: UrlHttpSchema.optional(),
});
export type Ciclo = z.infer<typeof CicloSchema>;

export const HistoricoItemSchema = z.object({
  curso: z.string().regex(CURSO_REGEX, "Curso con formato AAAA-AAAA (ej. 2024-2025)"),
  notaCorte: z.number().finite().min(0).max(100).nullable(),
});
export type HistoricoItem = z.infer<typeof HistoricoItemSchema>;

export const AdmisionSchema = z.object({
  curso: z.string().regex(CURSO_REGEX, "Curso con formato AAAA-AAAA (ej. 2025-2026)"),
  adjudicacion: z.string().trim().min(2).max(80),
  viaAcceso: z.string().trim().min(2).max(100),
  notaCorte: z.number().finite().min(0).max(100).nullable(),
  escalaMaxima: z.number().finite().min(1).max(100).default(10),
  estado: EstadoAdmisionSchema,
  historico: z.array(HistoricoItemSchema).max(12).optional(),
  fuente: FuenteSchema,
});
export type Admision = z.infer<typeof AdmisionSchema>;

export const RegistroAdmisionSchema = z
  .object({
    comunidadId: ComunidadIdSchema,
    provincia: z.string().trim().min(2).max(80),
    localidad: z.string().trim().min(2).max(120),
    centro: CentroSchema,
    ciclo: CicloSchema,
    admision: AdmisionSchema,
  })
  .superRefine((registro, ctx) => {
    const { admision } = registro;

    if (admision.estado === "con_corte") {
      if (admision.notaCorte === null) {
        ctx.addIssue({
          code: "custom",
          path: ["admision", "notaCorte"],
          message: "El estado «con_corte» exige una nota numérica",
        });
      }
    } else if (admision.notaCorte !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["admision", "notaCorte"],
        message: `El estado «${admision.estado}» debe llevar notaCorte: null`,
      });
    }

    if (
      admision.notaCorte !== null &&
      (admision.notaCorte < 0 || admision.notaCorte > admision.escalaMaxima)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["admision", "notaCorte"],
        message: `La nota debe estar entre 0 y ${admision.escalaMaxima} (escalaMaxima)`,
      });
    }

    admision.historico?.forEach((item, index) => {
      if (item.notaCorte !== null && item.notaCorte > admision.escalaMaxima) {
        ctx.addIssue({
          code: "custom",
          path: ["admision", "historico", index, "notaCorte"],
          message: `La nota histórica supera la escala máxima (${admision.escalaMaxima})`,
        });
      }
    });

    if (admision.historico && new Set(admision.historico.map((h) => h.curso)).size !== admision.historico.length) {
      ctx.addIssue({
        code: "custom",
        path: ["admision", "historico"],
        message: "Hay cursos duplicados en el histórico",
      });
    }
  });

export type RegistroAdmision = z.infer<typeof RegistroAdmisionSchema>;

/**
 * Archivo normalizado por comunidad: `data/ccaa/<slug>.json`.
 * `isSampleData: true` marca de forma inequívoca los datos de demostración.
 */
export const OrigenCompilacionSchema = z.object({
  nombre: z.string().trim().min(3).max(220),
  url: z.string().url().max(600),
  fechaRecopilacion: fechaISO,
});
export type OrigenCompilacion = z.infer<typeof OrigenCompilacionSchema>;

export const DatasetComunidadSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    comunidadId: ComunidadIdSchema,
    isSampleData: z.boolean().default(false),
    fechaImportacion: fechaISO.optional(),
    /** Referencia oficial de la comunidad (admisión / notas de corte). */
    fuenteGeneral: FuenteSchema.optional(),
    /** Trazabilidad de la recopilación inicial (fuente pública compilada). */
    origenCompilacion: OrigenCompilacionSchema.optional(),
    registros: z.array(RegistroAdmisionSchema).min(1, "El dataset no contiene registros"),
  })
  .superRefine((dataset, ctx) => {
    dataset.registros.forEach((registro, index) => {
      if (registro.comunidadId !== dataset.comunidadId) {
        ctx.addIssue({
          code: "custom",
          path: ["registros", index, "comunidadId"],
          message: `El registro pertenece a «${registro.comunidadId}» y el archivo declara «${dataset.comunidadId}»`,
        });
      }
    });
  });

export type DatasetComunidad = z.infer<typeof DatasetComunidadSchema>;
export type DatasetComunidadInput = z.input<typeof DatasetComunidadSchema>;

/** Registro enriquecido que consume la interfaz. */
export type RegistroFP = RegistroAdmision & {
  id: string;
  isSampleData: boolean;
};

export type ArchivoCcaa<T> =
  | { estado: "ok"; data: T }
  | { estado: "inexistente" }
  | { estado: "invalido"; errores: string[] };

/* ───────────────────────── Resúmenes y filtros ───────────────────────── */

export type MetricaMapa = "todos" | "superior" | "medio";

export interface RangoNotas {
  min: number;
  max: number;
  /** Escala en la que se expresan min y max. */
  escalaMaxima: number;
  /** true si se han normalizado notas de escalas distintas a base 10. */
  normalizado: boolean;
}

export interface ResumenGrado {
  ciclos: number;
  registros: number;
  centros: number;
  rango: RangoNotas | null;
}

export interface CicloDestacadoComunidad {
  nombre: string;
  codigoCiclo: string;
  grado: Grado;
  centros: number;
  registros: number;
}

export interface ResumenComunidad {
  id: ComunidadId;
  nombre: string;
  nombreOficial: string;
  tieneDatos: boolean;
  isSampleData: boolean;
  totalRegistros: number;
  totalCiclos: number;
  totalCentros: number;
  registrosConCorte: number;
  curso: string | null;
  fechaActualizacion: string | null;
  porGrado: Record<Grado, ResumenGrado>;
  rangoGeneral: RangoNotas | null;
  /** Tres ciclos con más centros publicados (oferta, no demanda). */
  destacados: CicloDestacadoComunidad[];
  urlPortal: string;
  /** Página oficial de admisión o de notas de corte de la comunidad. */
  urlAdmision: string;
  nombrePortalAdmision: string;
  /** false cuando la comunidad no publica listados públicos de corte por ciclo. */
  notasPublicas: boolean;
}

export interface ResumenMetrica {
  ciclos: number;
  registros: number;
  centros: number;
  rango: RangoNotas | null;
}

export interface FiltrosComunidad {
  q: string;
  grado: Grado | null;
  familia: FamiliaProfesional | null;
  provincia: string | null;
  localidad: string | null;
  viaAcceso: string | null;
  modalidad: Modalidad | null;
  turno: Turno | null;
}

/**
 * Opciones que aún tendrían al menos un resultado si se eligieran, teniendo en
 * cuenta el resto de filtros activos. Sirve para desactivar opciones con 0.
 */
export interface DisponibilidadFiltros {
  grados: Set<Grado>;
  familias: Set<FamiliaProfesional>;
  provincias: Set<string>;
  localidades: Set<string>;
  viasAcceso: Set<string>;
  modalidades: Set<Modalidad>;
  turnos: Set<Turno>;
}

export type EstadoComparacionNota = "verde" | "ambar" | "rojo" | "sin_corte" | "inactivo";

export interface ComparacionNota {
  estado: EstadoComparacionNota;
  /** Diferencia (nota del usuario − nota de corte) en la escala del registro. */
  diferencia: number | null;
  etiqueta: string;
  detalle: string;
}

export interface OpcionesFiltro {
  provincias: string[];
  localidadesPorProvincia: Record<string, string[]>;
  familias: FamiliaProfesional[];
  viasAcceso: string[];
  modalidades: Modalidad[];
  turnos: Turno[];
  grados: Grado[];
  /** Escala más frecuente en el conjunto (o la del grado seleccionado). */
  escalaPredominante: number;
  /** Escala más frecuente para cada grado cuando un archivo mezcla baremos. */
  escalasPorGrado: Partial<Record<Grado, number>>;
  cursos: string[];
  adjudicaciones: string[];
}

export type SearchItemType = "ciclo" | "centro" | "localidad" | "familia" | "comunidad";

export interface SearchIndexItem {
  id: string;
  tipo: SearchItemType;
  titulo: string;
  subtitulo: string;
  href: string;
  keywords: string;
  comunidadId?: ComunidadId;
  grado?: Grado;
  isSampleData?: boolean;
}

export interface CicloDestacado {
  key: string;
  nombre: string;
  codigoCiclo: string;
  grado: Grado;
  familiaProfesional: FamiliaProfesional;
  registros: number;
  centros: number;
  comunidades: { id: ComunidadId; nombre: string }[];
  comunidadPrincipal: ComunidadId;
  rango: RangoNotas | null;
  isSampleData: boolean;
}

/** Versión compacta de un ciclo para la home (sin listas de comunidades repetidas). */
export interface CicloHome {
  nombre: string;
  codigoCiclo: string;
  grado: Grado;
  familiaProfesional: FamiliaProfesional;
  centros: number;
  comunidades: number;
  comunidadPrincipal: ComunidadId;
  rango: RangoNotas | null;
}

export interface ResumenFamilia {
  nombre: FamiliaProfesional;
  ciclos: number;
  registros: number;
  comunidades: number;
}

/* ───────────────────────── Catálogo oficial de TodoFP ───────────────────────── */

export const CicloOficialSchema = z.object({
  id: z.string().min(3),
  nombre: z.string().trim().min(4),
  grado: GradoSchema,
  familiaProfesional: FamiliaProfesionalSchema,
  urlTodoFp: z.string().url(),
  urlDondeEstudiar: z.string().url().optional(),
  urlRealDecreto: z.string().url().optional(),
});
export type CicloOficial = z.infer<typeof CicloOficialSchema>;

export const CatalogoCiclosSchema = z
  .object({
    schemaVersion: z.literal(1),
    fuente: FuenteSchema,
    total: z.number().int().nonnegative(),
    ciclos: z.array(CicloOficialSchema).min(1),
  })
  .superRefine((catalogo, ctx) => {
    if (catalogo.total !== catalogo.ciclos.length) {
      ctx.addIssue({
        code: "custom",
        path: ["total"],
        message: `total (${catalogo.total}) no coincide con los ciclos listados (${catalogo.ciclos.length})`,
      });
    }
    const ids = new Set<string>();
    catalogo.ciclos.forEach((ciclo, index) => {
      if (ids.has(ciclo.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["ciclos", index, "id"],
          message: `id de ciclo duplicado: ${ciclo.id}`,
        });
      }
      ids.add(ciclo.id);
    });
  });
export type CatalogoCiclos = z.infer<typeof CatalogoCiclosSchema>;

/** Ciclo del catálogo oficial enriquecido con la disponibilidad de notas de corte. */
export interface CicloCatalogo extends CicloOficial {
  /** Nombre oficial limpio de sufijos como «(Acceso GS)». */
  nombreMostrar: string;
  /** Nombre sin el prefijo de nivel («Técnico Superior en…»). */
  nombreCorto: string;
  disponible: boolean;
  comunidades: { id: ComunidadId; nombre: string; registros: number }[];
  totalRegistros: number;
  totalCentros: number;
  /** Comunidad con más registros para este ciclo. */
  comunidadPrincipal?: ComunidadId;
  /** Código/clave del ciclo en esa comunidad para enlazar a su oferta. */
  consulta?: string;
}

export interface ResumenCatalogo {
  total: number;
  conNotas: number;
  sinNotas: number;
  familias: number;
  familiasConNotas: number;
  porGrado: Record<Grado, { total: number; conNotas: number }>;
}

/** Elemento guardado en el comparador (máximo 4, persistido en localStorage). */
export interface CompareItem {
  id: string;
  comunidadId: ComunidadId;
  comunidadNombre: string;
  registro: RegistroFP;
}

export interface CompareNotice {
  tipo: "added" | "removed" | "full" | "cleared" | "undone";
  mensaje: string;
}
