"use client";

import { Info } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ESTADO_LABEL, TITULARIDAD_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { EstadoAdmision, Titularidad } from "@/types/fp";

/**
 * Aviso tipográfico para escalas distintas de 10. Se muestra como excepción,
 * no como insignia repetida en cada fila: la escala común vive en la cabecera.
 */
export function EscalaBadge({
  escalaMaxima,
  className,
}: {
  escalaMaxima: number;
  className?: string;
}) {
  if (escalaMaxima === 10) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex cursor-help items-center gap-1 text-[11px] font-medium whitespace-nowrap text-[var(--warning)] underline decoration-dotted underline-offset-2",
            className,
          )}
          aria-label={`Escala del último corte publicado: sobre ${escalaMaxima}. Más información`}
        >
          <Info className="size-3" aria-hidden="true" />
          Sobre {escalaMaxima}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        El último corte publicado se expresa sobre {escalaMaxima} según el baremo de la convocatoria
        (puede variar por grado o curso). Se muestra en su escala original; la normalización a base
        10 es solo orientativa para comparar escalas distintas.
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Aviso para territorios que mezclan escalas según el grado o el curso
 * (Madrid, Cataluña, Castilla y León, Castilla-La Mancha o La Rioja).
 */
export function VariasEscalasBadge({ className }: { className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex cursor-help items-center gap-1 text-[11px] font-medium whitespace-nowrap text-[var(--warning)] underline decoration-dotted underline-offset-2",
            className,
          )}
          aria-label="Varias escalas según grado o curso. Más información"
        >
          <Info className="size-3" aria-hidden="true" />
          Varias escalas
        </span>
      </TooltipTrigger>
      <TooltipContent>
        Este territorio usa escalas distintas según el grado o el curso (por ejemplo, baremos
        propios en Grado Básico, Medio, Superior o Especialización). Cada registro indica su
        escala; la normalización a base 10 es solo orientativa.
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
