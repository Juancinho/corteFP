"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  GraduationCap,
  History,
  RotateCcw,
  School,
  Search,
  Trash2,
  X,
} from "lucide-react";

import { useSearch } from "@/components/search/GlobalSearch";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecentHistory } from "@/hooks/use-recent-history";
import {
  MAX_BUSQUEDAS,
  MAX_HISTORIAL,
  MAX_POR_TIPO,
  construirHrefEntrada,
  subtituloEntrada,
  type BusquedaReciente,
  type EntradaHistorial,
  type HistorialReciente,
} from "@/lib/recent-history";
import { cn } from "@/lib/utils";

interface AvisoDeshacer {
  mensaje: string;
  previo: HistorialReciente;
}

const DURACION_AVISO_MS = 5000;

export function RecentHistoryManager() {
  const {
    hidratado,
    historial,
    activo,
    items,
    busquedas,
    borrarEntrada,
    borrarBusqueda,
    vaciarHistorial,
    restaurarHistorial,
    establecerActivo,
  } = useRecentHistory();
  const { openSearch } = useSearch();
  const [aviso, setAviso] = useState<AvisoDeshacer | null>(null);
  const temporizadorRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (temporizadorRef.current) clearTimeout(temporizadorRef.current);
    },
    [],
  );

  const mostrarAviso = useCallback((mensaje: string, previo: HistorialReciente) => {
    if (temporizadorRef.current) clearTimeout(temporizadorRef.current);
    setAviso({ mensaje, previo });
    temporizadorRef.current = setTimeout(() => {
      setAviso(null);
      temporizadorRef.current = null;
    }, DURACION_AVISO_MS);
  }, []);

  const descartarAviso = useCallback(() => {
    if (temporizadorRef.current) {
      clearTimeout(temporizadorRef.current);
      temporizadorRef.current = null;
    }
    setAviso(null);
  }, []);

  const deshacer = useCallback(() => {
    if (!aviso) return;
    descartarAviso();
    restaurarHistorial(aviso.previo);
  }, [aviso, descartarAviso, restaurarHistorial]);

  const quitarEntrada = useCallback(
    (entrada: EntradaHistorial) => {
      mostrarAviso("Consulta quitada", historial);
      borrarEntrada(entrada.id);
    },
    [borrarEntrada, historial, mostrarAviso],
  );

  const quitarBusqueda = useCallback(
    (busqueda: BusquedaReciente) => {
      mostrarAviso("Búsqueda quitada", historial);
      borrarBusqueda(busqueda.clave);
    },
    [borrarBusqueda, historial, mostrarAviso],
  );

  const vaciar = useCallback(() => {
    mostrarAviso("Historial borrado", historial);
    vaciarHistorial();
  }, [historial, mostrarAviso, vaciarHistorial]);

  const alternarActivo = useCallback(
    (siguiente: boolean) => {
      descartarAviso();
      establecerActivo(siguiente);
    },
    [descartarAviso, establecerActivo],
  );

  if (!hidratado) {
    return (
      <div className="panel p-5 sm:p-6" aria-busy="true">
        <span className="sr-only" role="status">
          Cargando consultas recientes…
        </span>
        <div className="space-y-4" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5" style={{ width: `${55 - i * 7}%` }} />
                <Skeleton className="h-2.5" style={{ width: `${35 - i * 4}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!activo) {
    return (
      <div className="panel flex flex-col items-start gap-3 p-5 sm:p-7">
        <span className="flex size-11 items-center justify-center rounded-full border border-border text-muted-foreground">
          <History className="size-5" aria-hidden="true" />
        </span>
        <h2 className="text-[20px] font-semibold tracking-[-0.025em] text-foreground">
          Las consultas recientes están desactivadas
        </h2>
        <p className="max-w-[540px] text-[13.5px] leading-relaxed text-muted-foreground">
          No guardamos los ciclos, centros ni búsquedas que abres en este dispositivo. Puedes
          volver a activarlas cuando quieras.
        </p>
        <button
          type="button"
          onClick={() => alternarActivo(true)}
          className="cta-button cta-primary mt-2"
        >
          Activar consultas recientes
        </button>
      </div>
    );
  }

  const hayContenido = items.length > 0 || busquedas.length > 0;
  const total = items.length + busquedas.length;

  return (
    <div className="max-w-[920px] space-y-6">
      {hayContenido && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="tnum text-[12.5px] text-muted-foreground">
            <span className="font-semibold text-foreground">{total}</span>{" "}
            {total === 1 ? "consulta guardada" : "consultas guardadas"} en este dispositivo
          </p>
          <button
            type="button"
            onClick={vaciar}
            className="inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Borrar historial
          </button>
        </div>
      )}

      {aviso && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-[var(--surface-soft)] px-3.5 py-2.5 text-[12.5px] text-foreground"
        >
          <span>{aviso.mensaje}</span>
          <button
            type="button"
            onClick={deshacer}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-[var(--accent-strong)] underline-offset-4 outline-none hover:bg-secondary hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Deshacer
          </button>
        </div>
      )}

      {!hayContenido ? (
        <div className="panel flex flex-col items-center px-5 py-12 text-center sm:px-10 sm:py-14">
          <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
            <History className="size-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-[22px] font-semibold tracking-[-0.025em] text-foreground">
            Aún no hay consultas recientes
          </h2>
          <p className="mt-2 max-w-[480px] text-[13.5px] leading-relaxed text-muted-foreground">
            Cuando abras un ciclo o la ficha de un centro, aparecerá aquí para volver en un toque.
            No guardamos tu nota ni datos de tu cuenta.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => openSearch()}
              className="cta-button cta-primary"
            >
              <Search className="size-4" aria-hidden="true" />
              Buscar un ciclo o centro
            </button>
            <Link href="/" prefetch={false} className="cta-button cta-ghost">
              Explorar el mapa
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : (
        <>
          {items.length > 0 && (
            <section aria-labelledby="recientes-ciclos-centros">
              <div className="mb-2.5 flex items-baseline justify-between gap-3">
                <h2
                  id="recientes-ciclos-centros"
                  className="font-display text-[20px] font-semibold tracking-[-0.025em] text-foreground"
                >
                  Ciclos y centros
                </h2>
                <span className="tnum text-[12px] text-muted-foreground">
                  {items.length} {items.length === 1 ? "consulta" : "consultas"}
                </span>
              </div>
              <div className="data-sheet">
                <ul className="divide-y divide-border/75">
                  {items.map((entrada) => {
                    const Icono = entrada.tipo === "ciclo" ? GraduationCap : School;
                    return (
                      <li
                        key={entrada.id}
                        className="flex items-center gap-1 px-3 py-1 sm:gap-2 sm:px-5"
                      >
                        <Link
                          href={construirHrefEntrada(entrada)}
                          prefetch={false}
                          className="group flex min-h-[56px] min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border text-[var(--accent-strong)]">
                            <Icono className="size-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] leading-snug font-medium text-foreground transition-colors group-hover:text-[var(--accent-strong)]">
                              <span className="sr-only">
                                {entrada.tipo === "ciclo" ? "Ciclo: " : "Centro: "}
                              </span>
                              {entrada.titulo}
                            </span>
                            <span className="mt-0.5 block truncate text-[12px] leading-relaxed text-muted-foreground">
                              {subtituloEntrada(entrada)}
                            </span>
                          </span>
                          <ArrowUpRight
                            className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-[var(--accent-strong)]"
                            aria-hidden="true"
                          />
                        </Link>
                        <button
                          type="button"
                          onClick={() => quitarEntrada(entrada)}
                          aria-label={`Quitar ${entrada.titulo} de consultas recientes`}
                          title="Quitar de consultas recientes"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:size-10"
                        >
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}

          {busquedas.length > 0 && (
            <section aria-labelledby="recientes-busquedas">
              <div className="mb-2.5 flex items-baseline justify-between gap-3">
                <h2
                  id="recientes-busquedas"
                  className="font-display text-[20px] font-semibold tracking-[-0.025em] text-foreground"
                >
                  Búsquedas recientes
                </h2>
                <span className="tnum text-[12px] text-muted-foreground">
                  {busquedas.length} {busquedas.length === 1 ? "búsqueda" : "búsquedas"}
                </span>
              </div>
              <div className="data-sheet">
                <ul className="divide-y divide-border/75">
                  {busquedas.map((busqueda) => (
                    <li
                      key={busqueda.clave}
                      className="flex items-center gap-1 px-3 py-1 sm:gap-2 sm:px-5"
                    >
                      <button
                        type="button"
                        onClick={() => openSearch(busqueda.consulta)}
                        className="group flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border text-[var(--accent-strong)]">
                          <Search className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] leading-snug font-medium text-foreground transition-colors group-hover:text-[var(--accent-strong)]">
                            «{busqueda.consulta}»
                          </span>
                          <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
                            Volver a buscar
                          </span>
                        </span>
                        <ArrowUpRight
                          className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-[var(--accent-strong)]"
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => quitarBusqueda(busqueda)}
                        aria-label={`Quitar la búsqueda «${busqueda.consulta}» de búsquedas recientes`}
                        title="Quitar de búsquedas recientes"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:size-10"
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
        </>
      )}

      <div className="flex flex-col gap-4 rounded-[16px] border border-border bg-[var(--surface-soft)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <p id="recientes-preferencia" className="text-[13px] font-medium text-foreground">
            Guardar consultas recientes en este dispositivo
          </p>
          <p className="mt-1 max-w-[580px] text-[12px] leading-relaxed text-muted-foreground">
            Se guardan solo en este navegador, no incluyen tu nota y no se envían a nuestros
            servidores. Guardamos como máximo {MAX_POR_TIPO} ciclos, {MAX_POR_TIPO} centros y{" "}
            {MAX_BUSQUEDAS} búsquedas ({MAX_HISTORIAL} consultas en total). Si desactivas esta
            opción, se borrará el historial actual.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={activo}
          aria-labelledby="recientes-preferencia"
          onClick={() => alternarActivo(!activo)}
          className="inline-flex h-11 w-12 shrink-0 items-center justify-center self-start rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:self-auto"
        >
          <span
            aria-hidden="true"
            className={cn(
              "relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors",
              activo ? "bg-[var(--accent-strong)]" : "bg-secondary",
            )}
          >
            <span
              className={cn(
                "size-5 rounded-full bg-white shadow-sm transition-transform",
                activo ? "translate-x-5" : "translate-x-0",
              )}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
