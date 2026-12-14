"use client";

import { Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ESTADO_LABEL, GRADO_CORTO, TITULARIDAD_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { EstadoAdmision, Grado, Titularidad } from "@/types/fp";

/** Badge explicativo que SIEMPRE se muestra cuando la escala no es 10. */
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
        <Badge
          variant="warning"
          className={cn("cursor-help gap-1", className)}
          aria-label={`Nota expresada sobre ${escalaMaxima}. Pulsa o enfoca para más información`}
        >
          <Info className="size-3" />
          Sobre {escalaMaxima}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        La nota de corte se expresa sobre {escalaMaxima} según el baremo de esta comunidad. Se
        muestra en su escala original; solo se normaliza a base 10 cuando se compara con otra escala.
      </TooltipContent>
    </Tooltip>
  );
}

export function TitularidadBadge({ titularidad }: { titularidad: Titularidad }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-[2px] text-[10.5px] font-semibold leading-[1.25]",
        titularidad === "publico"
          ? "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success)]"
          : "border-[color-mix(in_srgb,#7c3aed_24%,transparent)] bg-[color-mix(in_srgb,#7c3aed_10%,transparent)] text-[#6d28d9] dark:text-[#c4b5fd]",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          titularidad === "publico" ? "bg-[var(--success)]" : "bg-[#7c3aed] dark:bg-[#c4b5fd]",
        )}
      />
      {TITULARIDAD_LABEL[titularidad]}
    </span>
  );
}

const CLASE_GRADO: Record<Grado, string> = {
  basico:
    "border-transparent bg-[color-mix(in_srgb,#10b981_14%,transparent)] text-[#047857] dark:text-[#6ee7b7]",
  medio:
    "border-transparent bg-[color-mix(in_srgb,#0ea5e9_14%,transparent)] text-[#0369a1] dark:text-[#7dd3fc]",
  superior:
    "border-transparent bg-[color-mix(in_srgb,#3b82f6_14%,transparent)] text-[#1d4ed8] dark:text-[#93c5fd]",
  especializacion:
    "border-transparent bg-[color-mix(in_srgb,#8b5cf6_14%,transparent)] text-[#6d28d9] dark:text-[#c4b5fd]",
};

export function GradoBadge({ grado, className }: { grado: Grado; className?: string }) {
  return (
    <Badge className={cn(CLASE_GRADO[grado], className)}>{GRADO_CORTO[grado]}</Badge>
  );
}

export function EstadoBadge({ estado }: { estado: EstadoAdmision }) {
  if (estado === "con_corte") return null;
  const variant =
    estado === "sin_corte_vacantes"
      ? "success"
      : estado === "por_prioridad"
        ? "warning"
        : "soft";
  return <Badge variant={variant}>{ESTADO_LABEL[estado]}</Badge>;
}

export function SampleBadge({ className }: { className?: string }) {
  return (
    <Badge variant="warning" className={className}>
      Datos de ejemplo
    </Badge>
  );
}
