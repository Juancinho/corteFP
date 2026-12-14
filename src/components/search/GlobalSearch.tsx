"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  GraduationCap,
  Layers,
  LoaderCircle,
  Map as MapIcon,
  MapPin,
  School,
  Search as SearchIcon,
  Sparkles,
} from "lucide-react";
import { SearchField } from "glisse";

import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMediaQuery } from "@/hooks/use-media-query";
import { agruparResultados, buscarEnIndice } from "@/lib/search";
import { cn } from "@/lib/utils";
import type { SearchIndexItem, SearchItemType } from "@/types/fp";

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

const ICONO_TIPO: Record<SearchItemType, React.ComponentType<{ className?: string }>> = {
  ciclo: GraduationCap,
  centro: School,
  localidad: MapPin,
  familia: Layers,
  comunidad: MapIcon,
};

const SUGERENCIAS = [
  "Desarrollo de Aplicaciones Web",
  "Sanidad",
  "Administración y Finanzas",
  "Inteligencia Artificial",
  "Madrid",
];

function ItemResultado({
  item,
  onSelect,
}: {
  item: SearchIndexItem;
  onSelect: (item: SearchIndexItem) => void;
}) {
  const Icono = ICONO_TIPO[item.tipo];
  return (
    <CommandItem
      value={`${item.id} ${item.titulo}`}
      onSelect={() => onSelect(item)}
      className="group"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-[var(--accent-strong)]">
        <Icono className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-semibold text-foreground">
          {item.titulo}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {item.subtitulo}
        </span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-data-[selected=true]:opacity-100" />
    </CommandItem>
  );
}

