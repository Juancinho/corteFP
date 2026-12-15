"use client";

import { AlertCircle, Download, RefreshCw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatNota } from "@/lib/format";
import type { ResultadoResolucion } from "@/types/lista";

export type EstadoImportacion = "cargando" | "ok" | "error" | "invalida" | "version";

export interface ImportarListaBannerProps {
  estado: EstadoImportacion;
  items: ResultadoResolucion[];
  mensaje?: string | null;
  /** Nota informativa sobre claves ignoradas o recortadas del enlace. */
  aviso?: string | null;
  hayListaLocal: boolean;
  onAnadir: () => void;
  onSustituir: () => void;
  onDescartar: () => void;
  onReintentar: () => void;
}

export function ImportarListaBanner({
  estado,
  items,
  mensaje,
  aviso,
  hayListaLocal,
  onAnadir,
  onSustituir,
  onDescartar,
  onReintentar,
}: ImportarListaBannerProps) {
  if (estado === "cargando") {
    return (
      <section
        aria-labelledby="lista-compartida-titulo"
        data-print="ocultar"
        className="panel mb-6 p-4 sm:p-5"
      >
        <h2 id="lista-compartida-titulo" className="text-[15px] font-semibold tracking-[-0.015em]">
          Lista compartida
        </h2>
        <p role="status" aria-live="polite" className="mt-2 text-[13px] text-muted-foreground">
          Cargando la lista compartida…
        </p>
      </section>
    );
  }

  if (estado === "error") {
    return (
      <section
        aria-labelledby="lista-compartida-titulo"
        data-print="ocultar"
        className="panel mb-6 p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id="lista-compartida-titulo" className="text-[15px] font-semibold tracking-[-0.015em]">
              Lista compartida
            </h2>
            <p role="status" aria-live="polite" className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              {mensaje ?? "No hemos podido cargar la lista compartida."} Tu lista local no se ha
              modificado.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onReintentar}
                className="h-10 rounded-full px-4 text-[12.5px]"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Reintentar
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={onDescartar}
                className="h-10 rounded-full px-4 text-[12.5px]"
              >
                Descartar
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (estado === "invalida" || estado === "version") {
    return (
      <section
        aria-labelledby="lista-compartida-titulo"
        data-print="ocultar"
        className="panel mb-6 p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id="lista-compartida-titulo" className="text-[15px] font-semibold tracking-[-0.015em]">
              Lista compartida
            </h2>
            <p role="status" aria-live="polite" className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              {mensaje ??
                "Este enlace no contiene una lista válida o es de una versión más reciente."}
            </p>
            <div className="mt-3">
              <Button
                type="button"
                variant="outline"
                onClick={onDescartar}
                className="h-10 rounded-full px-4 text-[12.5px]"
              >
                Descartar
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const disponibles = items.filter((item) => item.estado === "ok");
  const noDisponibles = items.length - disponibles.length;

  return (
    <section
      aria-labelledby="lista-compartida-titulo"
      data-print="ocultar"
      className="panel mb-6 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="lista-compartida-titulo" className="text-[16px] font-semibold tracking-[-0.02em]">
          Lista compartida · {items.length} {items.length === 1 ? "elemento" : "elementos"}
        </h2>
        <span className="tnum text-[11.5px] text-muted-foreground">
          {disponibles.length} {disponibles.length === 1 ? "disponible" : "disponibles"}
          {noDisponibles > 0 ? ` · ${noDisponibles} no disponible${noDisponibles === 1 ? "" : "s"}` : ""}
        </span>
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
        Revisa el orden antes de añadirla. No se ha modificado tu lista.
      </p>
      {aviso && (
        <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--warning)]">{aviso}</p>
      )}

      <ol className="mt-3 divide-y divide-border/70 overflow-hidden rounded-[14px] border border-border">
        {items.map((item, index) => (
          <li key={item.clave} className="flex items-baseline gap-2.5 px-3 py-2.5">
            <span className="tnum w-5 shrink-0 text-[12px] font-semibold text-muted-foreground">
              {index + 1}
            </span>
            {item.estado === "ok" ? (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium text-foreground">
                  {item.registro.ciclo.nombre}
                </p>
                <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                  {item.registro.centro.nombre} · {item.registro.localidad}, {item.registro.provincia}{" "}
                  · {item.comunidadNombre}
                </p>
              </div>
            ) : (
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-medium text-[var(--warning)]">
                  Ya no está disponible en los datos actuales
                </p>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                  Clave {item.clave} · se omitirá al importar
                </p>
              </div>
            )}
            {item.estado === "ok" && (
              <span className="tnum shrink-0 text-right text-[12px] font-semibold text-foreground">
                {item.registro.admision.notaCorte !== null
                  ? `${formatNota(item.registro.admision.notaCorte)} / ${item.registro.admision.escalaMaxima}`
                  : "—"}
                <span className="block text-[10.5px] font-normal text-muted-foreground">
                  {item.registro.admision.curso}
                </span>
              </span>
            )}
          </li>
        ))}
      </ol>

      {noDisponibles > 0 && (
        <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
          {noDisponibles === 1
            ? "1 elemento ya no está disponible en los datos actuales y no se añadirá."
            : `${noDisponibles} elementos ya no están disponibles en los datos actuales y no se añadirán.`}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={onAnadir}
          disabled={disponibles.length === 0}
          className="h-11 rounded-full px-5 text-[13px]"
        >
          <Download className="size-4" aria-hidden="true" />
          Añadir a mi lista
        </Button>
        {hayListaLocal && (
          <Button
            type="button"
            variant="outline"
            onClick={onSustituir}
            disabled={disponibles.length === 0}
            className="h-11 rounded-full px-5 text-[13px]"
          >
            Sustituir mi lista
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          onClick={onDescartar}
          className="h-11 rounded-full px-4 text-[13px]"
        >
          <X className="size-4" aria-hidden="true" />
          Descartar
        </Button>
      </div>
      {hayListaLocal && (
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          «Sustituir mi lista» reemplaza tu lista actual y pide confirmación; podrás deshacerlo
          durante 5 segundos.
        </p>
      )}
    </section>
  );
}
