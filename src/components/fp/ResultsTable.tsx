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
  ListChecks,
  ListPlus,
  Plus,
  RotateCcw,
  SearchX,
} from "lucide-react";

import { EscalaBadge, EstadoBadge, TitularidadTexto } from "@/components/fp/Badges";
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
  esAdjudicacionExcepcion,
  GRADO_LABEL,
  MODALIDAD_LABEL,
  SORT_LABEL,
  TURNO_LABEL,
  type SortDir,
  type SortKey,
} from "@/lib/constants";
import { formatEntero, formatNota } from "@/lib/format";
import { compararNotaConUsuario } from "@/lib/fp-utils";
import { resolverHistorico } from "@/lib/historico";
import { getClavePreferencia } from "@/lib/lista-preferencias";
import {
  CLASE_SCORE_BARRA,
  CLASE_SCORE_BARRA_BASE,
  CLASE_SCORE_TEXTO,
  porcentajeNota,
} from "@/lib/score-styles";
import { cn } from "@/lib/utils";
import type { ComparacionNota, DatasetHistorico, RegistroFP } from "@/types/fp";

const POR_PAGINA = 10;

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
  align = "left",
}: {
  columna: SortKey;
  etiqueta: string;
  sortKey: SortKey;
  sortDir: SortDir;
  onSortChange: (key: SortKey, dir?: SortDir) => void;
  align?: "left" | "right";
}) {
  const activa = sortKey === columna;
  const Icono = !activa ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onSortChange(columna)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md py-1 text-[11.5px] font-medium transition-colors hover:text-foreground",
        align === "right" ? "flex-row-reverse" : "-ml-1 pr-1",
        activa ? "text-foreground" : "text-muted-foreground",
      )}
      title={
        columna === "nota"
          ? "Ordenar por último corte publicado"
          : `Ordenar por ${etiqueta.toLowerCase()}`
      }
    >
      {etiqueta}
      <Icono className={cn("size-3", activa ? "opacity-100" : "opacity-40")} />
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
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="ml-auto h-3 w-12" />
          </div>
        </div>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-6 border-b border-border/70 px-4 py-3.5 last:border-0">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-3/4" />
            </div>
            <div className="w-40 space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <div className="w-32 space-y-2">
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <div className="flex w-16 flex-col items-end gap-2">
              <Skeleton className="h-5 w-12" />
              <Skeleton className="h-3 w-16" />
            </div>
            <Skeleton className="size-8 rounded-lg" />
          </div>
        ))}
      </div>
      {/* Filas móvil */}
      <div className="divide-y divide-border lg:hidden">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="px-4 py-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="size-9 rounded-lg" />
            </div>
            <div className="mt-3 flex items-end justify-between gap-4">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-7 w-16" />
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
  /** Comunidad del explorador, para enlazar la explicación de su baremo. */
  comunidadId?: string;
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
  listIds: Set<string>;
  listaFull: boolean;
  onToggleList: (registro: RegistroFP) => void;
  onOpen: (registro: RegistroFP) => void;
  isFiltering: boolean;
  onReset: () => void;
  /** Página actual (1-indexada), controlada desde la URL. */
  pagina: number;
  onPaginaChange: (pagina: number) => void;
  /** Histórico sidecar de la comunidad, si ya se ha cargado. */
  historico?: DatasetHistorico | null;
}

