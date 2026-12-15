"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  GraduationCap,
  History,
  Layers,
  LoaderCircle,
  Map as MapIcon,
  MapPin,
  School,
  Search as SearchIcon,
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
import { useRecentHistory } from "@/hooks/use-recent-history";
import { formatEntero } from "@/lib/format";
import {
  construirHrefEntrada,
  subtituloEntrada,
  type EntradaHistorial,
} from "@/lib/recent-history";
import { registrarBusqueda } from "@/lib/recent-history-store";
import type { InterpretacionBusqueda } from "@/lib/search-aliases";
import { agruparItems } from "@/lib/search-groups";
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
  /** Siglas reconocidas en la consulta actual (vacío si no hay). */
  interpretacion?: InterpretacionBusqueda[];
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
  "DAM",
  "DAW",
  "TCAE",
  "Sanidad",
  "Administración y Finanzas",
  "Inteligencia Artificial",
  "Madrid",
];

const formatearInterpretacion = (interpretacion: InterpretacionBusqueda[]): string =>
  interpretacion.map((item) => `${item.alias} → ${item.etiqueta}`).join(" · ");

const ORDEN_SUGERENCIAS: SearchItemType[] = ["ciclo", "comunidad", "familia"];

const TITULO_SUGERENCIA: Partial<Record<SearchItemType, string>> = {
  ciclo: "Ciclos con más centros",
  comunidad: "Comunidades con datos",
  familia: "Familias con más oferta",
};

const CLASE_GRUPO_CMD =
  "p-0 pt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:pb-1.5";

const MAX_RECIENTOS_EN_BUSCADOR = 4;
const MAX_BUSQUEDAS_EN_BUSCADOR = 5;

/** Convierte una entrada del historial local al mismo modelo que pinta `ItemResultado`. */
function itemDesdeHistorial(entrada: EntradaHistorial): SearchIndexItem {
  return {
    id: `reciente:${entrada.id}`,
    tipo: entrada.tipo,
    titulo: entrada.titulo,
    subtitulo: subtituloEntrada(entrada),
    href: construirHrefEntrada(entrada),
    keywords: "",
  };
}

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
      className="group gap-2.5 rounded-lg px-2.5 py-2"
    >
      <Icono className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] leading-snug font-medium text-foreground">
          {item.titulo}
        </span>
        <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground tabular-nums">
          {item.subtitulo}
        </span>
      </span>
      <ArrowUpRight
        className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-data-[selected=true]:opacity-100"
        aria-hidden="true"
      />
    </CommandItem>
  );
}

