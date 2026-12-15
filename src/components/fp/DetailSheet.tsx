"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  Info,
  ListChecks,
  ListPlus,
  MapPin,
  Navigation,
  Plus,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { Button as GlassButton } from "glisse";

import { EstadoBadge, SampleBadge, TitularidadTexto } from "@/components/fp/Badges";
import { TrendChart } from "@/components/fp/TrendChart";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { CcaaMetadata } from "@/data/ccaa-metadata";
import {
  esAdjudicacionExcepcion,
  ESTADO_DESCRIPCION,
  ESTADO_LABEL,
  GRADO_LABEL,
  MODALIDAD_LABEL,
  TURNO_LABEL,
} from "@/lib/constants";
import { AVISO_ORIENTATIVO, AVISO_ORIENTATIVO_CORTO } from "@/lib/copy";
import {
  formatCursoCorto,
  formatDiferencia,
  formatFecha,
  formatNota,
} from "@/lib/format";
import { compararNotaConUsuario, getFilasMismaOferta } from "@/lib/fp-utils";
import {
  analizarHistorico,
  ESTADO_PUNTO_LABEL,
  GRANULARIDAD_LABEL,
  resolverHistorico,
} from "@/lib/historico";
import { getClavePreferencia } from "@/lib/lista-preferencias";
import {
  CLASE_SCORE_BARRA,
  CLASE_SCORE_BARRA_BASE,
  CLASE_SCORE_TEXTO,
  porcentajeNota,
} from "@/lib/score-styles";
import { cn } from "@/lib/utils";
import type { DatasetHistorico, RegistroFP } from "@/types/fp";

const CLASE_SCORE = {
  verde: "score-verde",
  ambar: "score-ambar",
  rojo: "score-rojo",
  sin_corte: "score-neutro",
  no_comparable: "score-neutro",
  inactivo: "score-neutro",
} as const;

export interface DetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registro: RegistroFP | null;
  registrosComunidad: RegistroFP[];
  meta: CcaaMetadata;
  onSelectRegistro: (registro: RegistroFP) => void;
  selectedCompareIds: Set<string>;
  compareFull: boolean;
  onToggleCompare: (registro: RegistroFP) => void;
  selectedListIds: Set<string>;
  listaFull: boolean;
  onToggleList: (registro: RegistroFP) => void;
  usarNota: boolean;
  notaUsuario: number;
  escalaUsuario: number;
  /** Histórico sidecar de la comunidad (puede llegar después de abrir la ficha). */
  historico?: DatasetHistorico | null;
  cargandoHistorico?: boolean;
}

