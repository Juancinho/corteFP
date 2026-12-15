"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowUpRight, ChevronRight, List as ListIcon, Map as MapIcon } from "lucide-react";
import { SegmentedControl } from "glisse";

import { getCcaaMeta } from "@/data/ccaa-metadata";
import {
  getLeyendaNiveles,
  getMapaEspana,
  getNivelMapa,
  type FormaMapa,
  type MapaEspana,
} from "@/lib/geo";
import { etiquetaEscalaRango, formatEntero, formatNota } from "@/lib/format";
import { getMetricaResumen } from "@/lib/fp-utils";
import { cn } from "@/lib/utils";
import type {
  ComunidadId,
  MetricaMapa,
  ResumenComunidad,
  ResumenMetrica,
} from "@/types/fp";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 30 };

const ETIQUETA_METRICA: Record<MetricaMapa, string> = {
  todos: "Todos los niveles",
  superior: "Grado Superior",
  medio: "Grado Medio",
};

const OPCIONES_METRICA: { value: MetricaMapa; label: string }[] = [
  { value: "superior", label: "Superior" },
  { value: "medio", label: "Medio" },
  { value: "todos", label: "Todos" },
];

/** Etiquetas del mapa: posición proyectada en el viewBox 1000×760. */
const ETIQUETAS: {
  id: ComunidadId;
  x: number;
  y: number;
  texto: string;
  prioridad: "alta" | "media" | "baja";
  suave?: boolean;
}[] = [
  { id: "galicia", x: 196, y: 88, texto: "Galicia", prioridad: "alta" },
  { id: "asturias", x: 310, y: 66, texto: "Asturias", prioridad: "media" },
  { id: "pais-vasco", x: 497, y: 100, texto: "País Vasco", prioridad: "media" },
  { id: "navarra", x: 548, y: 142, texto: "Navarra", prioridad: "media" },
  { id: "castilla-y-leon", x: 358, y: 184, texto: "Castilla y León", prioridad: "alta" },
  { id: "aragon", x: 594, y: 234, texto: "Aragón", prioridad: "alta" },
  { id: "cataluna", x: 722, y: 205, texto: "Cataluña", prioridad: "alta" },
  { id: "madrid", x: 414, y: 287, texto: "Madrid", prioridad: "media" },
  { id: "extremadura", x: 266, y: 374, texto: "Extremadura", prioridad: "media" },
  {
    id: "castilla-la-mancha",
    x: 450,
    y: 366,
    texto: "Castilla-La Mancha",
    prioridad: "alta",
  },
  {
    id: "comunidad-valenciana",
    x: 597,
    y: 394,
    texto: "C. Valenciana",
    prioridad: "media",
  },
  { id: "baleares", x: 792, y: 466, texto: "Illes Balears", prioridad: "media", suave: true },
  { id: "murcia", x: 532, y: 494, texto: "Murcia", prioridad: "media" },
  { id: "andalucia", x: 342, y: 516, texto: "Andalucía", prioridad: "alta" },
];

function tamanoFuente(prioridad: "alta" | "media" | "baja"): number {
  if (prioridad === "alta") return 15.5;
  if (prioridad === "media") return 13;
  return 11.5;
}

function useDatosMetrica(resumenes: ResumenComunidad[], metrica: MetricaMapa) {
  return React.useMemo(() => {
    const mapa = new Map<ComunidadId, ResumenMetrica>();
    for (const r of resumenes) mapa.set(r.id, getMetricaResumen(r, metrica));
    return mapa;
  }, [resumenes, metrica]);
}

function ariaDeComunidad(nombre: string, metrica: ResumenMetrica, tieneDatos: boolean): string {
  if (!tieneDatos) {
    return `${nombre}: sin datos publicados cargados. Pulsa para abrir su ficha y ver el portal oficial.`;
  }
  const rango = metrica.rango
    ? `últimos cortes publicados entre ${formatNota(metrica.rango.min)} y ${formatNota(metrica.rango.max)}, ${etiquetaEscalaRango(metrica.rango)}`
    : "sin cortes numéricos publicados";
  return `${nombre}: ${metrica.ciclos} ciclos, ${metrica.registros} registros, ${rango}. Pulsa para abrir todos sus ciclos.`;
}