function SkeletonResultados() {
  return (
    <div className="space-y-0.5 px-2 pt-2" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-2.5 px-2.5 py-2">
          <div className="skeleton size-4 shrink-0 rounded" />
          <div className="flex-1 space-y-1.5">
            <div className="skeleton h-3.5" style={{ width: `${58 - i * 6}%` }} />
            <div className="skeleton h-2.5" style={{ width: `${40 - i * 4}%` }} />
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
  interpretacion = [],
}: SearchDialogProps) {
  const router = useRouter();
  const esMovil = useMediaQuery("(max-width: 639px)");
  const {
    hidratado,
    activo,
    items: itemsRecientes,
    busquedas: busquedasRecientes,
  } = useRecentHistory();

  const seleccionar = React.useCallback(
    (item: SearchIndexItem) => {
      // Solo guardamos la búsqueda cuando la persona abre un resultado: no
      // registramos cada pulsación ni búsquedas abandonadas.
      registrarBusqueda(query);
      onOpenChange(false);
      router.push(item.href);
    },
    [onOpenChange, query, router],
  );

  const grupos = React.useMemo(() => {
    const base = agruparItems(items);
    if (!esSugerencias) return base;
    return base
      .map((grupo) => ({ ...grupo, label: TITULO_SUGERENCIA[grupo.tipo] ?? grupo.label }))
      .sort((a, b) => ORDEN_SUGERENCIAS.indexOf(a.tipo) - ORDEN_SUGERENCIAS.indexOf(b.tipo));
  }, [items, esSugerencias]);

  const q = query.trim();
  const hayRecientes =
    esSugerencias &&
    hidratado &&
    activo &&
    (itemsRecientes.length > 0 || busquedasRecientes.length > 0);
  // Si hay historial local, las sugerencias pueden fallar o tardar sin ocultar
  // las consultas recientes: se muestran igualmente y el error queda en línea.
  const mostrarError = error && items.length === 0 && !hayRecientes;
  const mostrarCargando = loading && items.length === 0 && !mostrarError && !hayRecientes;
  const mostrarLista = !mostrarError && !mostrarCargando;
  const cargandoEnSegundoPlano = (refreshing || loading) && items.length > 0;
  const mostrarRecientes = mostrarLista && hayRecientes;
  const itemsHistorial = React.useMemo(
    () => itemsRecientes.slice(0, MAX_RECIENTOS_EN_BUSCADOR).map(itemDesdeHistorial),
    [itemsRecientes],
  );
  const busquedasHistorial = busquedasRecientes.slice(0, MAX_BUSQUEDAS_EN_BUSCADOR);
  const hayGrupos = grupos.length > 0 || mostrarRecientes;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="search-dialog-content inset-0 top-0 left-0 flex h-[100dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-card p-0 shadow-none sm:inset-auto sm:top-[9dvh] sm:bottom-auto sm:left-1/2 sm:h-auto sm:max-h-[82dvh] sm:w-[calc(100%-2rem)] sm:max-w-[660px] sm:-translate-x-1/2 sm:translate-y-0 sm:rounded-[20px] sm:border sm:border-border sm:bg-popover sm:shadow-2xl"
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
                esMovil
                  ? "Ciclo, sigla, centro o ciudad…"
                  : "Busca un ciclo, sigla, familia, ciudad o centro…"
              }
              aria-label="Buscar ciclos, siglas, familias, ciudades o centros"
              wrapperClassName="h-14 min-w-0 flex-1 border-b-0 px-3.5 sm:h-[3.75rem] sm:px-5"
              className="h-14 text-[16px]"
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
                  ? hayRecientes
                    ? `${itemsHistorial.length + busquedasHistorial.length} consultas recientes`
                    : `${items.length} sugerencias`
                  : `${formatEntero(total)} ${total === 1 ? "resultado" : "resultados"}${
                      interpretacion.length > 0
                        ? `. Interpretado como: ${interpretacion
                            .map((item) => `${item.alias}, ${item.etiqueta}`)
                            .join("; ")}`
                        : ""
                    }`}
          </p>

          {mostrarLista && !esSugerencias && interpretacion.length > 0 && (
            <div className="flex shrink-0 items-start border-b border-border/70 bg-secondary/25 px-4 py-2 text-[12px] leading-snug text-muted-foreground sm:px-5">
              <p className="min-w-0">
                <span className="font-medium text-foreground">Interpretado como </span>
                {formatearInterpretacion(interpretacion)}
              </p>
            </div>
          )}

          {mostrarError && (
            <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <span className="flex size-10 items-center justify-center rounded-full border border-border text-muted-foreground">
                <SearchIcon className="size-4" aria-hidden="true" />
              </span>
              <p className="text-[14.5px] font-medium text-foreground">
                No se pudo completar la búsqueda
              </p>
              <p className="max-w-xs text-[12.5px] leading-relaxed text-muted-foreground">
                Comprueba tu conexión e inténtalo de nuevo.
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-2 inline-flex h-10 items-center rounded-lg border border-border bg-transparent px-4 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary"
              >
                Reintentar
              </button>
            </div>
          )}

          {mostrarCargando && (
            <div role="status" aria-live="polite" className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-2">
              <span className="sr-only">Cargando el buscador…</span>
              <SkeletonResultados />
            </div>
          )}

          {mostrarLista && esSugerencias && !hayRecientes && (
            <div className="shrink-0 border-b border-border/70 px-4 pt-3 pb-2.5">
              <p className="px-1 text-[11px] font-medium text-muted-foreground">Prueba con</p>
              <div className="no-scrollbar -mx-4 mt-1.5 flex gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-1">
                {SUGERENCIAS.map((sugerencia) => (
                  <button
                    key={sugerencia}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onQueryChange(sugerencia)}
                    className="shrink-0 rounded-lg border border-border bg-transparent px-2.5 py-1 text-[12px] font-medium text-[var(--ink-soft)] transition-colors hover:bg-secondary hover:text-foreground active:bg-secondary"
                  >
                    {sugerencia}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mostrarLista && items.length === 0 && !esSugerencias && (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <span className="flex size-10 items-center justify-center rounded-full border border-border text-muted-foreground">
                <SearchIcon className="size-4" aria-hidden="true" />
              </span>
              <p className="text-[14.5px] font-medium text-foreground">
                Sin resultados para «{q}»
              </p>
              <p className="max-w-xs text-[12.5px] leading-relaxed text-muted-foreground">
                Prueba con el nombre oficial del ciclo, su sigla (DAM, DAW, TCAE…), una familia
                profesional, una ciudad o un centro.
              </p>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onQueryChange("")}
                className="mt-2 inline-flex h-10 items-center rounded-lg border border-border bg-transparent px-4 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary"
              >
                Limpiar búsqueda
              </button>
            </div>
          )}

          {mostrarLista && error && (items.length > 0 || hayRecientes) && (
            <div className="mx-3 mt-2 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-border bg-secondary/50 px-3 py-2 text-[12px] text-muted-foreground">
              <span>
                {esSugerencias
                  ? "No se pudieron cargar las sugerencias."
                  : "No se actualizaron los resultados."}
              </span>
              <button
                type="button"
                onClick={onRetry}
                className="shrink-0 font-semibold text-[var(--accent-strong)]"
              >
                Reintentar
              </button>
            </div>
          )}

          {/* La lista de cmdk siempre está en el DOM para que el input conserve un
              aria-controls válido; se oculta cuando no hay grupos que mostrar. */}
          <CommandList
            className={cn(
              "thin-scrollbar relative min-h-0 max-h-none flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))] transition-opacity sm:px-2.5 sm:pb-3",
              (!mostrarLista || !hayGrupos) && "hidden",
              cargandoEnSegundoPlano && "opacity-55",
            )}
            aria-busy={cargandoEnSegundoPlano || undefined}
          >
            {mostrarRecientes && itemsHistorial.length > 0 && (
              <CommandGroup heading="Consultas recientes" className={CLASE_GRUPO_CMD}>
                {itemsHistorial.map((item) => (
                  <ItemResultado key={item.id} item={item} onSelect={seleccionar} />
                ))}
              </CommandGroup>
            )}
            {mostrarRecientes && busquedasHistorial.length > 0 && (
              <CommandGroup heading="Búsquedas recientes" className={CLASE_GRUPO_CMD}>
                {busquedasHistorial.map((busqueda) => (
                  <CommandItem
                    key={busqueda.clave}
                    value={`busqueda-reciente:${busqueda.clave}`}
                    onSelect={() => onQueryChange(busqueda.consulta)}
                    className="group gap-2.5 rounded-lg px-2.5 py-2"
                  >
                    <History
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] leading-snug font-medium text-foreground">
                      {busqueda.consulta}
                    </span>
                    <span className="shrink-0 text-[11.5px] font-medium text-muted-foreground transition-colors group-data-[selected=true]:text-foreground">
                      Volver a buscar
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {mostrarLista &&
              grupos.map((grupo) => (
                <CommandGroup key={grupo.tipo} heading={grupo.label} className={CLASE_GRUPO_CMD}>
                  {grupo.items.map((item) => (
                    <ItemResultado key={item.id} item={item} onSelect={seleccionar} />
                  ))}
                </CommandGroup>
              ))}
          </CommandList>

          {/* Pie solo en escritorio: en móvil la lista aprovecha toda la pantalla */}
          <div className="search-dialog-footer hidden shrink-0 items-center justify-between gap-3 border-t border-border bg-secondary/35 px-4 py-2.5 text-[11px] text-muted-foreground sm:flex">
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
