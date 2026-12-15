"use client";

import * as React from "react";
import { Check, X } from "lucide-react";

import {
  getEtiquetaClaveNota,
  validarNota,
} from "@/lib/lista-preferencias";
import { cn } from "@/lib/utils";

function formatearEntrada(valor: number): string {
  return String(valor).replace(".", ",");
}

export interface NotaCampoProps {
  claveNota: string;
  valor?: number;
  onGuardar: (valor: number) => void;
  onQuitar?: () => void;
  /** Campo estrecho para la celda de margen de un elemento. */
  compacto?: boolean;
}

/**
 * Campo de nota para una escala concreta. El padre debe cambiar la `key` al
 * cambiar `valor` para reiniciar el texto sin efectos de sincronización.
 */
export function NotaCampo({
  claveNota,
  valor,
  onGuardar,
  onQuitar,
  compacto = false,
}: NotaCampoProps) {
  const etiqueta = getEtiquetaClaveNota(claveNota);
  const escala = etiqueta?.escala ?? 10;
  const nombre = etiqueta?.etiqueta ?? `Sobre ${escala}`;
  const id = React.useId();
  const errorId = `${id}-error`;
  const [texto, setTexto] = React.useState(() =>
    valor !== undefined ? formatearEntrada(valor) : "",
  );
  const [error, setError] = React.useState<string | null>(null);

  const enviar = (event: React.FormEvent) => {
    event.preventDefault();
    const resultado = validarNota(escala, texto);
    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }
    setError(null);
    onGuardar(resultado.valor);
  };

  if (compacto) {
    return (
      <form onSubmit={enviar} className="flex flex-col gap-1" noValidate>
        <div className="flex items-center gap-1.5">
          <label htmlFor={id} className="sr-only">
            Tu nota sobre {escala} ({nombre})
          </label>
          <input
            id={id}
            name={`nota-${claveNota}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder={`Tu nota / ${escala}`}
            value={texto}
            onChange={(event) => {
              setTexto(event.target.value);
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              "h-11 w-[7.5rem] rounded-lg border bg-[var(--surface-solid)] px-2.5 text-[12.5px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 md:h-9 md:w-[7.25rem]",
              error ? "border-destructive" : "border-input",
            )}
          />
          <button
            type="submit"
            aria-label={`Guardar tu nota sobre ${escala}`}
            title="Guardar nota"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-strong)] text-white transition-transform outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 md:size-9 dark:text-neutral-950"
          >
            <Check className="size-4" aria-hidden="true" />
          </button>
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-[11px] font-medium text-[var(--danger)]">
            {error}
          </p>
        )}
        <p className="text-[10.5px] leading-snug text-muted-foreground">
          Se compara solo con las notas sobre {escala}.
        </p>
      </form>
    );
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-1" noValidate>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="text-[11.5px] font-medium text-[var(--ink-soft)]">
            Tu nota · {nombre}
          </label>
          <input
            id={id}
            name={`nota-${claveNota}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder={`0 – ${escala}`}
            value={texto}
            onChange={(event) => {
              setTexto(event.target.value);
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              "h-11 w-[7.5rem] rounded-lg border bg-[var(--surface-solid)] px-3 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 sm:h-10",
              error ? "border-destructive" : "border-input",
            )}
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[var(--accent-strong)] px-3.5 text-[12.5px] font-semibold text-white transition-transform outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] sm:h-10 dark:text-neutral-950"
        >
          <Check className="size-3.5" aria-hidden="true" />
          Guardar
        </button>
        {onQuitar && (
          <button
            type="button"
            onClick={onQuitar}
            aria-label={`Quitar tu nota ${nombre}`}
            title="Quitar nota"
            className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:size-10"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-[11.5px] font-medium text-[var(--danger)]">
          {error}
        </p>
      )}
    </form>
  );
}