/* ───────────────────────── Tooltip flotante ───────────────────────── */

function TooltipComunidad({
  resumen,
  metrica,
  etiquetaMetrica,
  posicion,
  onMouseEnter,
  onMouseLeave,
}: {
  resumen: ResumenComunidad;
  metrica: ResumenMetrica;
  etiquetaMetrica: string;
  posicion: { left: number; top: number };
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const meta = getCcaaMeta(resumen.id);
  return (
    <motion.div
      className="map-tooltip"
      role="tooltip"
      style={{ left: posicion.left, top: posicion.top, pointerEvents: "auto" }}
      initial={{ opacity: 0, y: 8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 5, scale: 0.97 }}
      transition={SPRING}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="rounded-[14px] border border-border bg-[var(--surface-solid)] p-3.5 shadow-[0_14px_34px_-20px_rgba(0,0,0,0.28)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ background: meta?.color ?? "var(--accent-strong)" }}
            />
            <p className="truncate text-[15px] font-semibold tracking-[-0.02em] text-foreground">
              {resumen.nombre}
            </p>
          </div>
          {resumen.tieneDatos ? (
            resumen.isSampleData ? (
              <span className="shrink-0 rounded-md border border-[var(--warning-border)] bg-[var(--warning-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warning)]">
                Ejemplo
              </span>
            ) : null
          ) : (
            <span className="shrink-0 rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
              Sin datos publicados
            </span>
          )}
        </div>

        <p className="mt-1 text-[11.5px] text-muted-foreground">
          {resumen.tieneDatos
            ? etiquetaMetrica
            : "Sin datos públicos cargados"}
        </p>

        {resumen.tieneDatos ? (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3">
              <div>
                <dt className="text-[11px] text-muted-foreground">Ciclos</dt>
                <dd className="tnum mt-0.5 text-[20px] leading-none font-semibold tracking-[-0.02em] text-foreground">
                  {formatEntero(metrica.ciclos)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">Registros</dt>
                <dd className="tnum mt-0.5 text-[20px] leading-none font-semibold tracking-[-0.02em] text-foreground">
                  {formatEntero(metrica.registros)}
                </dd>
              </div>
            </dl>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3 text-[12px]">
              <span className="text-muted-foreground">Rango de cortes publicados</span>
              <span className="tnum font-semibold text-foreground">
                {metrica.rango
                  ? `${formatNota(metrica.rango.min)} – ${formatNota(metrica.rango.max)} · ${etiquetaEscalaRango(metrica.rango)}`
                  : "Sin cortes numéricos publicados"}
              </span>
            </div>
            <Link
              href={`/comunidades/${resumen.id}`}
              className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline"
            >
              Ver ficha completa
              <ArrowUpRight className="size-3.5" />
            </Link>
          </>
        ) : (
          <>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
              Todavía no hay datos públicos de cortes cargados de esta comunidad. La ficha te lleva
              a su portal oficial de FP.
            </p>
            <Link
              href={`/comunidades/${resumen.id}`}
              className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline"
            >
              Ver ficha y portal oficial
              <ArrowUpRight className="size-3.5" />
            </Link>
          </>
        )}
      </div>
    </motion.div>
  );
}

/* ───────────────────────── Vista mapa ───────────────────────── */

const RegionPath = React.memo(function RegionPath({
  forma,
  resumen,
  metrica,
  nivel,
  activo,
  etiquetaMetrica,
  onSelect,
  onHover,
  onMove,
  onLeave,
  onBlur,
}: {
  forma: FormaMapa;
  resumen: ResumenComunidad;
  metrica: ResumenMetrica;
  nivel: 0 | 1 | 2 | 3 | 4;
  activo: boolean;
  etiquetaMetrica: string;
  onSelect: (id: ComunidadId) => void;
  onHover: (id: ComunidadId, clientX: number, clientY: number) => void;
  onMove: (clientX: number, clientY: number) => void;
  onLeave: () => void;
  onBlur: () => void;
}) {
  return (
    <path
      d={forma.d}
      className="map-region"
      data-level={nivel}
      data-active={activo ? "true" : undefined}
      role="button"
      tabIndex={0}
      aria-label={ariaDeComunidad(resumen.nombre, metrica, resumen.tieneDatos)}
      aria-pressed={activo}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(forma.id);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(forma.id);
        }
      }}
      onMouseEnter={(event) => onHover(forma.id, event.clientX, event.clientY)}
      onMouseMove={(event) => onMove(event.clientX, event.clientY)}
      onMouseLeave={onLeave}
      onFocus={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        onHover(forma.id, rect.left + rect.width / 2, rect.top + rect.height / 2);
      }}
      onBlur={onBlur}
    >
      <title>{`${resumen.nombre} · ${etiquetaMetrica}`}</title>
    </path>
  );
});

