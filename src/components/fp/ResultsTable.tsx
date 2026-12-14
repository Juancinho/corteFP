"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Plus,
  RotateCcw,
  SearchX,
} from "lucide-react";

import { EscalaBadge, EstadoBadge, GradoBadge, TitularidadBadge } from "@/components/fp/Badges";
import { Sparkline } from "@/components/fp/Sparkline";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  MODALIDAD_LABEL,
  SORT_LABEL,
  TURNO_LABEL,
  type SortDir,
  type SortKey,
} from "@/lib/constants";
import { formatEntero, formatNota } from "@/lib/format";
import { compararNotaConUsuario } from "@/lib/fp-utils";
import { cn } from "@/lib/utils";
import type { ComparacionNota, RegistroFP } from "@/types/fp";

const POR_PAGINA = 10;

const CLASE_SCORE: Record<ComparacionNota["estado"], string> = {
  verde: "score-verde",
  ambar: "score-ambar",
  rojo: "score-rojo",
  sin_corte: "score-neutro",
  inactivo: "score-neutro",
};

function paginasVisibles(actual: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const paginas = new Set<number>([1, total, actual - 1, actual, actual + 1]);
  if (actual <= 3) {
    paginas.add(2);
    paginas.add(3);
    paginas.add(4);
  }
  if (actual >= total - 2) {
    paginas.add(total - 1);
    paginas.add(total - 2);
    paginas.add(total - 3);
  }
  const ordenadas = [...paginas].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const resultado: (number | "ellipsis")[] = [];
  let anterior = 0;
  for (const pagina of ordenadas) {
    if (anterior && pagina - anterior > 1) resultado.push("ellipsis");
    resultado.push(pagina);
    anterior = pagina;
  }
  return resultado;
}

function CabeceraOrdenable({
  columna,
  etiqueta,
  sortKey,
  sortDir,
  onSortChange,
}: {
  columna: SortKey;
  etiqueta: string;
  sortKey: SortKey;
  sortDir: SortDir;
  onSortChange: (key: SortKey, dir?: SortDir) => void;
}) {
  const activa = sortKey === columna;
  const Icono = !activa ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onSortChange(columna)}
      className={cn(
        "-mx-1 inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-[12px] font-medium transition-colors hover:text-foreground",
        activa ? "text-foreground" : "text-muted-foreground",
      )}
      title={`Ordenar por ${etiqueta.toLowerCase()}`}
    >
      {etiqueta}
      <Icono className={cn("size-3.5", activa ? "opacity-100" : "opacity-45")} />
    </button>
  );
}

function SkeletonResultados() {
  return (
    <div aria-hidden="true">
      {/* Tabla de escritorio */}
      <div className="hidden lg:block">
        <div className="border-b border-border px-4 py-3">
          <div className="flex gap-6">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="ml-auto h-3.5 w-16" />
          </div>
        </div>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-5 border-b border-border/70 px-4 py-4 last:border-0">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <div className="w-40 space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <div className="w-32 space-y-2">
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <div className="w-24 space-y-2">
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-4 w-12" />
            </div>
            <Skeleton className="h-7 w-16" />
            <Skeleton className="size-8 rounded-full" />
          </div>
        ))}
      </div>
      {/* Tarjetas móvil */}
      <div className="space-y-3 p-3 lg:hidden">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-[20px] border border-border p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-20 rounded-full" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="size-10 rounded-full" />
            </div>
            <div className="mt-4 flex items-end justify-between gap-4 border-t border-border pt-3">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-3/4" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-4 w-16 rounded-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface ResultsTableProps {
  /** Registros ya filtrados y ordenados. */
  registros: RegistroFP[];
  totalRegistros: number;
  sortKey: SortKey;
  sortDir: SortDir;
  onSortChange: (key: SortKey, dir?: SortDir) => void;
  usarNota: boolean;
  notaUsuario: number;
  escalaUsuario: number;
  compareIds: Set<string>;
  compareFull: boolean;
  onToggleCompare: (registro: RegistroFP) => void;
  onOpen: (registro: RegistroFP) => void;
  isFiltering: boolean;
  onReset: () => void;
  /** Página actual (1-indexada), controlada desde la URL. */
  pagina: number;
  onPaginaChange: (pagina: number) => void;
}