export function ResultsTable({
  registros,
  comunidadId,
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
  listIds,
  listaFull,
  onToggleList,
  onOpen,
  isFiltering,
  onReset,
  pagina,
  onPaginaChange,
  historico = null,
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
    (resolverHistorico(r, historico)?.puntos ?? r.admision.historico ?? []).some(
      (punto) => punto.notaCorte !== null,
    ),
  );
  const historicoEsEjemplo = historico?.isSampleData ?? false;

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
    const conteo = { verde: 0, ambar: 0, rojo: 0, sinCorte: 0, noComparable: 0 };
    for (const registro of registros) {
      const estado = compararNotaConUsuario(registro, notaUsuario, escalaUsuario, true).estado;
      if (estado === "verde") conteo.verde += 1;
      else if (estado === "ambar") conteo.ambar += 1;
      else if (estado === "rojo") conteo.rojo += 1;
      else if (estado === "no_comparable") conteo.noComparable += 1;
      else conteo.sinCorte += 1;
    }
    return conteo;
  }, [registros, usarNota, notaUsuario, escalaUsuario]);

  return (
    <div id="resultados" className="scroll-mt-28">
      {/* Barra de resultados y orden */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
        <div className="flex items-baseline gap-2" role="status" aria-live="polite">
          <p className="tnum text-[14px] font-semibold tracking-[-0.015em] text-foreground">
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
              Cada fila es una combinación de centro, ciclo, modalidad, turno, curso, vía de acceso
              y adjudicación. Un mismo ciclo puede aparecer varias veces si tiene varias vías,
              cursos o adjudicaciones publicadas.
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
              className="h-9 w-[142px] rounded-lg bg-[var(--surface-solid)] px-2.5 text-[12.5px] font-medium shadow-none sm:w-[160px] sm:px-3"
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
            className="size-9 rounded-lg bg-[var(--surface-solid)] shadow-none"
          >
            {sortDir === "asc" ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />}
          </Button>
        </div>
      </div>

      {resumenNota && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-border py-2.5 text-[12px]">
          <span className="tnum font-medium text-foreground">
            Con tu nota {formatNota(notaUsuario)}{" "}
            <span className="text-muted-foreground">/ {escalaUsuario}</span>
            <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
              frente al último corte publicado · orientativo
            </span>
          </span>
          <span className="tnum inline-flex items-center gap-1.5 font-medium text-[var(--success)]">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {resumenNota.verde} {resumenNota.verde === 1 ? "supera" : "superan"} el último corte
          </span>
          <span className="tnum inline-flex items-center gap-1.5 font-medium text-[var(--warning)]">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {resumenNota.ambar} cerca del corte (±0,5)
          </span>
          <span className="tnum inline-flex items-center gap-1.5 font-medium text-[var(--danger)]">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {resumenNota.rojo} por debajo del último corte
          </span>
          {resumenNota.noComparable > 0 && (
            <span className="tnum text-muted-foreground">
              {resumenNota.noComparable} en otra escala (sin comparar)
            </span>
          )}
          {resumenNota.sinCorte > 0 && (
            <span className="tnum text-muted-foreground">
              {resumenNota.sinCorte} sin corte numérico o sin datos publicados
            </span>
          )}
        </div>
      )}

      <div className="data-sheet">
        {isFiltering ? (
          <SkeletonResultados />
        ) : registros.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-14 text-center sm:px-8">
            <div className="flex size-11 items-center justify-center rounded-full border border-border text-muted-foreground">
              <SearchX className="size-4" />
            </div>
            <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.015em] text-foreground">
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
                  Resultados de últimos cortes publicados. Ordenados por{" "}
                  {SORT_LABEL[sortKey].toLowerCase()} en sentido{" "}
                  {sortDir === "asc" ? "ascendente" : "descendente"}.
                </caption>
                <TableHeader>
                  <TableRow className="border-b border-border bg-[var(--surface-soft)] hover:bg-[var(--surface-soft)]">
                    <TableHead
                      className={cn("h-10 pl-4 text-[11.5px] font-medium", hayHistorico ? "w-[32%]" : "w-[36%]")}
                      aria-sort={sortKey === "ciclo" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <CabeceraOrdenable columna="ciclo" etiqueta="Ciclo" sortKey={sortKey} sortDir={sortDir} onSortChange={onSortChange} />
                    </TableHead>
                    <TableHead
                      className={cn("h-10 text-[11.5px] font-medium", hayHistorico ? "w-[23%]" : "w-[25%]")}
                      aria-sort={sortKey === "centro" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <CabeceraOrdenable columna="centro" etiqueta="Centro" sortKey={sortKey} sortDir={sortDir} onSortChange={onSortChange} />
                    </TableHead>
                    <TableHead className={cn("h-10 text-[11.5px] font-medium", hayHistorico ? "w-[17%]" : "w-[18%]")}>
                      Vía y modalidad
                    </TableHead>
                    <TableHead
                      className={cn("h-10 text-right text-[11.5px] font-medium", hayHistorico ? "w-[14%]" : "w-[15%]")}
                      aria-sort={sortKey === "nota" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <span className="flex w-full flex-wrap items-center justify-end gap-x-2 gap-y-0.5">
                        <CabeceraOrdenable columna="nota" etiqueta="Último corte" sortKey={sortKey} sortDir={sortDir} onSortChange={onSortChange} align="right" />
                        {escalaUnica !== null && (
                          <EscalaBadge escalaMaxima={escalaUnica} comunidadId={comunidadId} />
                        )}
                      </span>
                    </TableHead>
                    {hayHistorico && (
                      <TableHead className="h-10 w-[8%] text-right text-[11.5px] font-medium">
                        Histórico
                        {historicoEsEjemplo && (
                          <span className="ml-1 text-[10px] font-medium text-[var(--warning)]">
                            ej.
                          </span>
                        )}
                      </TableHead>
                    )}
                    <TableHead className="h-10 w-[10%] pr-4 text-right">
                      <span className="sr-only">Comparar y guardar en mi lista</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibles.map((registro) => {
                    const comparacion = evaluar(registro);
                    const activoScore = comparacion.estado !== "inactivo";
                    const seleccionado = compareIds.has(registro.id);
                    const enLista = listIds.has(getClavePreferencia(registro));
                    const nota = registro.admision.notaCorte;
                    const esCorte = registro.admision.estado === "con_corte" && nota !== null;
                    const escalaEnFila =
                      registro.admision.escalaMaxima !== 10 &&
                      escalaUnica !== registro.admision.escalaMaxima;
                    const mostrarAdjudicacion = esAdjudicacionExcepcion(registro.admision.adjudicacion);
                    const notaActiva = usarNota && comparacion.estado !== "inactivo";
                    return (
                      <TableRow
                        key={registro.id}
                        data-score={activoScore ? comparacion.estado : undefined}
                        className="result-row table-row-focus cursor-pointer"
                        onClick={() => onOpen(registro)}
                      >
                        <TableCell className="py-2.5 pl-4 align-middle">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onOpen(registro);
                            }}
                            title={registro.ciclo.nombre}
                            className="line-clamp-2 text-left text-[13px] leading-[1.32] font-semibold tracking-[-0.01em] text-foreground underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:underline"
                          >
                            {registro.ciclo.nombre}
                          </button>
                          <p className="mt-0.5 truncate text-[11px] leading-snug text-muted-foreground">
                            <span className="font-medium text-[var(--ink-soft)]">
                              {GRADO_LABEL[registro.ciclo.grado]}
                            </span>{" "}
                            · {registro.ciclo.familiaProfesional}
                          </p>
                        </TableCell>

                        <TableCell className="py-2.5 align-middle">
                          <p
                            className="line-clamp-2 text-[12.5px] leading-snug font-medium text-foreground"
                            title={registro.centro.nombre}
                          >
                            {registro.centro.nombre}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] leading-snug text-muted-foreground">
                            {registro.localidad}, {registro.provincia} ·{" "}
                            <TitularidadTexto titularidad={registro.centro.titularidad} />
                          </p>
                        </TableCell>

                        <TableCell className="py-2.5 align-middle">
                          <p
                            className="truncate text-[12px] leading-snug font-medium text-foreground"
                            title={registro.admision.viaAcceso}
                          >
                            {registro.admision.viaAcceso}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] leading-snug text-muted-foreground">
                            {MODALIDAD_LABEL[registro.ciclo.modalidad]} · {TURNO_LABEL[registro.ciclo.turno]}
                            {mostrarAdjudicacion ? ` · ${registro.admision.adjudicacion}` : ""}
                          </p>
                        </TableCell>

                        <TableCell className="py-2.5 text-right align-middle">
                          {esCorte ? (
                            <>
                              <p
                                className={cn(
                                  "tnum text-[19px] leading-none font-semibold tracking-[-0.03em]",
                                  notaActiva
                                    ? CLASE_SCORE_TEXTO[comparacion.estado]
                                    : "text-foreground",
                                )}
                              >
                                {formatNota(nota)}
                                {escalaEnFila && (
                                  <span className="ml-0.5 text-[10.5px] font-medium text-muted-foreground">
                                    /{registro.admision.escalaMaxima}
                                  </span>
                                )}
                              </p>
                              <div className="mt-1.5 flex justify-end">
                                <div
                                  className={cn("h-[2px] w-11 overflow-hidden rounded-full", CLASE_SCORE_BARRA_BASE)}
                                  aria-hidden="true"
                                >
                                  <div
                                    className={cn(
                                      "h-full rounded-full",
                                      notaActiva
                                        ? CLASE_SCORE_BARRA[comparacion.estado]
                                        : CLASE_SCORE_BARRA.inactivo,
                                    )}
                                    style={{
                                      width: `${porcentajeNota(nota, registro.admision.escalaMaxima)}%`,
                                    }}
                                  />
                                </div>
                              </div>
                              <div className="mt-1 flex justify-end">
                                {notaActiva && (
                                  <span
                                    title={comparacion.detalle}
                                    className={cn(
                                      "inline-flex items-center gap-1 text-[10.5px] font-medium",
                                      CLASE_SCORE_TEXTO[comparacion.estado],
                                    )}
                                  >
                                    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                                    {comparacion.etiqueta}
                                  </span>
                                )}
                              </div>
                            </>
                          ) : (
                            <>
                              <p className="text-[19px] leading-none font-semibold text-muted-foreground/60">
                                —
                              </p>
                              <div className="mt-1 flex flex-col items-end gap-0.5">
                                <EstadoBadge estado={registro.admision.estado} />
                                {usarNota && comparacion.estado !== "inactivo" && (
                                  <span
                                    title={comparacion.detalle}
                                    className={cn(
                                      "inline-flex items-center gap-1 text-[10.5px] font-medium",
                                      CLASE_SCORE_TEXTO[comparacion.estado],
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
                          <TableCell className="py-2.5 pr-2 text-right align-middle">
                            <Sparkline
                              historico={resolverHistorico(registro, historico)?.puntos}
                              escalaMaxima={registro.admision.escalaMaxima}
                              width={60}
                              height={24}
                            />
                          </TableCell>
                        )}

                        <TableCell className="py-2.5 pr-4 text-right align-middle">
                          <div className="inline-flex items-center justify-end gap-1">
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
                                "inline-flex size-8 items-center justify-center rounded-lg transition-[color,background-color,transform] outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 disabled:pointer-events-none disabled:opacity-30",
                                seleccionado
                                  ? "bg-[var(--accent-strong)] text-white hover:bg-[var(--accent-strong)] hover:text-white dark:text-neutral-950"
                                  : "text-muted-foreground/60 hover:bg-secondary hover:text-foreground",
                              )}
                            >
                              {seleccionado ? <Check className="size-3.5" /> : <Plus className="size-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                onToggleList(registro);
                              }}
                              disabled={listaFull && !enLista}
                              aria-pressed={enLista}
                              aria-label={
                                enLista
                                  ? `Quitar ${registro.ciclo.nombre} de ${registro.centro.nombre} de mi lista`
                                  : listaFull
                                    ? `Tu lista está llena (máximo 20). Quita uno en Mi lista para añadir ${registro.ciclo.nombre} de ${registro.centro.nombre}`
                                    : `Añadir ${registro.ciclo.nombre} de ${registro.centro.nombre} a mi lista`
                              }
                              title={
                                enLista
                                  ? "Quitar de mi lista"
                                  : listaFull
                                    ? "Tu lista está llena (máximo 20)"
                                    : "Añadir a mi lista"
                              }
                              className={cn(
                                "inline-flex size-8 items-center justify-center rounded-lg transition-[color,background-color,transform] outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 disabled:pointer-events-none disabled:opacity-30",
                                enLista
                                  ? "bg-[var(--accent-strong)] text-white hover:bg-[var(--accent-strong)] hover:text-white dark:text-neutral-950"
                                  : "text-muted-foreground/60 hover:bg-secondary hover:text-foreground",
                              )}
                            >
                              {enLista ? <ListChecks className="size-3.5" /> : <ListPlus className="size-4" />}
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Filas móvil / tablet: lista plana con divisores, sin tarjetas apiladas */}
            <div className="divide-y divide-black/[0.06] lg:hidden dark:divide-white/[0.06]">
              {visibles.map((registro) => {
                const comparacion = evaluar(registro);
                const activoScore = comparacion.estado !== "inactivo";
                const seleccionado = compareIds.has(registro.id);
                const enLista = listIds.has(getClavePreferencia(registro));
                const nota = registro.admision.notaCorte;
                const esCorte = registro.admision.estado === "con_corte" && nota !== null;
                const escalaEnFila =
                  registro.admision.escalaMaxima !== 10 &&
                  escalaUnica !== registro.admision.escalaMaxima;
                const mostrarAdjudicacion = esAdjudicacionExcepcion(registro.admision.adjudicacion);
                const notaActiva = usarNota && comparacion.estado !== "inactivo";
                return (
                  <article
                    key={registro.id}
                    data-score={activoScore ? comparacion.estado : undefined}
                    className="result-card relative cursor-pointer px-4 py-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onOpen(registro)}
                          className="line-clamp-2 text-left text-[14.5px] leading-[1.25] font-semibold tracking-[-0.02em] text-foreground underline-offset-4 after:absolute after:inset-0 after:content-[''] hover:text-[var(--accent-strong)] hover:underline"
                        >
                          {registro.ciclo.nombre}
                        </button>
                        <p className="mt-0.5 truncate text-[11px] leading-snug text-muted-foreground">
                          <span className="font-medium text-[var(--ink-soft)]">
                            {GRADO_LABEL[registro.ciclo.grado]}
                          </span>{" "}
                          · {registro.ciclo.familiaProfesional}
                        </p>
                      </div>
                      <div className="relative z-10 flex shrink-0 items-center gap-1">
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
                            "inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-[color,background-color,transform] outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 disabled:pointer-events-none disabled:opacity-30",
                            seleccionado
                              ? "bg-[var(--accent-strong)] text-white hover:bg-[var(--accent-strong)] hover:text-white dark:text-neutral-950"
                              : "text-muted-foreground/65 hover:bg-secondary hover:text-foreground",
                          )}
                        >
                          {seleccionado ? <Check className="size-4" /> : <Plus className="size-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onToggleList(registro);
                          }}
                          disabled={listaFull && !enLista}
                          aria-pressed={enLista}
                          aria-label={
                            enLista
                              ? `Quitar ${registro.ciclo.nombre} de ${registro.centro.nombre} de mi lista`
                              : listaFull
                                ? `Tu lista está llena (máximo 20). Quita uno en Mi lista para añadir ${registro.ciclo.nombre} de ${registro.centro.nombre}`
                                : `Añadir ${registro.ciclo.nombre} de ${registro.centro.nombre} a mi lista`
                          }
                          className={cn(
                            "inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-[color,background-color,transform] outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 disabled:pointer-events-none disabled:opacity-30",
                            enLista
                              ? "bg-[var(--accent-strong)] text-white hover:bg-[var(--accent-strong)] hover:text-white dark:text-neutral-950"
                              : "text-muted-foreground/65 hover:bg-secondary hover:text-foreground",
                          )}
                        >
                          {enLista ? <ListChecks className="size-4" /> : <ListPlus className="size-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
                      <div className="min-w-0">
                        <p className="line-clamp-1 text-[12.5px] leading-snug font-medium text-foreground">
                          {registro.centro.nombre}
                        </p>
                        <p className="mt-0.5 truncate text-[11.5px] leading-snug text-muted-foreground">
                          {registro.localidad}, {registro.provincia} ·{" "}
                          <TitularidadTexto titularidad={registro.centro.titularidad} />
                        </p>
                        <p className="mt-0.5 truncate text-[11.5px] leading-snug text-muted-foreground">
                          {registro.admision.viaAcceso} · {MODALIDAD_LABEL[registro.ciclo.modalidad]} ·{" "}
                          {TURNO_LABEL[registro.ciclo.turno]}
                          {mostrarAdjudicacion ? ` · ${registro.admision.adjudicacion}` : ""}
                        </p>
                      </div>

                      <div className="text-right">
                        {esCorte ? (
                          <>
                            <p
                              className={cn(
                                "tnum text-[25px] leading-none font-semibold tracking-[-0.035em]",
                                notaActiva
                                  ? CLASE_SCORE_TEXTO[comparacion.estado]
                                  : "text-foreground",
                              )}
                            >
                              {formatNota(nota)}
                              {escalaEnFila && (
                                <span className="ml-0.5 text-[11px] font-medium text-muted-foreground">
                                  /{registro.admision.escalaMaxima}
                                </span>
                              )}
                            </p>
                            <div className="mt-1.5 flex justify-end">
                              <div
                                className={cn("h-[2px] w-12 overflow-hidden rounded-full", CLASE_SCORE_BARRA_BASE)}
                                aria-hidden="true"
                              >
                                <div
                                  className={cn(
                                    "h-full rounded-full",
                                    notaActiva
                                      ? CLASE_SCORE_BARRA[comparacion.estado]
                                      : CLASE_SCORE_BARRA.inactivo,
                                  )}
                                  style={{
                                    width: `${porcentajeNota(nota, registro.admision.escalaMaxima)}%`,
                                  }}
                                />
                              </div>
                            </div>
                          </>
                        ) : (
                          <p className="text-[25px] leading-none font-semibold text-muted-foreground/60">
                            —
                          </p>
                        )}
                        {!esCorte && (
                          <div className="mt-1 flex justify-end">
                            <EstadoBadge estado={registro.admision.estado} />
                          </div>
                        )}
                        {hayHistorico && (
                          <div className="mt-1 flex justify-end">
                            <Sparkline
                              historico={resolverHistorico(registro, historico)?.puntos}
                              escalaMaxima={registro.admision.escalaMaxima}
                              width={68}
                              height={24}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {notaActiva && (
                      <p
                        className={cn(
                          "mt-2 flex items-center gap-1.5 text-[11.5px] leading-snug font-medium",
                          CLASE_SCORE_TEXTO[comparacion.estado],
                        )}
                      >
                        <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
                        <span>
                          {comparacion.etiqueta}
                          <span className="font-normal opacity-80"> · {comparacion.detalle}</span>
                        </span>
                      </p>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Paginación */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-[var(--surface-soft)] px-3 py-2.5 sm:px-4">
              <p className="tnum text-[11.5px] text-muted-foreground">
                Mostrando <span className="font-medium text-foreground">{formatEntero(inicio + 1)}</span>–
                <span className="font-medium text-foreground">{formatEntero(fin)}</span> de{" "}
                <span className="font-medium text-foreground">{formatEntero(registros.length)}</span>
              </p>

              {totalPaginas > 1 && (
                <nav aria-label="Paginación de resultados" className="flex items-center gap-0.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => cambiarPagina(paginaActual - 1)}
                    disabled={paginaActual === 1}
                    aria-label="Página anterior"
                    className="size-8 rounded-lg border-transparent bg-transparent shadow-none hover:bg-secondary"
                  >
                    <ChevronLeft className="size-4" />
                  </Button>

                  <div className="hidden items-center gap-0.5 sm:flex">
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
                            "tnum inline-flex size-8 items-center justify-center rounded-lg text-[12px] font-medium transition-colors",
                            item === paginaActual
                              ? "bg-[var(--accent-strong)] text-white dark:text-neutral-950"
                              : "text-[var(--ink-soft)] hover:bg-secondary hover:text-foreground",
                          )}
                        >
                          {item}
                        </button>
                      ),
                    )}
                  </div>
                  <span className="tnum px-2 text-[12px] font-medium text-[var(--ink-soft)] sm:hidden">
                    {paginaActual} / {totalPaginas}
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => cambiarPagina(paginaActual + 1)}
                    disabled={paginaActual === totalPaginas}
                    aria-label="Página siguiente"
                    className="size-8 rounded-lg border-transparent bg-transparent shadow-none hover:bg-secondary"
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
