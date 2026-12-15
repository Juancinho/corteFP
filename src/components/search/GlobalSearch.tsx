"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { SearchField } from "glisse";

import type { SearchDialogProps } from "@/components/search/SearchDialog";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import type { SearchIndexItem } from "@/types/fp";

/**
 * El diálogo (cmdk + Radix Dialog) se carga como chunk aparte la primera vez
 * que se abre o precarga el buscador: no pesa en la carga inicial de la home.
 */
const SearchDialog = dynamic<SearchDialogProps>(
  () => import("@/components/search/SearchDialog").then((mod) => mod.SearchDialog),
  { ssr: false },
);

interface SearchContextValue {
  openSearch: (initialQuery?: string) => void;
  prefetchSearch: () => void;
  isOpen: boolean;
}

const SearchContext = React.createContext<SearchContextValue | null>(null);

export function useSearch(): SearchContextValue {
  const ctx = React.useContext(SearchContext);
  if (!ctx) throw new Error("useSearch debe usarse dentro de GlobalSearchProvider");
  return ctx;
}

interface RespuestaBusqueda {
  items?: SearchIndexItem[];
  total?: number;
  modo?: "sugerencias" | "busqueda";
  interpretacion?: InterpretacionBusqueda[];
}

interface InterpretacionBusqueda {
  alias: string;
  etiqueta: string;
  tipo: "ciclo" | "grado";
}

interface SugerenciasEstado {
  items: SearchIndexItem[];
  total: number;
}

interface ResultadoEstado {
  query: string;
  items: SearchIndexItem[];
  total: number;
  interpretacion: InterpretacionBusqueda[];
}

type ErrorBusqueda =
  | { ambito: "sugerencias" }
  | { ambito: "busqueda"; query: string };

const DEBOUNCE_MS = 110;