export function ResultsTable({
  registros,
  totalRegistros,
  sortKey,
  sortDir,
  onSortChange,
  usarNota,
  notaUsuario,
  escalaUsuario,
  compareIds,
  compareFull,
  onToggleCompare,
  onOpen,
  isFiltering,
  onReset,
  pagina,
  onPaginaChange,
}: ResultsTableProps) {
  const totalPaginas = Math.max(1, Math.ceil(registros.length / POR_PAGINA));
  const paginaActual = Math.min(Math.max(1, pagina), totalPaginas);
  const inicio = (paginaActual - 1) * POR_PAGINA;
  const fin = Math.min(inicio + POR_PAGINA, registros.length);
  const visibles = registros.slice(inicio, fin);

  const cambiarPagina = (nueva: number) => {
    const destino = Math.min(totalPaginas, Math.max(1, nueva));
    onPaginaChange(destino);
    if (typeof window !== "undefined") {
      const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.requestAnimationFrame(() => {
        document.getElementById("resultados")?.scrollIntoView({
          behavior: reducir ? "auto" : "smooth",
          block: "start",
        });
      });
    }
  };

  const evaluar = (registro: RegistroFP): ComparacionNota =>
    compararNotaConUsuario(registro, notaUsuario, escalaUsuario, usarNota);

  const hayHistorico = registros.some((r) =>
    (r.admision.historico ?? []).some((punto) => punto.notaCorte !== null),
  );

  const escalasCorte = Array.from(
    new Set(
      registros
        .filter((r) => r.admision.estado === "con_corte" && r.admision.notaCorte !== null)
        .map((r) => r.admision.escalaMaxima),
    ),
  );
  const escalaUnica = escalasCorte.length === 1 ? escalasCorte[0]! : null;

  const resumenNota = React.useMemo(() => {
    if (!usarNota) return null;
    const conteo = { verde: 0, ambar: 0, rojo: 0, sinCorte: 0 };
    for (const registro of registros) {
      const estado = compararNotaConUsuario(registro, notaUsuario, escalaUsuario, true).estado;
      if (estado === "verde") conteo.verde += 1;
      else if (estado === "ambar") conteo.ambar += 1;
      else if (estado === "rojo") conteo.rojo += 1;
      else conteo.sinCorte += 1;
    }
    return conteo;
  }, [registros, usarNota, notaUsuario, escalaUsuario]);

  return (
    <div id="resultados" className="scroll-mt-28">
      {/* Barra de resultados y orden */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-baseline gap-2" role="status" aria-live="polite">
          <p className="tnum text-[15px] font-bold tracking-[-0.02em] text-foreground">
            {formatEntero(registros.length)}{" "}
            {registros.length === 1 ? "resultado" : "resultados"}
          </p>
          {registros.length !== totalRegistros && (
            <p className="tnum text-[12px] text-muted-foreground">
              de {formatEntero(totalRegistros)} registros
            </p>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Qué es un registro"
                className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <Info className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              Cada fila es una combinación de centro, ciclo, modalidad, turno, vía de acceso y
              adjudicación. Un mismo ciclo puede aparecer varias veces si tiene varias vías o
              adjudicaciones publicadas.
            </TooltipContent>
          </Tooltip>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden text-[11.5px] font-medium text-muted-foreground sm:inline">
            Ordenar por
          </span>
          <Select
            value={sortKey}
            onValueChange={(valor) => {
              if (valor in SORT_LABEL) {
                const key = valor as SortKey;
                onSortChange(key, key === "nota" ? "desc" : "asc");
              }
            }}
          >
            <SelectTrigger
              aria-label="Ordenar resultados por"
              className="h-9 w-[164px] rounded-lg bg-[var(--surface-solid)] px-3 text-[12.5px] font-medium"
            >
              <SelectValue placeholder="Ordenar por" />
            </SelectTrigger>
            <SelectContent align="end">
              {(Object.keys(SORT_LABEL) as SortKey[]).map((key) => (
                <SelectItem key={key} value={key}>
                  {SORT_LABEL[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => onSortChange(sortKey, sortDir === "asc" ? "desc" : "asc")}
            aria-label={`Cambiar dirección del orden. Ahora: ${sortDir === "asc" ? "ascendente" : "descendente"}`}
            title={sortDir === "asc" ? "Orden ascendente" : "Orden descendente"}
            className="size-9 rounded-lg bg-[var(--surface-solid)]"
          >
            {sortDir === "asc" ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />}
          </Button>
        </div>
      </div>

      {resumenNota && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-[var(--surface-solid)] px-3.5 py-2.5 text-[12px]">
          <span className="font-medium text-foreground">
            Con tu nota {formatNota(notaUsuario)} / {escalaUsuario}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--success)]">
            <span className="size-1.5 rounded-full bg-current" />
            {resumenNota.verde} {resumenNota.verde === 1 ? "entras" : "entras"}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--warning)]">
            <span className="size-1.5 rounded-full bg-current" />
            {resumenNota.ambar} al límite
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--danger)]">
            <span className="size-1.5 rounded-full bg-current" />
            {resumenNota.rojo} por encima
          </span>
          {resumenNota.sinCorte > 0 && (
            <span className="text-muted-foreground">{resumenNota.sinCorte} sin corte numérico</span>
          )}
        </div>
      )}

      <div className="data-sheet">
        {isFiltering ? (
          <SkeletonResultados />
        ) : registros.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-14 text-center sm:px-8">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
              <SearchX className="size-5" />
            </div>
            <h3 className="mt-4 text-[17px] font-bold tracking-[-0.02em] text-foreground">
              Ningún registro coincide con estos filtros
            </h3>
            <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted-foreground">
              Prueba a quitar algún filtro, busca por el nombre oficial del ciclo o amplía la
              provincia. Solo mostramos registros publicados en los datos cargados.
            </p>
            <button type="button" onClick={onReset} className="cta-button cta-primary mt-5">
              <RotateCcw className="size-4" />
              Limpiar filtros
            </button>
          </div>
        ) : (
          <>
            {/* Tabla de escritorio */}
            <div className="hidden lg:block">
              <Table className="table-fixed">
                <caption className="sr-only">
                  Resultados de notas de corte. Ordenados por {SORT_LABEL[sortKey].toLowerCase()} en
                  sentido {sortDir === "asc" ? "ascendente" : "descendente"}.
                </caption>
                <TableHeader>
                  <TableRow className="border-b border-border bg-[var(--surface-soft)] hover:bg-[var(--surface-soft)]">
                    <TableHead
                      className={cn("pl-4", hayHistorico ? "w-[31%]" : "w-[35%]")}
                      aria-sort={sortKey === "ciclo" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <CabeceraOrdenable columna="ciclo" etiqueta="Ciclo" sortKey={sortKey} sortDir={sortDir} onSortChange={onSortChange} />
                    </TableHead>
                    <TableHead
                      className={cn(hayHistorico ? "w-[23%]" : "w-[25%]")}
                      aria-sort={sortKey === "centro" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <CabeceraOrdenable columna="centro" etiqueta="Centro" sortKey={sortKey} sortDir={sortDir} onSortChange={onSortChange} />
                    </TableHead>
                    <TableHead className={cn(hayHistorico ? "w-[16%]" : "w-[18%]")}>Vía y modalidad</TableHead>
                    <TableHead
                      className={cn(hayHistorico ? "w-[15%]" : "w-[16%]")}
                      aria-sort={sortKey === "nota" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <CabeceraOrdenable columna="nota" etiqueta="Corte" sortKey={sortKey} sortDir={sortDir} onSortChange={onSortChange} />
                        {escalaUnica !== null && <EscalaBadge escalaMaxima={escalaUnica} />}
                      </span>
                    </TableHead>
                    {hayHistorico && <TableHead className="w-[9%]">Histórico</TableHead>}
                    <TableHead className="w-[6%] pr-4 text-right">
                      <span className="sr-only">Comparar</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibles.map((registro) => {
                    const comparacion = evaluar(registro);
                    const activoScore = comparacion.estado !== "inactivo";
                    const seleccionado = compareIds.has(registro.id);
                    const nota = registro.admision.notaCorte;
                    const esCorte = registro.admision.estado === "con_corte" && nota !== null;
                    return (
                      <TableRow
                        key={registro.id}
                        data-score={activoScore ? comparacion.estado : undefined}
                        className="result-row table-row-focus cursor-pointer align-top"
                        onClick={() => onOpen(registro)}
                      >
                        <TableCell className="py-3.5 pl-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <GradoBadge grado={registro.ciclo.grado} />
                            {!registro.ciclo.codigoCiclo.startsWith("EDU-") && (
                              <span className="text-[10.5px] font-medium text-muted-foreground">
                                {registro.ciclo.codigoCiclo}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onOpen(registro);
                            }}
                            className="mt-1.5 line-clamp-2 text-left text-[13.5px] leading-[1.3] font-semibold tracking-[-0.01em] text-foreground underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:underline"
                          >
                            {registro.ciclo.nombre}
                          </button>
                          <p className="mt-1 truncate text-[11px] text-muted-foreground">
                            {registro.ciclo.familiaProfesional}
                          </p>
                        </TableCell>

                        <TableCell className="py-3.5">
                          <p className="line-clamp-2 text-[12.5px] leading-snug font-semibold text-foreground">
                            {registro.centro.nombre}
                          </p>
                          <p className="mt-1 truncate text-[11px] text-muted-foreground">
                            {registro.localidad}, {registro.provincia}
                          </p>
                          <div className="mt-1.5">
                            <TitularidadBadge titularidad={registro.centro.titularidad} />
                          </div>
                        </TableCell>

                        <TableCell className="py-3.5">
                          <p className="line-clamp-2 text-[12px] leading-snug font-medium text-foreground">
                            {registro.admision.viaAcceso}
                          </p>
                          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                            {MODALIDAD_LABEL[registro.ciclo.modalidad]} ·{" "}
                            {TURNO_LABEL[registro.ciclo.turno]}
                          </p>
                          <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">
                            {registro.admision.adjudicacion}
                          </p>
                        </TableCell>

                        <TableCell className="py-3.5">
                          {esCorte ? (
                            <>
                              <p className="tnum text-[21px] leading-none font-bold tracking-[-0.03em] text-foreground">
                                {formatNota(nota)}
                                <span className="ml-1 text-[11px] font-semibold text-muted-foreground">
                                  /{registro.admision.escalaMaxima}
                                </span>
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                {usarNota && comparacion.estado !== "inactivo" && (
                                  <span
                                    title={comparacion.detalle}
                                    className={cn(
                                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                      CLASE_SCORE[comparacion.estado],
                                    )}
                                  >
                                    <span className="size-1.5 rounded-full bg-current" />
                                    {comparacion.etiqueta}
                                  </span>
                                )}
                              </div>
                            </>
                          ) : (
                            <>
                              <p className="text-[20px] leading-none font-bold text-muted-foreground/70">
                                —
                              </p>
                              <div className="mt-1.5 flex flex-col items-start gap-1">
                                <EstadoBadge estado={registro.admision.estado} />
                                {usarNota && comparacion.estado !== "inactivo" && (
                                  <span
                                    title={comparacion.detalle}
                                    className={cn(
                                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                      CLASE_SCORE[comparacion.estado],
                                    )}
                                  >
                                    {comparacion.etiqueta}
                                  </span>
                                )}
                              </div>
                            </>
                          )}
                        </TableCell>

                        {hayHistorico && (
                          <TableCell className="py-3.5">
                            <Sparkline historico={registro.admision.historico} width={64} height={26} />
                          </TableCell>
                        )}

                        <TableCell className="py-3.5 pr-4 text-right">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onToggleCompare(registro);
                            }}
                            disabled={compareFull && !seleccionado}
                            aria-pressed={seleccionado}
                            aria-label={
                              seleccionado
                                ? `Quitar ${registro.ciclo.nombre} de ${registro.centro.nombre} del comparador`
                                : `Añadir ${registro.ciclo.nombre} de ${registro.centro.nombre} al comparador`
                            }
                            title={
                              compareFull && !seleccionado
                                ? "El comparador está lleno (máximo 4)"
                                : seleccionado
                                  ? "Quitar del comparador"
                                  : "Añadir al comparador"
                            }
                            className={cn(
                              "inline-flex size-9 items-center justify-center rounded-full border transition-[color,background-color,border-color,box-shadow,transform,opacity] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35",
                              seleccionado
                                ? "border-transparent bg-[var(--accent-strong)] text-white shadow-[0_8px_16px_-8px_color-mix(in_srgb,var(--accent-strong)_80%,transparent)] dark:text-slate-950"
                                : "border-border bg-[var(--surface-soft)] text-[var(--ink-soft)] hover:border-[color-mix(in_srgb,var(--accent-strong)_40%,var(--border))] hover:text-[var(--accent-strong)]",
                            )}
                          >
                            {seleccionado ? <Check className="size-4" /> : <Plus className="size-4" />}
                          </button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Tarjetas móvil / tablet */}
            <div className="space-y-3 p-3 lg:hidden">
              {visibles.map((registro) => {
                const comparacion = evaluar(registro);
                const activoScore = comparacion.estado !== "inactivo";
                const seleccionado = compareIds.has(registro.id);
                const nota = registro.admision.notaCorte;
                const esCorte = registro.admision.estado === "con_corte" && nota !== null;
                return (
                  <article
                    key={registro.id}
                    data-score={activoScore ? comparacion.estado : undefined}
                    className="result-card surface-card p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <GradoBadge grado={registro.ciclo.grado} />
                          {!registro.ciclo.codigoCiclo.startsWith("EDU-") && (
                            <span className="text-[10.5px] font-medium text-muted-foreground">
                              {registro.ciclo.codigoCiclo}
                            </span>
                          )}
                          {!esCorte && <EstadoBadge estado={registro.admision.estado} />}
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpen(registro)}
                          className="mt-2 block text-left text-[15.5px] leading-[1.22] font-bold tracking-[-0.025em] text-foreground underline-offset-4 hover:text-[var(--accent-strong)] hover:underline"
                        >
                          {registro.ciclo.nombre}
                        </button>
                        <p className="mt-1 text-[11.5px] text-muted-foreground">
                          {registro.ciclo.familiaProfesional}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onToggleCompare(registro);
                        }}
                        disabled={compareFull && !seleccionado}
                        aria-pressed={seleccionado}
                        aria-label={
                          seleccionado
                            ? `Quitar ${registro.ciclo.nombre} de ${registro.centro.nombre} del comparador`
                            : `Añadir ${registro.ciclo.nombre} de ${registro.centro.nombre} al comparador`
                        }
                        className={cn(
                          "inline-flex size-10 shrink-0 items-center justify-center rounded-full border transition-[color,background-color,border-color,box-shadow,transform,opacity] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35",
                          seleccionado
                            ? "border-transparent bg-[var(--accent-strong)] text-white shadow-[0_8px_16px_-8px_color-mix(in_srgb,var(--accent-strong)_80%,transparent)] dark:text-slate-950"
                            : "border-border bg-[var(--surface-soft)] text-[var(--ink-soft)]",
                        )}
                      >
                        {seleccionado ? <Check className="size-4" /> : <Plus className="size-4" />}
                      </button>
                    </div>

                    <div className="mt-3.5 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 border-t border-border/80 pt-3">
                      <div className="min-w-0">
                        <p className="text-[12.5px] leading-snug font-semibold text-foreground">
                          {registro.centro.nombre}
                        </p>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
                          {registro.localidad}, {registro.provincia}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <TitularidadBadge titularidad={registro.centro.titularidad} />
                          <span className="rounded-md border border-border bg-secondary/60 px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-soft)]">
                            {registro.admision.viaAcceso}
                          </span>
                        </div>
                        <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                          {MODALIDAD_LABEL[registro.ciclo.modalidad]} ·{" "}
                          {TURNO_LABEL[registro.ciclo.turno]} · {registro.admision.adjudicacion}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-[11px] font-medium text-muted-foreground">
                          Nota de corte
                        </p>
                        {esCorte ? (
                          <p className="tnum mt-0.5 text-[27px] leading-none font-bold tracking-[-0.035em] text-foreground">
                            {formatNota(nota)}
                            <span className="ml-0.5 text-[12px] font-semibold text-muted-foreground">
                              /{registro.admision.escalaMaxima}
                            </span>
                          </p>
                        ) : (
                          <p className="mt-0.5 text-[27px] leading-none font-bold text-muted-foreground/70">
                            —
                          </p>
                        )}
                        <div className="mt-1 flex items-center justify-end gap-1">
                          <EscalaBadge escalaMaxima={registro.admision.escalaMaxima} />
                        </div>
                        {hayHistorico && (
                          <div className="mt-1.5 flex justify-end">
                            <Sparkline historico={registro.admision.historico} width={72} height={26} />
                          </div>
                        )}
                      </div>
                    </div>

                    {usarNota && comparacion.estado !== "inactivo" && (
                      <div
                        className={cn(
                          "mt-3 flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11.5px] leading-snug font-semibold",
                          CLASE_SCORE[comparacion.estado],
                        )}
                      >
                        <span className="size-2 shrink-0 rounded-full bg-current" />
                        <span>
                          {comparacion.etiqueta}
                          <span className="ml-1 font-medium opacity-85">· {comparacion.detalle}</span>
                        </span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Paginación */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-secondary/25 px-3 py-3 sm:px-4">
              <p className="tnum text-[11.5px] text-muted-foreground">
                Mostrando <span className="font-semibold text-foreground">{formatEntero(inicio + 1)}</span>–
                <span className="font-semibold text-foreground">{formatEntero(fin)}</span> de{" "}
                <span className="font-semibold text-foreground">{formatEntero(registros.length)}</span>
              </p>

              {totalPaginas > 1 && (
                <nav aria-label="Paginación de resultados" className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => cambiarPagina(paginaActual - 1)}
                    disabled={paginaActual === 1}
                    aria-label="Página anterior"
                    className="size-9 rounded-full"
                  >
                    <ChevronLeft className="size-4" />
                  </Button>

                  <div className="hidden items-center gap-1 sm:flex">
                    {paginasVisibles(paginaActual, totalPaginas).map((item, index) =>
                      item === "ellipsis" ? (
                        <span
                          key={`ellipsis-${index}`}
                          className="inline-flex size-8 items-center justify-center text-xs text-muted-foreground"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => cambiarPagina(item)}
                          aria-label={`Página ${item}`}
                          aria-current={item === paginaActual ? "page" : undefined}
                          className={cn(
                            "tnum inline-flex size-9 items-center justify-center rounded-full text-[12.5px] font-semibold transition-colors",
                            item === paginaActual
                              ? "bg-[var(--accent-strong)] text-white shadow-[0_6px_14px_-8px_color-mix(in_srgb,var(--accent-strong)_80%,transparent)] dark:text-slate-950"
                              : "text-[var(--ink-soft)] hover:bg-secondary",
                          )}
                        >
                          {item}
                        </button>
                      ),
                    )}
                  </div>
                  <span className="tnum px-2 text-[12px] font-semibold text-[var(--ink-soft)] sm:hidden">
                    {paginaActual} / {totalPaginas}
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => cambiarPagina(paginaActual + 1)}
                    disabled={paginaActual === totalPaginas}
                    aria-label="Página siguiente"
                    className="size-9 rounded-full"
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </nav>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