const EtiquetasMapa = React.memo(function EtiquetasMapa() {
  return (
    <g aria-hidden="true">
      {ETIQUETAS.map((etiqueta) => (
        <text
          key={etiqueta.id}
          x={etiqueta.x}
          y={etiqueta.y}
          textAnchor="middle"
          className={cn(
            "map-label",
            etiqueta.suave && "map-label--soft",
            etiqueta.prioridad === "baja" && "map-label--minor",
          )}
          style={{ fontSize: tamanoFuente(etiqueta.prioridad) }}
        >
          {etiqueta.texto}
        </text>
      ))}
    </g>
  );
});

/* ───────────────────────── Vista lista ───────────────────────── */

function VistaLista({
  resumenes,
  datos,
  metrica,
  selectedId,
  onSelect,
}: {
  resumenes: ResumenComunidad[];
  datos: Map<ComunidadId, ResumenMetrica>;
  metrica: MetricaMapa;
  selectedId: ComunidadId | null;
  onSelect: (id: ComunidadId) => void;
}) {
  const ordenados = React.useMemo(() => {
    return [...resumenes].sort((a, b) => {
      if (a.tieneDatos !== b.tieneDatos) return a.tieneDatos ? -1 : 1;
      const da = datos.get(a.id);
      const db = datos.get(b.id);
      return (db?.ciclos ?? 0) - (da?.ciclos ?? 0) || a.nombre.localeCompare(b.nombre, "es");
    });
  }, [resumenes, datos]);

  return (
    <div className="data-sheet">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
        <p className="text-[13px] font-medium text-foreground">
          {resumenes.filter((r) => r.tieneDatos).length} de {resumenes.length} comunidades con datos
          publicados
        </p>
        <p className="text-[12px] text-muted-foreground">
          Por ciclos en {ETIQUETA_METRICA[metrica].toLowerCase()}
        </p>
      </div>
      <ul className="grid sm:grid-cols-2 sm:gap-x-6">
        {ordenados.map((resumen, index) => {
          const dato = datos.get(resumen.id) ?? {
            ciclos: 0,
            registros: 0,
            centros: 0,
            rango: null,
          };
          const meta = getCcaaMeta(resumen.id);
          const activo = selectedId === resumen.id;
          return (
            <motion.li
              key={resumen.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING, delay: Math.min(index * 0.012, 0.16) }}
              className="border-b border-border/70 last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0"
            >
              <div
                className={cn(
                  "flex items-center gap-1 rounded-lg px-2 transition-colors sm:px-3",
                  activo && "bg-[color-mix(in_srgb,var(--accent-strong)_8%,transparent)]",
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(resumen.id)}
                  aria-pressed={activo}
                  className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-2.5 text-left outline-none focus-visible:text-[var(--accent-strong)]"
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: meta?.color ?? "var(--accent-strong)" }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-foreground">
                      {resumen.nombre}
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
                      {resumen.tieneDatos
                        ? `${dato.ciclos} ${dato.ciclos === 1 ? "ciclo" : "ciclos"} · ${dato.registros} ${dato.registros === 1 ? "registro" : "registros"}`
                        : "Sin datos publicados"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="tnum block text-[13px] font-semibold text-foreground">
                      {dato.rango
                        ? `${formatNota(dato.rango.min)}–${formatNota(dato.rango.max)}`
                        : "—"}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {dato.rango ? etiquetaEscalaRango(dato.rango) : "sin corte numérico"}
                    </span>
                  </span>
                </button>
                <Link
                  href={`/comunidades/${resumen.id}`}
                  prefetch={false}
                  aria-label={`Abrir la ficha de ${resumen.nombre}`}
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <ChevronRight className="size-4" />
                </Link>
              </div>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────────────────────── Componente principal ───────────────────────── */

export interface SpainMapProps {
  resumenes: ResumenComunidad[];
  selectedId: ComunidadId | null;
  onSelect: (id: ComunidadId | null) => void;
  className?: string;
}

export function SpainMap({ resumenes, selectedId, onSelect, className }: SpainMapProps) {
  const mapa = React.useMemo<MapaEspana>(() => getMapaEspana(), []);
  const [metrica, setMetrica] = React.useState<MetricaMapa>("todos");
  const [vista, setVista] = React.useState<"mapa" | "lista">("mapa");
  const [hoverId, setHoverId] = React.useState<ComunidadId | null>(null);
  const [pos, setPos] = React.useState({ left: 16, top: 16 });

  const containerRef = React.useRef<HTMLDivElement>(null);
  const ocultarTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  // En pantallas táctiles no calculamos tooltip ni posición en cada toque:
  // el resumen se abre directamente en la hoja inferior.
  const puedeHoverRef = React.useRef(true);

  React.useEffect(() => {
    puedeHoverRef.current = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  }, []);

  const datos = useDatosMetrica(resumenes, metrica);
  const resumenPorId = React.useMemo(
    () => new Map(resumenes.map((r) => [r.id, r])),
    [resumenes],
  );

  const maxCiclos = React.useMemo(() => {
    let max = 0;
    for (const valor of datos.values()) max = Math.max(max, valor.ciclos);
    return max;
  }, [datos]);

  const umbrales = React.useMemo(() => mapa.umbrales(maxCiclos), [mapa, maxCiclos]);
  const leyenda = React.useMemo(() => getLeyendaNiveles(maxCiclos), [maxCiclos]);

  React.useEffect(
    () => () => {
      if (ocultarTimer.current) clearTimeout(ocultarTimer.current);
    },
    [],
  );

  const cancelarOcultar = React.useCallback(() => {
    if (ocultarTimer.current) {
      clearTimeout(ocultarTimer.current);
      ocultarTimer.current = null;
    }
  }, []);

  const programarOcultar = React.useCallback(() => {
    cancelarOcultar();
    ocultarTimer.current = setTimeout(() => setHoverId(null), 160);
  }, [cancelarOcultar]);

  const colocarTooltip = React.useCallback((clientX: number, clientY: number) => {
    const cont = containerRef.current;
    if (!cont) return;
    const rect = cont.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const ancho = 264;
    const alto = 196;
    let left = x + 18;
    let top = y + 18;
    if (left + ancho > rect.width - 8) left = x - ancho - 18;
    if (top + alto > rect.height - 8) top = y - alto - 18;
    left = Math.min(Math.max(8, left), Math.max(8, rect.width - ancho - 8));
    top = Math.min(Math.max(8, top), Math.max(8, rect.height - alto - 8));
    setPos({ left, top, });
  }, []);

  const mostrarHover = React.useCallback(
    (id: ComunidadId, clientX: number, clientY: number) => {
      if (!puedeHoverRef.current) return;
      cancelarOcultar();
      setHoverId(id);
      colocarTooltip(clientX, clientY);
    },
    [cancelarOcultar, colocarTooltip],
  );

  const moverHover = React.useCallback(
    (clientX: number, clientY: number) => {
      if (hoverId) colocarTooltip(clientX, clientY);
    },
    [colocarTooltip, hoverId],
  );

  const seleccionar = React.useCallback(
    (id: ComunidadId) => {
      onSelect(id);
    },
    [onSelect],
  );

  // Al cambiar de vista se limpia cualquier tooltip pendiente.
  const cambiarVista = (siguiente: string) => {
    cancelarOcultar();
    setHoverId(null);
    setVista(siguiente === "lista" ? "lista" : "mapa");
  };

  const hoverResumen = hoverId ? resumenPorId.get(hoverId) : null;
  const hoverMetrica = hoverId ? datos.get(hoverId) : null;

  const renderRegion = (forma: FormaMapa) => {
    const resumen = resumenPorId.get(forma.id);
    if (!resumen) return null;
    const metricaActual = datos.get(forma.id) ?? {
      ciclos: 0,
      registros: 0,
      centros: 0,
      rango: null,
    };
    const nivel = getNivelMapa(metricaActual.ciclos, resumen.tieneDatos, umbrales);
    return (
      <RegionPath
        key={forma.id}
        forma={forma}
        resumen={resumen}
        metrica={metricaActual}
        nivel={nivel}
        activo={selectedId === forma.id}
        etiquetaMetrica={ETIQUETA_METRICA[metrica]}
        onSelect={seleccionar}
        onHover={mostrarHover}
        onMove={moverHover}
        onLeave={programarOcultar}
        onBlur={programarOcultar}
      />
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div ref={containerRef} className={cn("map-canvas", className)}>
      {/* Controles compactos en móvil: métrica + cambio de vista en una sola fila */}
      <div className="relative z-20 flex items-center gap-2 px-3 pt-3 md:hidden">
        <div
          role="radiogroup"
          aria-label="Métrica visualizada en el mapa"
          className="relative flex h-11 min-w-0 flex-1 items-center rounded-full border border-border bg-[color-mix(in_srgb,var(--surface-solid)_82%,transparent)] p-1 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
        >
          {OPCIONES_METRICA.map((opcion) => {
            const activo = metrica === opcion.value;
            return (
              <button
                key={opcion.value}
                type="button"
                role="radio"
                aria-checked={activo}
                onClick={() => setMetrica(opcion.value)}
                className={cn(
                  "relative flex h-9 flex-1 items-center justify-center rounded-full px-1.5 text-[12.5px] font-semibold transition-colors",
                  activo ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {activo && (
                  <motion.span
                    layoutId="map-metric-pill"
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--surface-solid)] shadow-[0_1px_3px_rgba(0,0,0,0.1)]"
                    transition={SPRING}
                  />
                )}
                {opcion.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => cambiarVista(vista === "mapa" ? "lista" : "mapa")}
          aria-label={
            vista === "mapa"
              ? "Cambiar a vista de lista de comunidades"
              : "Cambiar a vista de mapa de comunidades"
          }
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-[color-mix(in_srgb,var(--surface-solid)_82%,transparent)] px-3.5 text-[12.5px] font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-colors hover:bg-secondary active:bg-secondary"
        >
          {vista === "mapa" ? (
            <ListIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          ) : (
            <MapIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          )}
          {vista === "mapa" ? "Lista" : "Mapa"}
        </button>
      </div>

      {/* Controles de escritorio (Glisse): flotan sobre el mapa; en la vista de
          lista van en flujo encima de la hoja para no tapar su cabecera. */}
      <div
        className={cn(
          "z-20 hidden items-center justify-between gap-2 md:flex",
          vista === "mapa"
            ? "pointer-events-none absolute inset-x-3 top-3"
            : "relative px-3 pt-3 pb-3 sm:px-4",
        )}
      >
        <div className="pointer-events-auto">
          <SegmentedControl
            aria-label="Métrica visualizada en el mapa"
            items={OPCIONES_METRICA}
            value={metrica}
            onValueChange={(valor) => {
              if (valor === "superior" || valor === "medio" || valor === "todos") setMetrica(valor);
            }}
            size="md"
          />
        </div>
        <div className="pointer-events-auto">
          <SegmentedControl
            aria-label="Cambiar entre vista de mapa y lista de comunidades"
            items={[
              {
                value: "mapa",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <MapIcon className="size-3.5" />
                    Mapa
                  </span>
                ),
              },
              {
                value: "lista",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <ListIcon className="size-3.5" />
                    Lista
                  </span>
                ),
              },
            ]}
            value={vista}
            onValueChange={cambiarVista}
            size="md"
          />
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {vista === "mapa" ? (
          <motion.div
            key="mapa"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={SPRING}
            className="relative z-10 pt-1.5 md:pt-14"
          >
            <svg
              viewBox={`0 0 ${mapa.width} ${mapa.height}`}
              className="map-svg"
              role="group"
              aria-label="Mapa interactivo de España: 17 comunidades autónomas, Ceuta y Melilla"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <clipPath id="clip-canarias">
                  <rect
                    x={mapa.inset.x + 5}
                    y={mapa.inset.y + 5}
                    width={mapa.inset.width - 10}
                    height={mapa.inset.height - 10}
                    rx={mapa.inset.rx - 4}
                  />
                </clipPath>
              </defs>

              {/* Fondo: pulsar fuera de una comunidad limpia la selección */}
              <rect
                x="0"
                y="0"
                width={mapa.width}
                height={mapa.height}
                fill="transparent"
                aria-hidden="true"
                onClick={() => onSelect(null)}
              />

              {/* Península, Baleares y ciudades autónomas (geometría real) */}
              <g>{mapa.mainland.map((forma) => renderRegion(forma))}</g>
              <path d={mapa.ceuta.d} fill="var(--map-4)" stroke="var(--map-stroke)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" pointerEvents="none" aria-hidden="true" />
              <path d={mapa.melilla.d} fill="var(--map-4)" stroke="var(--map-stroke)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" pointerEvents="none" aria-hidden="true" />

              {/* Recuadro de Canarias en la esquina inferior izquierda */}
              <g>
                <rect
                  className="map-inset"
                  x={mapa.inset.x}
                  y={mapa.inset.y}
                  width={mapa.inset.width}
                  height={mapa.inset.height}
                  rx={mapa.inset.rx}
                />
                <text
                  x={mapa.canariasLabel.x}
                  y={mapa.canariasLabel.y}
                  className="map-label"
                  style={{ fontSize: 12, letterSpacing: "0.02em" }}
                >
                  Canarias
                </text>
                <g clipPath="url(#clip-canarias)">{renderRegion(mapa.canarias)}</g>
              </g>

              {/* Etiquetas */}
              <EtiquetasMapa />

              {/* Marcadores accesibles de Ceuta y Melilla */}
              {(["ceuta", "melilla"] as const).map((id) => {
                const forma = mapa[id];
                const chip = mapa.callouts[id].chip;
                const resumen = resumenPorId.get(id);
                if (!resumen) return null;
                const dato = datos.get(id) ?? { ciclos: 0, registros: 0, centros: 0, rango: null };
                const [cx, cy] = forma.centro;
                const esCeuta = id === "ceuta";
                const lineaX = esCeuta ? chip.x + chip.width : chip.x;
                const lineaY = chip.y + chip.height / 2;
                const activo = selectedId === id;
                return (
                  <g
                    key={id}
                    className="map-callout"
                    data-active={activo ? "true" : undefined}
                    role="button"
                    tabIndex={0}
                    aria-label={ariaDeComunidad(resumen.nombre, dato, resumen.tieneDatos)}
                    aria-pressed={activo}
                    onClick={(event) => {
                      event.stopPropagation();
                      seleccionar(id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        seleccionar(id);
                      }
                    }}
                    onMouseEnter={(event) => mostrarHover(id, event.clientX, event.clientY)}
                    onMouseMove={(event) => moverHover(event.clientX, event.clientY)}
                    onMouseLeave={programarOcultar}
                    onFocus={(event) => {
                      const rect = event.currentTarget.getBoundingClientRect();
                      mostrarHover(id, rect.left + rect.width / 2, rect.bottom);
                    }}
                    onBlur={programarOcultar}
                  >
                    <line
                      x1={cx}
                      y1={cy}
                      x2={lineaX}
                      y2={lineaY}
                      stroke="var(--ink-faint)"
                      strokeWidth="1"
                      strokeDasharray="2 3"
                      pointerEvents="none"
                    />
                    <circle cx={cx} cy={cy} r={17} fill="transparent" />
                    <circle
                      className="map-callout-dot"
                      cx={cx}
                      cy={cy}
                      r={6}
                      fill="var(--accent-strong)"
                      stroke="var(--surface-solid)"
                      strokeWidth="2.4"
                    />
                    <rect
                      className="map-callout-chip"
                      x={chip.x}
                      y={chip.y}
                      width={chip.width}
                      height={chip.height}
                      rx={14}
                    />
                    <text
                      x={chip.x + chip.width / 2}
                      y={chip.y + chip.height / 2 + 4.3}
                      textAnchor="middle"
                      style={{
                        fontSize: 12.5,
                        fontWeight: 680,
                        fill: "var(--foreground)",
                        pointerEvents: "none",
                      }}
                    >
                      {resumen.nombre}
                    </text>
                  </g>
                );
              })}
            </svg>

            <AnimatePresence>
              {hoverResumen && hoverMetrica && (
                <TooltipComunidad
                  key={hoverResumen.id}
                  resumen={hoverResumen}
                  metrica={hoverMetrica}
                  etiquetaMetrica={ETIQUETA_METRICA[metrica]}
                  posicion={pos}
                  onMouseEnter={cancelarOcultar}
                  onMouseLeave={programarOcultar}
                />
              )}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div
            key="lista"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={SPRING}
            className="relative z-10 px-3 pt-3 pb-3 sm:px-4 sm:pb-4 md:pt-0"
          >
            <VistaLista
              resumenes={resumenes}
              datos={datos}
              metrica={metrica}
              selectedId={selectedId}
              onSelect={seleccionar}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Leyenda y ayuda */}
      <div className="relative z-10 flex flex-col gap-2 px-4 pt-1.5 pb-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:pb-4 md:gap-3">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2.5">
          <span className="text-[11px] font-medium text-foreground">
            Ciclos por comunidad
            <span className="ml-1 font-normal text-muted-foreground">
              {ETIQUETA_METRICA[metrica].toLowerCase()}
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground sm:text-[11px]">
              <span className="size-2.5 rounded-[3px] border border-border bg-[var(--map-zero)]" />
              Sin datos o 0 ciclos
            </span>
            {leyenda.map((item) => (
              <span
                key={item.nivel}
                className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground sm:text-[11px]"
              >
                <span
                  className="size-2.5 rounded-[3px]"
                  style={{ background: `var(--map-${item.nivel})` }}
                />
                {item.label}
              </span>
            ))}
          </span>
        </div>
        <p className="hidden text-[11px] leading-relaxed text-muted-foreground md:block">
          <span className="hidden lg:inline">
            {maxCiclos > 0
              ? "El color indica número de ciclos con cortes publicados, no dificultad. "
              : ""}
          </span>
          Pasa el cursor para ver sus datos o toca para abrirla.
        </p>
      </div>
      </div>
    </MotionConfig>
  );
}