function GlobalSearchDialog({
  open,
  onOpenChange,
  query,
  onQueryChange,
  items,
  loading,
  error,
  onRetry,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: string;
  onQueryChange: (query: string) => void;
  items: SearchIndexItem[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  const router = useRouter();

  const seleccionar = React.useCallback(
    (item: SearchIndexItem) => {
      onOpenChange(false);
      router.push(item.href);
    },
    [onOpenChange, router],
  );

  const resultados = React.useMemo(
    () => (query.trim() ? buscarEnIndice(items, query, 32) : []),
    [items, query],
  );
  const grupos = React.useMemo(() => agruparResultados(resultados), [resultados]);

  const ciclosSugeridos = React.useMemo(
    () => items.filter((i) => i.tipo === "ciclo").slice(0, 5),
    [items],
  );
  const comunidadesConDatos = React.useMemo(
    () => items.filter((i) => i.tipo === "comunidad" && !i.subtitulo.startsWith("Sin datos")),
    [items],
  );
  const comunidadesSugeridas = (
    comunidadesConDatos.length > 0
      ? comunidadesConDatos
      : items.filter((i) => i.tipo === "comunidad")
  ).slice(0, 5);
  const familiasSugeridas = React.useMemo(
    () =>
      items
        .filter((i) => i.tipo === "familia")
        .sort((a, b) => {
          const na = Number(/· (\d+) ciclos/.exec(a.subtitulo)?.[1] ?? 0);
          const nb = Number(/· (\d+) ciclos/.exec(b.subtitulo)?.[1] ?? 0);
          return nb - na;
        })
        .slice(0, 4),
    [items],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[7dvh] max-h-[86dvh] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] translate-y-0 gap-0 overflow-hidden rounded-[26px] p-0 sm:top-[9dvh] sm:w-full sm:max-w-[660px]"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Buscador global de FP</DialogTitle>
          <DialogDescription>
            Busca ciclos formativos, familias profesionales, ciudades o centros.
          </DialogDescription>
        </DialogHeader>

        <Command shouldFilter={false} label="Buscador global de Formación Profesional">
          <CommandInput
            autoFocus
            name="q"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onValueChange={onQueryChange}
            placeholder="Busca un ciclo, familia, ciudad o centro…"
            aria-label="Buscar ciclos, familias, ciudades o centros"
            trailing={
              <kbd className="hidden shrink-0 rounded-md border border-border bg-secondary px-1.5 py-0.5 font-sans text-[10px] font-semibold text-muted-foreground sm:inline-block">
                ESC
              </kbd>
            }
          />

          {items.length === 0 && loading ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center gap-3 px-6 py-12 text-center"
            >
              <LoaderCircle className="size-5 animate-spin text-[var(--accent-strong)]" aria-hidden="true" />
              <p className="text-[13px] font-medium text-foreground">Cargando el buscador…</p>
              <p className="text-[12px] text-muted-foreground">
                Preparando ciclos, centros, familias y localidades.
              </p>
            </div>
          ) : items.length === 0 && error ? (
            <div role="alert" className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <p className="text-sm font-semibold text-foreground">No se pudo cargar el buscador</p>
              <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                Comprueba tu conexión e inténtalo de nuevo.
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-2 inline-flex h-9 items-center rounded-lg border border-border bg-card px-3.5 text-[12.5px] font-medium text-foreground hover:bg-secondary"
              >
                Reintentar
              </button>
            </div>
          ) : !query.trim() ? (
            <CommandList>
              <div className="flex flex-wrap items-center gap-1.5 px-2.5 pt-1.5 pb-2">
                <span className="mr-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <Sparkles className="size-3.5" /> Prueba con
                </span>
                {SUGERENCIAS.map((sugerencia) => (
                  <button
                    key={sugerencia}
                    type="button"
                    onClick={() => onQueryChange(sugerencia)}
                    className="rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary"
                  >
                    {sugerencia}
                  </button>
                ))}
              </div>

              {ciclosSugeridos.length > 0 && (
                <CommandGroup heading="Ciclos con datos cargados">
                  {ciclosSugeridos.map((item) => (
                    <ItemResultado key={item.id} item={item} onSelect={seleccionar} />
                  ))}
                </CommandGroup>
              )}

              <CommandGroup
                heading={comunidadesConDatos.length > 0 ? "Comunidades con datos" : "Comunidades"}
              >
                {comunidadesSugeridas.map((item) => (
                  <ItemResultado key={item.id} item={item} onSelect={seleccionar} />
                ))}
              </CommandGroup>

              {familiasSugeridas.length > 0 && (
                <CommandGroup heading="Familias con más oferta cargada">
                  {familiasSugeridas.map((item) => (
                    <ItemResultado key={item.id} item={item} onSelect={seleccionar} />
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          ) : (
            <CommandList>
              {resultados.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
                    <SearchIcon className="size-5" />
                  </span>
                  <p className="text-sm font-semibold text-foreground">
                    Sin resultados para «{query.trim()}»
                  </p>
                  <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                    Prueba con el nombre oficial del ciclo, una familia profesional, una ciudad o un
                    centro. Solo buscamos en los datos ya cargados.
                  </p>
                </div>
              ) : (
                grupos.map((grupo) => (
                  <CommandGroup key={grupo.tipo} heading={grupo.label}>
                    {grupo.items.map((item) => (
                      <ItemResultado key={item.id} item={item} onSelect={seleccionar} />
                    ))}
                  </CommandGroup>
                ))
              )}
            </CommandList>
          )}
        </Command>

        <div className="flex items-center justify-between gap-3 border-t border-border bg-secondary/35 px-4 py-2.5 text-[11px] text-muted-foreground">
          <span className="hidden items-center gap-2 sm:flex">
            <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-sans text-[10px] font-semibold">
              ↑
            </kbd>
            <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-sans text-[10px] font-semibold">
              ↓
            </kbd>
            para mover
            <kbd className="ml-1 rounded border border-border bg-card px-1.5 py-0.5 font-sans text-[10px] font-semibold">
              ↵
            </kbd>
            para abrir
          </span>
          <span className="sm:hidden">Toca un resultado para abrirlo</span>
          <span className="tnum shrink-0 font-medium">
            {loading && items.length === 0
              ? "Cargando…"
              : query.trim()
                ? `${resultados.length} ${resultados.length === 1 ? "resultado" : "resultados"}`
                : `${items.length} destinos`}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function GlobalSearchProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [items, setItems] = React.useState<SearchIndexItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);
  const cargadoRef = React.useRef(false);
  const cargandoRef = React.useRef(false);

  /**
   * El índice completo (miles de ciclos, centros y localidades) no viaja en el
   * HTML inicial: se descarga una sola vez al abrir o precargar el buscador.
   */
  const cargarIndice = React.useCallback(async (forzar = false) => {
    if (cargandoRef.current) return;
    if (cargadoRef.current && !forzar) return;
    cargandoRef.current = true;
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/busqueda", { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { items?: SearchIndexItem[] };
      setItems(Array.isArray(data.items) ? data.items : []);
      cargadoRef.current = true;
    } catch {
      if (forzar) cargadoRef.current = false;
      setError(true);
    } finally {
      cargandoRef.current = false;
      setLoading(false);
    }
  }, []);

  const prefetchSearch = React.useCallback(() => {
    void cargarIndice();
  }, [cargarIndice]);

  const openSearch = React.useCallback(
    (initialQuery = "") => {
      setQuery(initialQuery);
      setOpen(true);
      void cargarIndice();
    },
    [cargarIndice],
  );

  const onOpenChange = React.useCallback((next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  }, []);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        void cargarIndice();
        setOpen((prev) => {
          if (!prev) setQuery("");
          return !prev;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cargarIndice]);

  const value = React.useMemo<SearchContextValue>(
    () => ({ openSearch, prefetchSearch, isOpen: open }),
    [openSearch, prefetchSearch, open],
  );

  return (
    <SearchContext.Provider value={value}>
      {children}
      <GlobalSearchDialog
        open={open}
        onOpenChange={onOpenChange}
        query={query}
        onQueryChange={setQuery}
        items={items}
        loading={loading}
        error={error}
        onRetry={() => void cargarIndice(true)}
      />
    </SearchContext.Provider>
  );
}

/**
 * Campo de búsqueda grande del hero (Glisse). Abre el buscador global al
 * pulsar o pulsar Enter/Espacio; no usa onFocus para evitar que el diálogo se
 * reabra al devolver el foco al cerrarse. Precarga el índice al pasar el
 * puntero o al enfocar con el teclado.
 */
export function HeroSearchTrigger({ className }: { className?: string }) {
  const { openSearch, prefetchSearch } = useSearch();
  const esMovil = useMediaQuery("(max-width: 639px)");

  const abrir = () => openSearch();

  return (
    <SearchField
      aria-label="Abrir el buscador global de ciclos, familias, ciudades y centros"
      placeholder={
        esMovil ? "Ciclo, familia, ciudad o centro…" : "Busca por ciclo, familia, ciudad o centro…"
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
