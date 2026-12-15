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
  X,
} from "lucide-react";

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
import { formatEntero } from "@/lib/format";
import { agruparItems } from "@/lib/search";
import { cn } from "@/lib/utils";
import type { SearchIndexItem, SearchItemType } from "@/types/fp";

export interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: string;
  onQueryChange: (query: string) => void;
  items: SearchIndexItem[];
  total: number;
  esSugerencias: boolean;
  loading: boolean;
  refreshing: boolean;
  error: boolean;
  onRetry: () => void;
}

const ICONO_TIPO: Record<SearchItemType, React.ComponentType<{ className?: string }>> = {
  ciclo: GraduationCap,
  centro: School,
  localidad: MapPin,
  familia: Layers,
  comunidad: MapIcon,
};

const SUGERENCIAS = [
  "Enfermería",
  "Desarrollo de Aplicaciones Web",
  "Sanidad",
  "Administración y Finanzas",
  "Inteligencia Artificial",
  "Madrid",
];

const ORDEN_SUGERENCIAS: SearchItemType[] = ["ciclo", "comunidad", "familia"];

const TITULO_SUGERENCIA: Partial<Record<SearchItemType, string>> = {
  ciclo: "Ciclos con más centros",
  comunidad: "Comunidades con datos",
  familia: "Familias con más oferta",
};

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
      className="group gap-3 rounded-2xl px-2.5 py-2.5 sm:rounded-xl"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-[var(--accent-strong)]">
        <Icono className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] leading-snug font-semibold text-foreground sm:text-[13.5px]">
          {item.titulo}
        </span>
        <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
          {item.subtitulo}
        </span>
      </span>
      <ArrowUpRight
        className="size-4 shrink-0 text-muted-foreground opacity-30 transition-opacity group-data-[selected=true]:opacity-100 sm:opacity-0"
        aria-hidden="true"
      />
    </CommandItem>
  );
}

