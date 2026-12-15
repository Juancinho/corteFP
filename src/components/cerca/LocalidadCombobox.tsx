"use client";

import * as React from "react";
import { Loader2, MapPin, Search, X } from "lucide-react";

import { cn } from "@/lib/utils";
import type { LocalidadCerca, RespuestaLocalidades } from "@/types/cerca";

const TIPO_LABEL: Record<LocalidadCerca["tipo"], string> = {
  municipio: "Municipio",
  cp: "Código postal",
  entidad: "Entidad de población",
};

export function etiquetaLocalidad(loc: Pick<LocalidadCerca, "nombre">): string {
  return loc.nombre;
}

/**
 * Buscador de localidad o código postal con autocompletado propio (tabla
 * offline servida por `/api/localidades`; nunca Nominatim en el navegador).
 */
export function LocalidadCombobox({
  onSelect,
  onClear,
  selectedLabel,
  autoFocus,
  inputId = "cerca-localidad",
}: {
  onSelect: (localidad: LocalidadCerca) => void;
  onClear?: () => void;
  selectedLabel?: string | null;
  autoFocus?: boolean;
  inputId?: string;
}) {
  const [query, setQuery] = React.useState(selectedLabel ?? "");
  const [items, setItems] = React.useState<LocalidadCerca[]>([]);
  const [abierto, setAbierto] = React.useState(false);
  const [cargando, setCargando] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [activo, setActivo] = React.useState(-1);
  const contenedorRef = React.useRef<HTMLDivElement>(null);
  const listboxId = `${inputId}-listbox`;

  // Sincroniza el texto cuando la localidad cambia desde fuera (geolocalización,
  // carga desde URL o botón «Cambiar»), sin un efecto adicional.
  const [etiquetaPrevia, setEtiquetaPrevia] = React.useState<string | null | undefined>(
    selectedLabel,
  );
  if (selectedLabel !== etiquetaPrevia) {
    setEtiquetaPrevia(selectedLabel);
    if (selectedLabel === null) setQuery("");
    else if (selectedLabel !== undefined) setQuery(selectedLabel);
  }

  // Cierra el desplegable al pulsar fuera.
  React.useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!contenedorRef.current?.contains(event.target as Node)) {
        setAbierto(false);
        setActivo(-1);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  // Búsqueda con retardo y cancelación de peticiones obsoletas.
  React.useEffect(() => {
    const texto = query.trim();
    if (!abierto || texto.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCargando(true);
      setError(false);
      try {
        const res = await fetch(`/api/localidades?q=${encodeURIComponent(texto)}`, {
          signal: controller.signal,
          headers: { accept: "application/json" },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as RespuestaLocalidades;
        setItems(Array.isArray(data.items) ? data.items : []);
        setActivo(-1);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setItems([]);
        setError(true);
      } finally {
        if (!controller.signal.aborted) setCargando(false);
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, abierto]);

  const seleccionar = React.useCallback(
    (loc: LocalidadCerca) => {
      setQuery(etiquetaLocalidad(loc));
      setAbierto(false);
      setActivo(-1);
      onSelect(loc);
    },
    [onSelect],
  );

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!abierto) setAbierto(true);
      if (items.length > 0) setActivo((prev) => (prev + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (items.length > 0) setActivo((prev) => (prev <= 0 ? items.length - 1 : prev - 1));
    } else if (event.key === "Enter") {
      if (abierto && activo >= 0 && items[activo]) {
        event.preventDefault();
        seleccionar(items[activo]!);
      }
    } else if (event.key === "Escape") {
      if (abierto) {
        event.preventDefault();
        setAbierto(false);
        setActivo(-1);
      }
    } else if (event.key === "Tab") {
      setAbierto(false);
      setActivo(-1);
    }
  };

  const verPanel = abierto && query.trim().length >= 2;
  const opcionActivaId =
    activo >= 0 && items[activo] ? `${inputId}-opt-${activo}` : undefined;

  return (
    <div ref={contenedorRef} className="relative min-w-0">
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-[11.5px] font-medium text-[var(--ink-soft)]"
      >
        Localidad o código postal
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={verPanel}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={opcionActivaId}
          aria-label="Buscar localidad o código postal"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={autoFocus}
          placeholder="Ej.: Madrid, Vigo o 28001"
          value={query}
          onChange={(event) => {
            const valor = event.target.value;
            setQuery(valor);
            setAbierto(true);
            if (valor.trim().length < 2) {
              setItems([]);
              setCargando(false);
              setError(false);
              setActivo(-1);
            }
          }}
          onFocus={() => {
            if (query.trim().length >= 2) setAbierto(true);
          }}
          onKeyDown={onKeyDown}
          className="h-11 w-full rounded-xl border border-input bg-card pr-10 pl-10 text-[16px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 sm:text-[14px]"
        />
        {query.length > 0 && (
          <button
            type="button"
            aria-label="Borrar localidad"
            onClick={() => {
              setQuery("");
              setItems([]);
              setAbierto(false);
              setActivo(-1);
              setCargando(false);
              setError(false);
              onClear?.();
            }}
            className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {verPanel && (
        <div className="absolute top-full right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-border bg-[var(--surface-solid)] shadow-[0_18px_40px_-24px_rgba(0,0,0,0.35)]">
          {cargando && items.length === 0 ? (
            <p className="flex items-center gap-2 px-3.5 py-3 text-[12.5px] text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Buscando localidades…
            </p>
          ) : error ? (
            <p className="px-3.5 py-3 text-[12.5px] text-muted-foreground" role="status">
              No se pudo buscar. Comprueba tu conexión e inténtalo de nuevo.
            </p>
          ) : items.length === 0 ? (
            <p className="px-3.5 py-3 text-[12.5px] leading-relaxed text-muted-foreground" role="status">
              Sin coincidencias. Prueba con el nombre del municipio o un código postal de 5
              dígitos.
            </p>
          ) : (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Localidades y códigos postales"
              className="max-h-[300px] overflow-y-auto overscroll-contain p-1"
            >
              {items.map((item, index) => (
                <li
                  key={item.id}
                  id={`${inputId}-opt-${index}`}
                  role="option"
                  aria-selected={index === activo}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    seleccionar(item);
                  }}
                  onMouseEnter={() => setActivo(index)}
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2.5 transition-colors",
                    index === activo
                      ? "bg-[color-mix(in_srgb,var(--accent-strong)_9%,transparent)]"
                      : "hover:bg-secondary/60",
                  )}
                >
                  <MapPin className="mt-1 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-foreground">
                      {item.nombre}
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
                      {TIPO_LABEL[item.tipo]}
                      {item.provincia ? ` · ${item.provincia}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