export function DetailSheet({
  open,
  onOpenChange,
  registro,
  registrosComunidad,
  meta,
  onSelectRegistro,
  selectedCompareIds,
  compareFull,
  onToggleCompare,
  selectedListIds,
  listaFull,
  onToggleList,
  usarNota,
  notaUsuario,
  escalaUsuario,
  historico,
  cargandoHistorico = false,
}: DetailSheetProps) {
  if (!registro) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" showCloseButton={false} className="p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Detalle del ciclo</SheetTitle>
            <SheetDescription>No hay ningún registro seleccionado.</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    );
  }

  const { centro, ciclo, admision, provincia, localidad } = registro;
  const esCorte = admision.estado === "con_corte" && admision.notaCorte !== null;
  const seleccionadoComparador = selectedCompareIds.has(registro.id);
  const enLista = selectedListIds.has(getClavePreferencia(registro));
  const filasOferta = getFilasMismaOferta(registrosComunidad, registro);
  const comparacion = compararNotaConUsuario(registro, notaUsuario, escalaUsuario, usarNota);
  const historicoResuelto = resolverHistorico(registro, historico);
  const analisisHistorico = analizarHistorico(
    historicoResuelto?.puntos ?? admision.historico,
    admision.escalaMaxima,
  );
  const tendencia = analisisHistorico.variacion;
  const subtituloEvolucion = historicoResuelto
    ? historicoResuelto.granularidad === "via"
      ? "Nota de corte de esta vía en los cursos publicados."
      : `${GRANULARIDAD_LABEL[historicoResuelto.granularidad]}.`
    : "Nota de corte de esta vía en cursos anteriores.";
  const coords = centro.coordenadas;
  const mostrarAdjudicacion = esAdjudicacionExcepcion(admision.adjudicacion);
  const mostrarEscala = admision.escalaMaxima !== 10;

  // Consulta de geocodificación limpia: sin repetir localidad y provincia cuando
  // coinciden (Madrid, Madrid) y con país para desambiguar centros homónimos.
  const consultaMapa = [
    centro.nombre,
    localidad,
    provincia.trim().toLowerCase() !== localidad.trim().toLowerCase() ? provincia : null,
    "España",
  ]
    .filter(Boolean)
    .join(", ");
  const urlMapa = coords
    ? `https://www.openstreetmap.org/?mlat=${coords[1]}&mlon=${coords[0]}#map=17/${coords[1]}/${coords[0]}`
    : `https://www.openstreetmap.org/search?query=${encodeURIComponent(consultaMapa)}`;
  const urlComoLlegar = coords
    ? `https://www.google.com/maps/dir/?api=1&destination=${coords[1]},${coords[0]}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(consultaMapa)}`;
  const urlGoogleMaps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consultaMapa)}`;

  // Enlaces oficiales al ciclo y al centro. Solo se muestran URLs reales
  // verificadas: nunca se manda a una búsqueda de Google.
  const webCentro = centro.web ?? null;
  const webCiclo = ciclo.webCiclo ?? null;
  const notaActiva = usarNota && comparacion.estado !== "inactivo";
  const esDocumentoOficial = admision.fuente.url !== meta.portalAdmision.url;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" showCloseButton={false} className="gap-0 p-0">
        {/* Cabecera */}
        <SheetHeader className="sheet-header shrink-0 space-y-0 border-b border-border px-5 pt-5 pb-4 text-left sm:px-6 sm:pt-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] leading-snug text-muted-foreground">
                <span className="font-medium text-[var(--ink-soft)]">
                  {GRADO_LABEL[ciclo.grado]}
                </span>
                <span aria-hidden="true">·</span>
                <span className="min-w-0 truncate">{ciclo.familiaProfesional}</span>
                {registro.isSampleData && (
                  <>
                    <span aria-hidden="true">·</span>
                    <SampleBadge />
                  </>
                )}
              </div>
              <SheetTitle className="mt-2 text-[21px] leading-[1.14] font-semibold tracking-[-0.03em] text-foreground sm:text-[24px]">
                {ciclo.nombre}
              </SheetTitle>
              <SheetDescription className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
                {!ciclo.codigoCiclo.startsWith("EDU-") ? `Código ${ciclo.codigoCiclo} · ` : ""}
                {meta.nombre}
              </SheetDescription>
            </div>
            <SheetClose asChild>
              <button
                type="button"
                aria-label="Cerrar detalle del ciclo"
                title="Cerrar"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-black/[0.06] bg-[var(--surface-soft)] text-[var(--ink-soft)] transition-[background-color,color,transform] outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 dark:border-white/[0.06]"
              >
                <X className="size-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </SheetClose>
          </div>
        </SheetHeader>

        {/* Contenido desplazable */}
        <div className="sheet-scroll thin-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {registro.isSampleData && (
            <div className="flex gap-2.5 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--warning)]">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                <strong>Registro de ejemplo.</strong> Sirve para probar la ficha y el comparador;
                no es una nota oficial ni debe usarse para decidir una matrícula.
              </p>
            </div>
          )}

          {/* Resumen de la oferta */}
          <section className="rounded-[16px] border border-border bg-[var(--surface-soft)] p-4 sm:p-5">
            <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start sm:gap-6">
              <div>
                <p className="text-[11.5px] font-medium text-muted-foreground">
                  Último corte publicado
                  {mostrarAdjudicacion ? ` · ${admision.adjudicacion}` : ""}
                </p>
                {esCorte ? (
                  <>
                    <p
                      className={cn(
                        "tnum mt-1 text-[38px] leading-none font-semibold tracking-[-0.04em]",
                        notaActiva ? CLASE_SCORE_TEXTO[comparacion.estado] : "text-foreground",
                      )}
                    >
                      {formatNota(admision.notaCorte)}
                      {mostrarEscala && (
                        <span className="ml-1 text-[14px] font-medium text-muted-foreground">
                          /{admision.escalaMaxima}
                        </span>
                      )}
                    </p>
                    <div
                      className={cn("mt-2.5 h-[2px] w-32 overflow-hidden rounded-full", CLASE_SCORE_BARRA_BASE)}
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
                          width: `${porcentajeNota(admision.notaCorte ?? 0, admision.escalaMaxima)}%`,
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <p className="mt-1 text-[34px] leading-none font-semibold text-muted-foreground/60">
                    —
                  </p>
                )}
                {admision.estado !== "con_corte" && (
                  <div className="mt-2">
                    <EstadoBadge estado={admision.estado} />
                  </div>
                )}
                {esCorte && (
                  <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                    Curso de referencia {admision.curso} · sobre {admision.escalaMaxima}
                  </p>
                )}
              </div>

              <div className="min-w-0 sm:border-l sm:border-border sm:pl-6">
                <p className="text-[13.5px] leading-snug font-medium text-foreground">
                  {centro.nombre}
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  {localidad}
                  {provincia.trim().toLowerCase() !== localidad.trim().toLowerCase()
                    ? `, ${provincia}`
                    : ""}
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed">
                  <TitularidadTexto titularidad={centro.titularidad} />
                  {!centro.codigoCentro.startsWith("EDU-") && (
                    <span className="text-muted-foreground"> · Cód. centro {centro.codigoCentro}</span>
                  )}
                </p>
                {(webCiclo || webCentro) && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-medium">
                    {webCiclo && (
                      <a
                        href={webCiclo}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-8 items-center gap-1.5 text-[var(--accent-strong)] underline-offset-4 hover:underline"
                      >
                        Ciclo en la web del centro
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    )}
                    {webCentro && (
                      <a
                        href={webCentro}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          "inline-flex min-h-8 items-center gap-1.5 underline-offset-4 hover:underline",
                          webCiclo
                            ? "text-muted-foreground hover:text-foreground"
                            : "text-[var(--accent-strong)]",
                        )}
                      >
                        Web del centro
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-4 text-[12px] sm:grid-cols-4">
              <div>
                <dt className="text-[11px] text-muted-foreground">Vía de acceso</dt>
                <dd className="mt-0.5 font-medium text-foreground">{admision.viaAcceso}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Modalidad</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {MODALIDAD_LABEL[ciclo.modalidad]}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Turno</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1 font-medium text-foreground">
                  <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  {TURNO_LABEL[ciclo.turno]}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Curso de referencia</dt>
                <dd className="tnum mt-0.5 inline-flex items-center gap-1 font-medium text-foreground">
                  <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  {admision.curso}
                </dd>
              </div>
            </dl>

            {!esCorte && (
              <p className="mt-4 rounded-xl border border-border bg-[var(--surface-solid)] px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
                <strong className="font-medium text-foreground">
                  {ESTADO_LABEL[admision.estado]}:
                </strong>{" "}
                {ESTADO_DESCRIPCION[admision.estado]}
              </p>
            )}

            {usarNota && comparacion.estado !== "inactivo" && (
              <div
                className={cn(
                  "mt-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[12.5px] leading-relaxed",
                  CLASE_SCORE[comparacion.estado],
                )}
              >
                <span className="mt-1 size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
                <p>
                  <strong className="font-semibold">
                    Con tu nota {formatNota(notaUsuario)} sobre {escalaUsuario}:
                  </strong>{" "}
                  {comparacion.detalle}.
                  <span className="mt-1 block text-[11px] leading-relaxed opacity-85">
                    {AVISO_ORIENTATIVO_CORTO}
                  </span>
                </p>
              </div>
            )}
          </section>

          {/* Desglose por vías de acceso */}
          <section aria-labelledby="detalle-vias">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h3
                  id="detalle-vias"
                  className="text-[15px] font-semibold tracking-[-0.015em] text-foreground"
                >
                  Admisión por vía de acceso
                </h3>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                  Todas las combinaciones publicadas para este centro, ciclo y curso.
                </p>
              </div>
              <span className="tnum shrink-0 text-[11.5px] text-muted-foreground">
                {filasOferta.length} {filasOferta.length === 1 ? "fila" : "filas"}
              </span>
            </div>

            <div className="mt-2.5 overflow-hidden rounded-[14px] border border-border">
              <ul className="divide-y divide-border">
                {filasOferta.map((fila) => {
                  const esActual = fila.id === registro.id;
                  const tieneCorte =
                    fila.admision.estado === "con_corte" && fila.admision.notaCorte !== null;
                  const filaAdjudicacion = esAdjudicacionExcepcion(fila.admision.adjudicacion);
                  const filaEscala = fila.admision.escalaMaxima !== 10;
                  return (
                    <li key={fila.id}>
                      <button
                        type="button"
                        onClick={() => onSelectRegistro(fila)}
                        aria-current={esActual ? "true" : undefined}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50",
                          esActual
                            ? "bg-[color-mix(in_srgb,var(--accent-strong)_6%,transparent)]"
                            : "hover:bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)]",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-foreground">
                            {esActual && (
                              <Check
                                className="size-3.5 shrink-0 text-[var(--accent-strong)]"
                                aria-hidden="true"
                              />
                            )}
                            <span className="truncate">{fila.admision.viaAcceso}</span>
                          </span>
                          <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
                            {MODALIDAD_LABEL[fila.ciclo.modalidad]} · {TURNO_LABEL[fila.ciclo.turno]}
                            {filaAdjudicacion ? ` · ${fila.admision.adjudicacion}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          {tieneCorte ? (
                            <span className="tnum block text-[17px] leading-none font-semibold tracking-[-0.02em] text-foreground">
                              {formatNota(fila.admision.notaCorte)}
                              {filaEscala && (
                                <span className="ml-0.5 text-[10.5px] font-medium text-muted-foreground">
                                  /{fila.admision.escalaMaxima}
                                </span>
                              )}
                            </span>
                          ) : (
                            <EstadoBadge estado={fila.admision.estado} />
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          {/* Evolución histórica */}
          <section aria-labelledby="detalle-evolucion">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h3
                  id="detalle-evolucion"
                  className="text-[15px] font-semibold tracking-[-0.015em] text-foreground"
                >
                  Evolución histórica
                </h3>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                  {subtituloEvolucion}
                </p>
              </div>
              {tendencia && (
                <span
                  className={cn(
                    "tnum inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium",
                    tendencia.delta > 0
                      ? "text-[var(--warning)]"
                      : tendencia.delta < 0
                        ? "text-[var(--success)]"
                        : "text-muted-foreground",
                  )}
                  title={
                    analisisHistorico.tendencia
                      ? `Variación entre los dos últimos cursos consecutivos de la misma escala (${analisisHistorico.tendencia.cursos} cursos publicados)`
                      : "Variación entre los dos últimos cursos consecutivos de la misma escala"
                  }
                >
                  {tendencia.delta > 0 ? (
                    <TrendingUp className="size-3.5" aria-hidden="true" />
                  ) : tendencia.delta < 0 ? (
                    <TrendingDown className="size-3.5" aria-hidden="true" />
                  ) : null}
                  {tendencia.delta === 0
                    ? "Sin cambios"
                    : `${formatDiferencia(tendencia.delta)} pts`}
                </span>
              )}
            </div>

            {historicoResuelto?.isSampleData && (
              <div
                role="note"
                className="mt-2.5 rounded-[14px] border border-[color-mix(in_srgb,var(--warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--warning)_9%,transparent)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-foreground"
              >
                <SampleBadge />
                <span className="mt-1 block text-muted-foreground">
                  Serie de ejemplo para probar la evolución: estos cursos no proceden de una fuente
                  oficial. No los uses para decidir tu admisión.
                </span>
              </div>
            )}

            {historicoResuelto && historicoResuelto.granularidad !== "via" && (
              <p className="mt-2.5 rounded-[14px] border border-border bg-secondary/40 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
                La fuente oficial publica este histórico con menor detalle:{" "}
                {GRANULARIDAD_LABEL[historicoResuelto.granularidad].toLowerCase()}. No es una
                serie de esta vía concreta y puede incluir otras vías o adjudicaciones.
              </p>
            )}

            {analisisHistorico.cambiosEscala.length > 0 && (
              <p className="mt-2.5 rounded-[14px] border border-[color-mix(in_srgb,var(--warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--warning)_7%,transparent)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-foreground">
                <span className="font-medium">La escala cambia entre cursos:</span>{" "}
                {analisisHistorico.cambiosEscala
                  .map(
                    (cambio) =>
                      `${cambio.cursoAnterior} sobre ${cambio.escalaAnterior} → ${cambio.curso} sobre ${cambio.escala}`,
                  )
                  .join("; ")}
                . No se comparan directamente ni se conectan en el gráfico.
              </p>
            )}

            {analisisHistorico.huecos.length > 0 && (
              <p className="mt-2.5 rounded-[14px] border border-border bg-secondary/40 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
                Faltan cursos intermedios entre{" "}
                {analisisHistorico.huecos
                  .map((hueco) => `${hueco.cursoAnterior} y ${hueco.curso}`)
                  .join("; ")}
                . No se interpolan ni se conectan los tramos.
              </p>
            )}

            {cargandoHistorico && !historicoResuelto ? (
              <div className="mt-2.5 rounded-[20px] border border-dashed border-border bg-secondary/25 px-5 py-8 text-center text-[12px] text-muted-foreground">
                Cargando histórico oficial…
              </div>
            ) : (
              <TrendChart
                className="mt-2.5"
                historico={historicoResuelto?.puntos ?? admision.historico}
                escalaMaxima={admision.escalaMaxima}
              />
            )}

            {historicoResuelto && historicoResuelto.puntos.length > 0 && (
              <div className="mt-3 overflow-hidden rounded-[14px] border border-border">
                <table className="w-full border-collapse text-left">
                  <caption className="sr-only">
                    Cursos publicados con su nota, escala, estado y fuente
                  </caption>
                  <thead className="bg-[var(--surface-soft)] text-[10.5px] font-medium text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Curso</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Corte</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Escala</th>
                      <th scope="col" className="px-3 py-2 font-medium">Estado</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Fuente</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-[11.5px]">
                    {analisisHistorico.puntos.map((punto) => {
                      const fuentePunto =
                        punto.fuente ??
                        (historicoResuelto.isSampleData
                          ? undefined
                          : historicoResuelto.fuenteGeneral);
                      return (
                        <tr key={punto.curso}>
                          <th scope="row" className="px-3 py-2 font-medium text-foreground">
                            <span className="tnum" title={punto.curso}>
                              {formatCursoCorto(punto.curso)}
                            </span>
                          </th>
                          <td className="tnum px-3 py-2 text-right font-semibold text-foreground">
                            {punto.notaCorte === null ? "—" : formatNota(punto.notaCorte)}
                          </td>
                          <td className="tnum px-3 py-2 text-right text-muted-foreground">
                            /{punto.escalaMaxima}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {punto.esNumerico
                              ? "Con nota"
                              : ESTADO_PUNTO_LABEL[punto.estado]}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {historicoResuelto.isSampleData ? (
                              <span className="text-[var(--warning)]">Ejemplo</span>
                            ) : fuentePunto ? (
                              <a
                                href={fuentePunto.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[var(--accent-strong)] underline-offset-4 hover:underline"
                                title={fuentePunto.nombre}
                              >
                                Ver
                                <ExternalLink className="size-3" aria-hidden="true" />
                              </a>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Ubicación del centro */}
          <section aria-labelledby="detalle-ubicacion">
            <h3
              id="detalle-ubicacion"
              className="text-[15px] font-semibold tracking-[-0.015em] text-foreground"
            >
              Ubicación del centro
            </h3>
            <div className="mt-2.5 overflow-hidden rounded-[14px] border border-border">
              <a
                href={urlMapa}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir la ubicación de ${centro.nombre} en OpenStreetMap`}
                className="group flex items-center justify-between gap-3 px-3.5 py-3 transition-colors outline-none hover:bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border text-[var(--accent-strong)]">
                    <MapPin className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-medium text-foreground">
                      Abrir ubicación en OpenStreetMap
                    </span>
                    <span className="tnum mt-0.5 block truncate text-[11px] text-muted-foreground">
                      {coords
                        ? `${coords[1].toFixed(4)}, ${coords[0].toFixed(4)}`
                        : "Buscar el centro en el mapa"}
                    </span>
                  </span>
                </span>
                <ArrowUpRight
                  className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-[var(--accent-strong)]"
                  aria-hidden="true"
                />
              </a>
              <div className="border-t border-border px-3.5 py-3">
                <p className="text-[12.5px] leading-snug font-medium text-foreground">
                  {centro.nombre}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                  {localidad}
                  {provincia.trim().toLowerCase() !== localidad.trim().toLowerCase()
                    ? `, ${provincia}`
                    : ""}
                  {meta.nombre.trim().toLowerCase() !== localidad.trim().toLowerCase() &&
                  meta.nombre.trim().toLowerCase() !== provincia.trim().toLowerCase()
                    ? ` · ${meta.nombre}`
                    : ""}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-medium">
                  <a
                    href={urlComoLlegar}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-8 items-center gap-1.5 text-[var(--accent-strong)] underline-offset-4 hover:underline"
                  >
                    <Navigation className="size-3.5" aria-hidden="true" />
                    Cómo llegar
                  </a>
                  <a
                    href={urlGoogleMaps}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-8 items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    Ver en Google Maps
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Fuente y trazabilidad */}
          <section aria-labelledby="detalle-fuente">
            <h3
              id="detalle-fuente"
              className="text-[15px] font-semibold tracking-[-0.015em] text-foreground"
            >
              Fuente y trazabilidad
            </h3>
            <div className="mt-2.5 rounded-[14px] border border-border p-4">
              <dl className="grid gap-3 text-[12px] sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] text-muted-foreground">
                    {esDocumentoOficial ? "Documento oficial de origen" : "Referencia oficial"}
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">{admision.fuente.nombre}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">
                    Fecha de la referencia
                  </dt>
                  <dd className="tnum mt-0.5 font-medium text-foreground">
                    {formatFecha(admision.fuente.fechaActualizacion)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">
                    {mostrarAdjudicacion
                      ? "Curso de referencia y adjudicación"
                      : "Curso de referencia"}
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {admision.curso}
                    {mostrarAdjudicacion ? ` · ${admision.adjudicacion}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Escala del corte</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    Sobre {admision.escalaMaxima}
                    {admision.escalaMaxima !== 10 ? (
                      <span className="mt-0.5 block text-[11px] leading-relaxed font-normal text-muted-foreground">
                        Baremo de la convocatoria: suma nota media y méritos, no es una nota
                        sobre 100.{" "}
                        <Link
                          href={`/comunidades/${meta.id}#como-funciona-la-escala`}
                          prefetch={false}
                          onClick={() => onOpenChange(false)}
                          className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-[var(--accent-strong)] hover:decoration-current"
                        >
                          Cómo se calcula
                        </Link>
                      </span>
                    ) : null}
                  </dd>
                </div>
              </dl>
              <div className="mt-3.5 flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-3 text-[12px] font-medium">
                <a
                  href={admision.fuente.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--accent-strong)] underline-offset-4 hover:underline"
                >
                  Ver en la web oficial
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
                <a
                  href={meta.portalOficial.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Portal oficial de FP
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </a>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                {esDocumentoOficial
                  ? "Dato tomado del documento oficial enlazado y normalizado por CorteFP."
                  : "Dato recopilado y normalizado por CorteFP a partir de fuentes públicas; la referencia enlaza a la página oficial de admisión de la comunidad."}{" "}
                Reproduce el último corte publicado para un curso, vía y adjudicación concretos;
                es orientativo, puede cambiar cada curso y no garantiza plaza ni sustituye a las
                bases oficiales. La fecha indicada corresponde al documento o a la recopilación en
                CorteFP.{" "}
                <Link
                  href="/fuentes"
                  prefetch={false}
                  className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-[var(--accent-strong)] hover:decoration-current"
                >
                  Metodología y fuentes
                </Link>
                . {AVISO_ORIENTATIVO}
              </p>
            </div>
          </section>
        </div>

        {/* Pie fijo con acciones */}
        <div className="sheet-footer flex shrink-0 flex-col gap-2 border-t border-border bg-card px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-1 sm:flex-row sm:items-center">
            <GlassButton
              variant={seleccionadoComparador ? "glass" : "filled"}
              icon={seleccionadoComparador ? <Check /> : <Plus />}
              size="lg"
              disabled={compareFull && !seleccionadoComparador}
              onClick={() => onToggleCompare(registro)}
              className="w-full justify-center sm:flex-1"
            >
              {seleccionadoComparador
                ? "En el comparador · quitar"
                : compareFull
                  ? "Comparador lleno (4/4)"
                  : "Añadir al comparador"}
            </GlassButton>
            <button
              type="button"
              disabled={listaFull && !enLista}
              aria-pressed={enLista}
              aria-label={
                enLista
                  ? "Quitar de mi lista de preferencias"
                  : listaFull
                    ? "Tu lista está llena (máximo 20). Quita uno en Mi lista para añadir este elemento"
                    : "Añadir a mi lista de preferencias"
              }
              title={
                enLista
                  ? "Quitar de mi lista"
                  : listaFull
                    ? "Tu lista está llena (máximo 20)"
                    : "Añadir a mi lista"
              }
              onClick={() => onToggleList(registro)}
              className="cta-button cta-ghost h-11 w-full justify-center px-4 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
            >
              {enLista ? (
                <ListChecks className="size-4" aria-hidden="true" />
              ) : (
                <ListPlus className="size-4" aria-hidden="true" />
              )}
              {enLista
                ? "En tu lista · quitar"
                : listaFull
                  ? "Lista llena (20/20)"
                  : "Añadir a mi lista"}
            </button>
          </div>
          <Link
            href={`/comparar`}
            prefetch={false}
            className="cta-button cta-ghost hidden h-11 sm:inline-flex"
          >
            Ver comparador
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