function SkeletonResultados() {
  return (
    <div className="space-y-1 px-1 pt-1" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3 px-2.5 py-2.5">
          <div className="skeleton size-9 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5" style={{ width: `${62 - i * 6}%` }} />
            <div className="skeleton h-3" style={{ width: `${44 - i * 4}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SearchDialog({
  open,
  onOpenChange,
  query,
  onQueryChange,
  items,
  total,
  esSugerencias,
  loading,
  refreshing,
  error,
  onRetry,
}: SearchDialogProps) {
  const router = useRouter();
  const esMovil = useMediaQuery("(max-width: 639px)");

  const seleccionar = React.useCallback(
    (item: SearchIndexItem) => {
      onOpenChange(false);
      router.push(item.href);
    },
    [onOpenChange, router],
  );

  const grupos = React.useMemo(() => {
    const base = agruparItems(items);
    if (!esSugerencias) return base;
    return base
      .map((grupo) => ({ ...grupo, label: TITULO_SUGERENCIA[grupo.tipo] ?? grupo.label }))
      .sort((a, b) => ORDEN_SUGERENCIAS.indexOf(a.tipo) - ORDEN_SUGERENCIAS.indexOf(b.tipo));
  }, [items, esSugerencias]);

  const q = query.trim();
  const mostrarError = error && items.length === 0;
  const mostrarCargando = loading && items.length === 0 && !mostrarError;
  const mostrarLista = !mostrarError && !mostrarCargando;
  const cargandoEnSegundoPlano = (refreshing || loading) && items.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="inset-0 top-0 left-0 flex h-[100dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-card p-0 shadow-none sm:inset-auto sm:top-[9dvh] sm:bottom-auto sm:left-1/2 sm:h-auto sm:max-h-[82dvh] sm:w-[calc(100%-2rem)] sm:max-w-[660px] sm:-translate-x-1/2 sm:translate-y-0 sm:rounded-[26px] sm:border sm:border-border sm:bg-popover sm:shadow-2xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Buscador global de FP</DialogTitle>
          <DialogDescription>
            Busca ciclos formativos, familias profesionales, ciudades o centros.
          </DialogDescription>
        </DialogHeader>

        <Command
          shouldFilter={false}
          label="Buscador global de Formación Profesional"
          className="flex min-h-0 flex-1 flex-col rounded-none bg-transparent"
        >
          {/* Cabecera: campo + Cancelar (móvil) / cerrar (escritorio) */}
          <div className="flex shrink-0 items-center gap-0.5 border-b border-border pr-2 sm:gap-1 sm:pr-3">
            <CommandInput
              autoFocus
              name="q"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onValueChange={onQueryChange}
              placeholder={
                esMovil ? "Ciclo, centro o ciudad…" : "Busca un ciclo, familia, ciudad o centro…"
              }
              aria-label="Buscar ciclos, familias, ciudades o centros"
              wrapperClassName="h-14 min-w-0 flex-1 border-b-0 px-3.5 sm:h-[3.75rem] sm:px-5"
              className="h-14 text-[16px] sm:text-[15.5px]"
              trailing={
                cargandoEnSegundoPlano || (loading && esMovil) ? (
                  <LoaderCircle
                    className="size-4 shrink-0 animate-spin text-muted-foreground"
                    aria-hidden="true"
                  />
                ) : query ? (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onQueryChange("")}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:bg-secondary"
                  >
                    <X className="size-4" />
                  </button>
                ) : (
                  <kbd className="hidden shrink-0 rounded-md border border-border bg-secondary px-1.5 py-0.5 font-sans text-[10px] font-semibold text-muted-foreground sm:inline-block">
                    ESC
                  </kbd>
                )
              }
            />
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Cerrar buscador"
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-full px-2.5 text-[14px] font-semibold text-[var(--accent-strong)] transition-colors active:bg-secondary sm:size-9 sm:bg-secondary/70 sm:px-0 sm:text-muted-foreground sm:hover:bg-secondary sm:hover:text-foreground"
            >
              <span className="sm:hidden">Cancelar</span>
              <X className="hidden size-4 sm:block" aria-hidden="true" />
            </button>
          </div>

          <p className="sr-only" role="status" aria-live="polite">
            {mostrarCargando
              ? "Buscando…"
              : mostrarError
                ? "No se pudo completar la búsqueda"
                : esSugerencias
                  ? `${items.length} sugerencias`
                  : `${formatEntero(total)} ${total === 1 ? "resultado" : "resultados"}`}
          </p>

          <CommandList className="thin-scrollbar relative min-h-0 max-h-none flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-0">
            {mostrarError ? (
              <div role="alert" className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
                  <SearchIcon className="size-5" aria-hidden="true" />
                </span>
                <p className="text-[15px] font-semibold text-foreground">
                  No se pudo completar la búsqueda
                </p>
                <p className="max-w-xs text-[12.5px] leading-relaxed text-muted-foreground">
                  Comprueba tu conexión e inténtalo de nuevo.
                </p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-2 inline-flex h-10 items-center rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  Reintentar
                </button>
              </div>
            ) : mostrarCargando ? (
              <div role="status" aria-live="polite" className="px-2">
                <span className="sr-only">Cargando el buscador…</span>
                <SkeletonResultados />
              </div>
            ) : (
              <>
                {mostrarLista && esSugerencias && (
                  <div className="px-4 pt-3.5 sm:px-4 sm:pt-3">
                    <p className="flex items-center gap-1.5 px-1 text-[11.5px] font-medium text-muted-foreground">
                      <Sparkles className="size-3.5" aria-hidden="true" />
                      Prueba con
                    </p>
                    <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-1">
                      {SUGERENCIAS.map((sugerencia) => (
                        <button
                          key={sugerencia}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => onQueryChange(sugerencia)}
                          className="shrink-0 rounded-full border border-border bg-secondary/55 px-3 py-1.5 text-[12.5px] font-medium text-foreground transition-colors active:bg-secondary sm:py-1 sm:text-[12px] sm:hover:bg-secondary"
                        >
                          {sugerencia}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {mostrarLista && items.length === 0 && !esSugerencias && (
                  <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                    <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
                      <SearchIcon className="size-5" aria-hidden="true" />
                    </span>
                    <p className="text-[15px] font-semibold text-foreground">
                      Sin resultados para «{q}»
                    </p>
                    <p className="max-w-xs text-[12.5px] leading-relaxed text-muted-foreground">
                      Prueba con el nombre oficial del ciclo, una familia profesional, una ciudad o
                      un centro.
                    </p>
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => onQueryChange("")}
                      className="mt-2 inline-flex h-10 items-center rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-secondary"
                    >
                      Limpiar búsqueda
                    </button>
                  </div>
                )}

                {mostrarLista && grupos.length > 0 && (
                  <div
                    className={cn(
                      "px-2 pb-[max(1rem,env(safe-area-inset-bottom))] transition-opacity sm:px-2.5 sm:pb-3",
                      cargandoEnSegundoPlano && "opacity-55",
                    )}
                    aria-busy={cargandoEnSegundoPlano || undefined}
                  >
                    {error && items.length > 0 && (
                      <div className="mx-1 mt-2 flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/50 px-3 py-2 text-[12px] text-muted-foreground">
                        <span>No se actualizaron los resultados.</span>
                        <button
                          type="button"
                          onClick={onRetry}
                          className="shrink-0 font-semibold text-[var(--accent-strong)]"
                        >
                          Reintentar
                        </button>
                      </div>
                    )}
                    {grupos.map((grupo) => (
                      <CommandGroup
                        key={grupo.tipo}
                        heading={grupo.label}
                        className="p-0 pt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:pb-1.5"
                      >
                        {grupo.items.map((item) => (
                          <ItemResultado key={item.id} item={item} onSelect={seleccionar} />
                        ))}
                      </CommandGroup>
                    ))}
                  </div>
                )}
              </>
            )}
          </CommandList>

          {/* Pie solo en escritorio: en móvil la lista aprovecha toda la pantalla */}
          <div className="hidden shrink-0 items-center justify-between gap-3 border-t border-border bg-secondary/35 px-4 py-2.5 text-[11px] text-muted-foreground sm:flex">
            <span className="flex items-center gap-2">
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
            <span className="tnum shrink-0 font-medium">
              {esSugerencias
                ? `${formatEntero(total)} destinos`
                : `${formatEntero(total)} ${total === 1 ? "resultado" : "resultados"}`}
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
