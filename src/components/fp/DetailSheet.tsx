"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  Plus,
  School,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { Button as GlassButton } from "glisse";

import {
  EscalaBadge,
  EstadoBadge,
  GradoBadge,
  SampleBadge,
  TitularidadBadge,
} from "@/components/fp/Badges";
import { TrendChart } from "@/components/fp/TrendChart";
import { Badge } from "@/components/ui/badge";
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
  ESTADO_DESCRIPCION,
  ESTADO_LABEL,
  GRADO_LABEL,
  MODALIDAD_LABEL,
  TURNO_LABEL,
} from "@/lib/constants";
import { formatDiferencia, formatFecha, formatNota } from "@/lib/format";
import {
  compararNotaConUsuario,
  getFilasMismaOferta,
  getTendencia,
} from "@/lib/fp-utils";
import { cn } from "@/lib/utils";
import type { RegistroFP } from "@/types/fp";

const CLASE_SCORE = {
  verde: "score-verde",
  ambar: "score-ambar",
  rojo: "score-rojo",
  sin_corte: "score-neutro",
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
  usarNota: boolean;
  notaUsuario: number;
  escalaUsuario: number;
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
  usarNota,
  notaUsuario,
  escalaUsuario,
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
  const filasOferta = getFilasMismaOferta(registrosComunidad, registro);
  const comparacion = compararNotaConUsuario(registro, notaUsuario, escalaUsuario, usarNota);
  const tendencia = getTendencia(admision.historico);
  const coords = centro.coordenadas;
  const urlMapa = coords
    ? `https://www.openstreetmap.org/?mlat=${coords[1]}&mlon=${coords[0]}#map=16/${coords[1]}/${coords[0]}`
    : `https://www.openstreetmap.org/search?query=${encodeURIComponent(
        `${centro.nombre}, ${localidad}, ${provincia}`,
      )}`;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" showCloseButton={false} className="gap-0 p-0">
        {/* Cabecera */}
        <SheetHeader className="shrink-0 space-y-0 border-b border-border px-5 pt-5 pb-4 text-left sm:px-6 sm:pt-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <GradoBadge grado={ciclo.grado} />
                <Badge variant="soft">{ciclo.familiaProfesional}</Badge>
                {registro.isSampleData && <SampleBadge />}
              </div>
              <SheetTitle className="mt-3 text-[22px] leading-[1.12] font-bold tracking-[-0.032em] text-foreground sm:text-[25px]">
                {ciclo.nombre}
              </SheetTitle>
              <SheetDescription className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                {GRADO_LABEL[ciclo.grado]}
                {!ciclo.codigoCiclo.startsWith("EDU-") ? ` · Código ${ciclo.codigoCiclo}` : ""} ·{" "}
                {meta.nombre}
              </SheetDescription>
            </div>
            <SheetClose asChild>
              <button
                type="button"
                aria-label="Cerrar detalle del ciclo"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <X className="size-4" />
              </button>
            </SheetClose>
          </div>
        </SheetHeader>

        {/* Contenido desplazable */}
        <div className="thin-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {registro.isSampleData && (
            <div className="flex gap-2.5 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--warning)]">
              <Info className="mt-0.5 size-4 shrink-0" />
              <p>
                <strong>Registro de ejemplo.</strong> Sirve para probar la ficha y el comparador;
                no es una nota oficial ni debe usarse para decidir una matrícula.
              </p>
            </div>
          )}

          {/* Resumen de la oferta */}
          <section className="rounded-[22px] border border-border bg-secondary/35 p-4 sm:p-5">
            <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start sm:gap-6">
              <div>
                <p className="text-[11.5px] font-medium text-muted-foreground">
                  Nota de corte · {admision.adjudicacion}
                </p>
                {esCorte ? (
                  <p className="tnum mt-1 text-[40px] leading-none font-bold tracking-[-0.045em] text-foreground">
                    {formatNota(admision.notaCorte)}
                    <span className="ml-1 text-[15px] font-semibold text-muted-foreground">
                      /{admision.escalaMaxima}
                    </span>
                  </p>
                ) : (
                  <p className="mt-1 text-[36px] leading-none font-bold text-muted-foreground/70">
                    —
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <EscalaBadge escalaMaxima={admision.escalaMaxima} />
                  {admision.estado !== "con_corte" && (
                    <Badge variant="soft">{ESTADO_LABEL[admision.estado]}</Badge>
                  )}
                </div>
              </div>

              <div className="min-w-0 sm:border-l sm:border-border sm:pl-6">
                <p className="text-[13.5px] leading-snug font-semibold text-foreground">
                  {centro.nombre}
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" />
                  {localidad}, {provincia}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <TitularidadBadge titularidad={centro.titularidad} />
                  {!centro.codigoCentro.startsWith("EDU-") && (
                    <Badge variant="soft">Cód. centro {centro.codigoCentro}</Badge>
                  )}
                </div>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-4 text-[12px] sm:grid-cols-4">
              <div>
                <dt className="text-[11px] text-muted-foreground">Vía de acceso</dt>
                <dd className="mt-0.5 font-semibold text-foreground">{admision.viaAcceso}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Modalidad</dt>
                <dd className="mt-0.5 font-semibold text-foreground">
                  {MODALIDAD_LABEL[ciclo.modalidad]}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Turno</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-foreground">
                  <Clock className="size-3.5 text-muted-foreground" />
                  {TURNO_LABEL[ciclo.turno]}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Curso</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-foreground">
                  <CalendarDays className="size-3.5 text-muted-foreground" />
                  {admision.curso}
                </dd>
              </div>
            </dl>

            {!esCorte && (
              <p className="mt-4 rounded-xl border border-border bg-[var(--surface-solid)] px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
                <strong className="font-semibold text-foreground">
                  {ESTADO_LABEL[admision.estado]}:
                </strong>{" "}
                {ESTADO_DESCRIPCION[admision.estado]}
              </p>
            )}

            {usarNota && comparacion.estado !== "inactivo" && (
              <div
                className={cn(
                  "mt-4 flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-[12.5px] leading-relaxed",
                  CLASE_SCORE[comparacion.estado],
                )}
              >
                <span className="mt-0.5 size-2 shrink-0 rounded-full bg-current" />
                <p>
                  <strong className="font-bold">Con tu nota {formatNota(notaUsuario)}:</strong>{" "}
                  {comparacion.detalle}
                  {comparacion.diferencia !== null && (
                    <span className="tnum ml-1 font-semibold">
                      ({formatDiferencia(comparacion.diferencia)} en la escala del registro)
                    </span>
                  )}
                  .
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
                  className="text-[16px] font-bold tracking-[-0.02em] text-foreground"
                >
                  Admisión por vía de acceso
                </h3>
                <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                  Todas las combinaciones publicadas para este centro, ciclo y curso.
                </p>
              </div>
              <span className="tnum shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-soft)]">
                {filasOferta.length} {filasOferta.length === 1 ? "fila" : "filas"}
              </span>
            </div>

            <ul className="mt-3 space-y-1.5">
              {filasOferta.map((fila) => {
                const esActual = fila.id === registro.id;
                const tieneCorte =
                  fila.admision.estado === "con_corte" && fila.admision.notaCorte !== null;
                return (
                  <li key={fila.id}>
                    <button
                      type="button"
                      onClick={() => onSelectRegistro(fila)}
                      aria-current={esActual ? "true" : undefined}
                      className={cn(
                        "flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                        esActual
                          ? "border-[color-mix(in_srgb,var(--accent-strong)_45%,transparent)] bg-[color-mix(in_srgb,var(--accent-strong)_7%,transparent)]"
                          : "border-border bg-[var(--surface-soft)] hover:border-[color-mix(in_srgb,var(--accent-strong)_28%,var(--border))] hover:bg-secondary/50",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-[13px] font-semibold text-foreground">
                            {fila.admision.viaAcceso}
                          </span>
                          {esActual && (
                            <span className="rounded-full bg-[var(--accent-strong)] px-2 py-0.5 text-[9.5px] font-bold text-white dark:text-slate-950">
                              Seleccionada
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block text-[11.5px] text-muted-foreground">
                          {fila.admision.adjudicacion} · {MODALIDAD_LABEL[fila.ciclo.modalidad]} ·{" "}
                          {TURNO_LABEL[fila.ciclo.turno]}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        {tieneCorte ? (
                          <span className="tnum block text-[18px] leading-none font-bold tracking-[-0.02em] text-foreground">
                            {formatNota(fila.admision.notaCorte)}
                            <span className="ml-0.5 text-[11px] font-semibold text-muted-foreground">
                              /{fila.admision.escalaMaxima}
                            </span>
                          </span>
                        ) : (
                          <EstadoBadge estado={fila.admision.estado} />
                        )}
                        {fila.admision.escalaMaxima !== 10 && tieneCorte && (
                          <span className="mt-1 block text-[10px] font-semibold text-[var(--warning)]">
                            Escala {fila.admision.escalaMaxima}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Evolución histórica */}
          <section aria-labelledby="detalle-evolucion">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h3
                  id="detalle-evolucion"
                  className="text-[16px] font-bold tracking-[-0.02em] text-foreground"
                >
                  Evolución histórica
                </h3>
                <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                  Nota de corte de esta vía en cursos anteriores.
                </p>
              </div>
              {tendencia && (
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold",
                    tendencia.delta > 0
                      ? "score-ambar"
                      : tendencia.delta < 0
                        ? "score-verde"
                        : "score-neutro",
                  )}
                  title="Variación entre los dos últimos cursos publicados"
                >
                  {tendencia.delta > 0 ? (
                    <TrendingUp className="size-3.5" />
                  ) : tendencia.delta < 0 ? (
                    <TrendingDown className="size-3.5" />
                  ) : null}
                  {tendencia.delta === 0
                    ? "Sin cambios"
                    : `${formatDiferencia(tendencia.delta)} pts`}
                </span>
              )}
            </div>
            <TrendChart
              className="mt-3"
              historico={admision.historico}
              escalaMaxima={admision.escalaMaxima}
            />
          </section>

          {/* Ubicación del centro */}
          <section aria-labelledby="detalle-ubicacion">
            <h3
              id="detalle-ubicacion"
              className="text-[16px] font-bold tracking-[-0.02em] text-foreground"
            >
              Ubicación del centro
            </h3>
            <div className="mt-3 overflow-hidden rounded-[22px] border border-border bg-[var(--surface-soft)]">
              <div
                className="relative flex h-[112px] items-center justify-center overflow-hidden border-b border-border"
                style={{
                  backgroundImage:
                    "radial-gradient(color-mix(in srgb, var(--foreground) 12%, transparent) 1px, transparent 1px), linear-gradient(135deg, color-mix(in srgb, var(--accent-strong) 10%, transparent), transparent 60%)",
                  backgroundSize: "18px 18px, 100% 100%",
                }}
                aria-hidden="true"
              >
                <span className="absolute size-24 rounded-full border border-[color-mix(in_srgb,var(--accent-strong)_22%,transparent)]" />
                <span className="absolute size-40 rounded-full border border-[color-mix(in_srgb,var(--accent-strong)_12%,transparent)]" />
                <span className="relative flex size-11 items-center justify-center rounded-full bg-[var(--accent-strong)] text-white shadow-[0_12px_24px_-10px_color-mix(in_srgb,var(--accent-strong)_85%,transparent)] dark:text-slate-950">
                  <MapPin className="size-5" />
                </span>
              </div>
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
                    <School className="size-4 shrink-0 text-muted-foreground" />
                    {centro.nombre}
                  </p>
                  <p className="mt-1 text-[12px] text-muted-foreground">
                    {localidad}, {provincia} · {meta.nombre}
                    {coords ? ` · ${coords[1].toFixed(4)}, ${coords[0].toFixed(4)}` : ""}
                  </p>
                </div>
                <a
                  href={urlMapa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cta-button cta-ghost min-h-10 shrink-0 self-start px-4 text-[12.5px] sm:self-auto"
                >
                  Abrir en OpenStreetMap
                  <ArrowUpRight className="size-3.5" />
                </a>
              </div>
            </div>
          </section>

          {/* Fuente y trazabilidad */}
          <section aria-labelledby="detalle-fuente">
            <h3
              id="detalle-fuente"
              className="text-[16px] font-bold tracking-[-0.02em] text-foreground"
            >
              Fuente y trazabilidad
            </h3>
            <div className="mt-3 rounded-[22px] border border-border bg-[var(--surface-soft)] p-4">
              <dl className="grid gap-3 text-[12.5px] sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] text-muted-foreground">Fuente oficial</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">{admision.fuente.nombre}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Última actualización</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {formatFecha(admision.fuente.fechaActualizacion)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Curso y adjudicación</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {admision.curso} · {admision.adjudicacion}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Escala de la nota</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    Sobre {admision.escalaMaxima}
                    {admision.escalaMaxima !== 10 ? " (baremo autonómico)" : ""}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-3.5 text-[12.5px] font-semibold">
                <a
                  href={admision.fuente.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--accent-strong)] underline-offset-4 hover:underline"
                >
                  Ver en la web oficial
                  <ExternalLink className="size-3.5" />
                </a>
                <a
                  href={meta.portalOficial.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Portal oficial de FP
                  <ArrowUpRight className="size-3.5" />
                </a>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                Dato de la convocatoria oficial de tu comunidad, recopilado y normalizado por
                CorteFP. Esta ficha reproduce la nota publicada para una vía y adjudicación
                concretas; es orientativa y no sustituye a las bases oficiales.
              </p>
            </div>
          </section>
        </div>

        {/* Pie fijo con acciones */}
        <div className="flex shrink-0 flex-col gap-2 border-t border-border bg-card px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:px-6">
          <GlassButton
            variant={seleccionadoComparador ? "glass" : "filled"}
            icon={seleccionadoComparador ? <Check /> : <Plus />}
            size="lg"
            disabled={compareFull && !seleccionadoComparador}
            onClick={() => onToggleCompare(registro)}
            className="w-full justify-center sm:flex-1"
            aria-label={
              seleccionadoComparador
                ? "Quitar este registro del comparador"
                : "Añadir este registro al comparador"
            }
          >
            {seleccionadoComparador
              ? "En el comparador · quitar"
              : compareFull
                ? "Comparador lleno (4/4)"
                : "Añadir al comparador"}
          </GlassButton>
          <Link
            href={`/comparar`}
            className="cta-button cta-ghost hidden sm:inline-flex"
            aria-label="Ir al comparador"
          >
            Ver comparador
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