export function GlobalSearchProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [dialogListo, setDialogListo] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [reintento, setReintento] = React.useState(0);

  const [sugerencias, setSugerencias] = React.useState<SugerenciasEstado | null>(null);
  const [error, setError] = React.useState<ErrorBusqueda | null>(null);

  const [resultado, setResultado] = React.useState<ResultadoEstado | null>(null);

  const sugerenciasRef = React.useRef<SugerenciasEstado | null>(null);
  const sugerenciasEnVueloRef = React.useRef<Promise<void> | null>(null);
  const resultadosRef = React.useRef<
    Map<string, { items: SearchIndexItem[]; total: number; interpretacion: InterpretacionBusqueda[] }>
  >(new Map());
  const MAX_RESULTADOS_CACHEADOS = 60;

  /**
   * Sugerencias iniciales (pocos KB) en lugar del índice completo. Se cachean
   * en memoria y se piden una sola vez; el servidor filtra por consulta.
   */
  const cargarSugerencias = React.useCallback((forzar = false) => {
    if (!forzar) {
      if (sugerenciasRef.current) return Promise.resolve();
      if (sugerenciasEnVueloRef.current) return sugerenciasEnVueloRef.current;
    }
    setError((prev) => (prev?.ambito === "sugerencias" ? null : prev));

    const promesa = (async () => {
      try {
        const res = await fetch("/api/busqueda", { headers: { accept: "application/json" } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as RespuestaBusqueda;
        const valor: SugerenciasEstado = {
          items: Array.isArray(data.items) ? data.items : [],
          total: typeof data.total === "number" ? data.total : 0,
        };
        sugerenciasRef.current = valor;
        setSugerencias(valor);
        setError((prev) => (prev?.ambito === "sugerencias" ? null : prev));
      } catch {
        setError({ ambito: "sugerencias" });
      } finally {
        sugerenciasEnVueloRef.current = null;
      }
    })();

    sugerenciasEnVueloRef.current = promesa;
    return promesa;
  }, []);

  /**
   * Búsqueda en servidor con debounce y cancelación. El estado de carga se
   * deriva de si el resultado corresponde a la consulta actual: así no hay
   * setState síncrono dentro del efecto y la UI no parpadea al teclear.
   */
  React.useEffect(() => {
    if (!open) return;
    const q = query.trim().replace(/\s+/g, " ");
    if (!q) return;
    const clave = q.toLocaleLowerCase("es-ES");

    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      const cacheado = resultadosRef.current.get(clave);
      if (cacheado) {
        setResultado({
          query: q,
          items: cacheado.items,
          total: cacheado.total,
          interpretacion: cacheado.interpretacion,
        });
        setError((prev) => (prev?.ambito === "busqueda" && prev.query === q ? null : prev));
        return;
      }
      try {
        const res = await fetch(`/api/busqueda?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
          headers: { accept: "application/json" },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as RespuestaBusqueda;
        if (ctrl.signal.aborted) return;
        const items = Array.isArray(data.items) ? data.items : [];
        const total = typeof data.total === "number" ? data.total : 0;
        const interpretacion = Array.isArray(data.interpretacion) ? data.interpretacion : [];
        if (resultadosRef.current.size >= MAX_RESULTADOS_CACHEADOS) {
          const primera = resultadosRef.current.keys().next().value;
          if (primera !== undefined) resultadosRef.current.delete(primera);
        }
        resultadosRef.current.set(clave, { items, total, interpretacion });
        setResultado({ query: q, items, total, interpretacion });
        setError((prev) => (prev?.ambito === "busqueda" && prev.query === q ? null : prev));
      } catch {
        if (ctrl.signal.aborted) return;
        setError({ ambito: "busqueda", query: q });
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, query, reintento]);

  const prefetchSearch = React.useCallback(() => {
    void cargarSugerencias();
  }, [cargarSugerencias]);

  const openSearch = React.useCallback(
    (initialQuery = "") => {
      setDialogListo(true);
      setQuery(initialQuery);
      setError((prev) => (prev?.ambito === "busqueda" ? null : prev));
      setResultado((prev) =>
        initialQuery.trim() && prev?.query === initialQuery.trim() ? prev : null,
      );
      setOpen(true);
      void cargarSugerencias();
    },
    [cargarSugerencias],
  );

  const onOpenChange = React.useCallback((next: boolean) => {
    setOpen(next);
    if (!next) {
      setQuery("");
      setError((prev) => (prev?.ambito === "busqueda" ? null : prev));
    }
  }, []);

  const cambiarConsulta = React.useCallback((siguiente: string) => {
    setError((prev) => (prev?.ambito === "busqueda" ? null : prev));
    setQuery(siguiente);
  }, []);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setDialogListo(true);
        if (open) {
          setOpen(false);
          setQuery("");
          setError((prev) => (prev?.ambito === "busqueda" ? null : prev));
        } else {
          setQuery("");
          setError((prev) => (prev?.ambito === "busqueda" ? null : prev));
          setOpen(true);
          void cargarSugerencias();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, cargarSugerencias]);

  const reintentar = React.useCallback(() => {
    if (query.trim()) {
      setError((prev) => (prev?.ambito === "busqueda" ? null : prev));
      setReintento((n) => n + 1);
    } else {
      void cargarSugerencias(true);
    }
  }, [query, cargarSugerencias]);

  const value = React.useMemo<SearchContextValue>(
    () => ({ openSearch, prefetchSearch, isOpen: open }),
    [openSearch, prefetchSearch, open],
  );

  const q = query.trim();
  const errorSugerencias = error?.ambito === "sugerencias";
  const errorBusqueda = error?.ambito === "busqueda" && error.query === q ? error : null;
  const errorActual = q ? Boolean(errorBusqueda) : errorSugerencias;

  const items = q ? (resultado?.items ?? []) : (sugerencias?.items ?? []);
  const total = q ? (resultado?.total ?? 0) : (sugerencias?.total ?? 0);
  const coincide = Boolean(q) && resultado?.query === q;
  const loading = errorActual ? false : q ? !coincide : !sugerencias;
  const refreshing = Boolean(q) && !errorActual && Boolean(resultado) && !coincide;

  return (
    <SearchContext.Provider value={value}>
      {children}
      {dialogListo && (
        <SearchDialog
          open={open}
          onOpenChange={onOpenChange}
          query={query}
          onQueryChange={cambiarConsulta}
          items={items}
          total={total}
          esSugerencias={!q}
          loading={loading}
          refreshing={refreshing}
          error={errorActual}
          onRetry={reintentar}
          interpretacion={q ? (resultado?.interpretacion ?? []) : []}
        />
      )}
    </SearchContext.Provider>
  );
}

/**
 * Campo de búsqueda grande del hero (Glisse). Abre el buscador global al
 * pulsar o pulsar Enter/Espacio; no usa onFocus para evitar que el diálogo se
 * reabra al devolver el foco al cerrarse. Precarga las sugerencias al pasar el
 * puntero o al enfocar con el teclado.
 */
export function HeroSearchTrigger({ className }: { className?: string }) {
  const { openSearch, prefetchSearch } = useSearch();
  const esMovil = useMediaQuery("(max-width: 639px)");

  const abrir = () => openSearch();

  return (
    <SearchField
      aria-label="Abrir el buscador global de ciclos, familias, ciudades y centros"
      aria-keyshortcuts="Control+K Meta+K"
      placeholder={
        esMovil
          ? "Ciclo, sigla, centro o ciudad…"
          : "Busca por ciclo, sigla, familia, ciudad o centro…"
      }
      size="lg"
      readOnly
      onClick={abrir}
      onPointerEnter={prefetchSearch}
      onPointerDown={prefetchSearch}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          abrir();
        }
      }}
      trailing={
        esMovil ? undefined : (
          <kbd className="pointer-events-none shrink-0 rounded-lg border border-border bg-card/70 px-2 py-1 font-sans text-[11px] font-semibold text-muted-foreground shadow-xs">
            ⌘K
          </kbd>
        )
      }
      className={cn("hero-search w-full cursor-pointer", className)}
    />
  );
}
