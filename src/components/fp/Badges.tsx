"use client";

import Link from "next/link";
import { Info } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ESTADO_LABEL, TITULARIDAD_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { EstadoAdmision, Titularidad } from "@/types/fp";

const CLASE_AVISO_ESCALA =
  "inline-flex items-center gap-1 rounded-sm text-[11px] font-medium whitespace-nowrap text-[var(--warning)] underline decoration-dotted underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

/**
 * Aviso tipográfico para escalas distintas de 10. Se muestra como excepción,
 * no como insignia repetida en cada fila: la escala común vive en la cabecera.
 * Si se indica la comunidad, enlaza a la explicación de su baremo.
 */
export function EscalaBadge({
  escalaMaxima,
  comunidadId,
  className,
}: {
  escalaMaxima: number;
  comunidadId?: string;
  className?: string;
}) {
  if (escalaMaxima === 10) return null;
  const contenido = (
    <>
      <Info className="size-3" aria-hidden="true" />
      Sobre {escalaMaxima}
    </>
  );
  const href = comunidadId
    ? `/comunidades/${comunidadId}#como-funciona-la-escala`
    : undefined;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {href ? (
          <Link
            href={href}
            prefetch={false}
            className={cn(CLASE_AVISO_ESCALA, className)}
            aria-label={`Escala del último corte publicado: sobre ${escalaMaxima}. Ver cómo se calcula`}
          >
            {contenido}
          </Link>
        ) : (
          <span
            className={cn(CLASE_AVISO_ESCALA, "cursor-help", className)}
            aria-label={`Escala del último corte publicado: sobre ${escalaMaxima}. Más información`}
          >
            {contenido}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent className="max-w-[300px]">
        <strong className="font-semibold">Sobre {escalaMaxima} no es una nota sobre 100.</strong>{" "}
        Es la puntuación máxima del baremo de la convocatoria: suma la nota media (hasta 10) y
        otros méritos (año de titulación, residencia, modalidad, idioma…). Cada comunidad y grado
        tiene su propio baremo y solo se compara con cortes de esa misma escala.{" "}
        {href
          ? "Pulsa para ver cómo se calcula."
          : "La conversión a base 10 es solo orientativa."}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Aviso para territorios que mezclan escalas según el grado o el curso
 * (Madrid, Cataluña, Castilla y León, Castilla-La Mancha o La Rioja).
 */
export function VariasEscalasBadge({
  comunidadId,
  className,
}: {
  comunidadId?: string;
  className?: string;
}) {
  const contenido = (
    <>
      <Info className="size-3" aria-hidden="true" />
      Varias escalas
    </>
  );
  const href = comunidadId
    ? `/comunidades/${comunidadId}#como-funciona-la-escala`
    : undefined;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {href ? (
          <Link
            href={href}
            prefetch={false}
            className={cn(CLASE_AVISO_ESCALA, className)}
            aria-label="Varias escalas según grado o curso. Ver cómo se calcula"
          >
            {contenido}
          </Link>
        ) : (
          <span
            className={cn(CLASE_AVISO_ESCALA, "cursor-help", className)}
            aria-label="Varias escalas según grado o curso. Más información"
          >
            {contenido}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent className="max-w-[300px]">
        Este territorio no usa una sola escala: cada grado o curso puede tener un baremo propio
        (por ejemplo, sobre 16 y 28, o sobre 70, 80 y 90) que suma nota media y méritos. Cada
        registro indica su escala; la normalización a base 10 es solo orientativa.{" "}
        {href ? "Pulsa para ver cómo se calcula." : ""}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Titularidad en línea de texto. «Público» es el caso habitual y no necesita
 * color; «Concertado» es la excepción que sí se destaca.
 */
export function TitularidadTexto({
  titularidad,
  className,
}: {
  titularidad: Titularidad;
  className?: string;
}) {
  return (
    <span
      className={cn(
        titularidad === "concertado"
          ? "font-medium text-[var(--warning)]"
          : "text-muted-foreground",
        className,
      )}
    >
      {TITULARIDAD_LABEL[titularidad]}
    </span>
  );
}

/**
 * Estado no numérico de una admisión. Solo aparece cuando no hay corte; usa
 * punto + texto para no llenar la tabla de cápsulas de color.
 */
export function EstadoBadge({
  estado,
  className,
}: {
  estado: EstadoAdmision;
  className?: string;
}) {
  if (estado === "con_corte") return null;
  const atencion = estado === "por_prioridad" || estado === "sin_datos_publicados";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[11px] leading-snug font-medium",
        atencion ? "text-[var(--warning)]" : "text-muted-foreground",
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      {ESTADO_LABEL[estado]}
    </span>
  );
}

export function SampleBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--warning)]",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      Datos de ejemplo
    </span>
  );
}
