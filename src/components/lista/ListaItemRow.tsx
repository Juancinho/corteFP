"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Trash2,
} from "lucide-react";

import { EstadoBadge, SampleBadge } from "@/components/fp/Badges";
import { NotaCampo } from "@/components/lista/NotaCampo";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import {
  esAdjudicacionExcepcion,
  ESTADO_LABEL,
  GRADO_LABEL,
  MODALIDAD_LABEL,
  TURNO_LABEL,
} from "@/lib/constants";
import {
  formatDiferencia,
  formatFecha,
  formatNota,
} from "@/lib/format";
import {
  calcularMargen,
  getClaveNota,
} from "@/lib/lista-preferencias";
import {
  CLASE_SCORE_TEXTO,
  porcentajeNota,
  CLASE_SCORE_BARRA,
  CLASE_SCORE_BARRA_BASE,
} from "@/lib/score-styles";
import { cn } from "@/lib/utils";
import type { PreferenciaItem } from "@/types/lista";

export interface ListaItemRowProps {
  item: PreferenciaItem;
  index: number;
  total: number;
  nota: number | undefined;
  onMover: (from: number, to: number) => void;
  onQuitar: (clave: string) => void;
  onGuardarNota: (claveNota: string, valor: number) => void;
}

interface DragState {
  targetIndex: number;
  offsetY: number;
}

const UMBRAL_AUTOSCROLL = 88;
const VELOCIDAD_AUTOSCROLL = 12;

export function ListaItemRow({
  item,
  index,
  total,
  nota,
  onMover,
  onQuitar,
  onGuardarNota,
}: ListaItemRowProps) {
  const rowRef = React.useRef<HTMLLIElement>(null);
  const [drag, setDrag] = React.useState<DragState | null>(null);
  const { registro, comunidadId, comunidadNombre } = item;
  const meta = getCcaaMeta(comunidadId);
  const { centro, ciclo, admision, provincia, localidad } = registro;
  const claveNota = getClaveNota(registro);
  const margen = calcularMargen(registro, nota !== undefined ? { [claveNota]: nota } : {});
  const esCorte = admision.estado === "con_corte" && admision.notaCorte !== null;
  const mostrarAdjudicacion = esAdjudicacionExcepcion(admision.adjudicacion);
  const enlaceFicha = `/comunidades/${comunidadId}?registro=${item.id}`;

  const onPointerDownHandle = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const row = rowRef.current;
    const lista = row?.parentElement;
    if (!row || !lista) return;

    event.preventDefault();
    const handle = event.currentTarget;
    const pointerId = event.pointerId;
    try {
      handle.setPointerCapture(pointerId);
    } catch {
      // Algunos navegadores antiguos no soportan captura; seguimos con listeners globales.
    }

    const startY = event.clientY;
    const startScrollY = window.scrollY;
    let lastY = startY;
    let targetIndex = index;
    let scrollDir = 0;
    let rafId = 0;
    let cancelado = false;
    const seleccionPrevia = document.body.style.userSelect;
    document.body.style.userSelect = "none";

    const leerFilas = () =>
      Array.from(lista.querySelectorAll<HTMLLIElement>(":scope > li[data-lista-item]"));

    const calcularDestino = (clientY: number): number => {
      const filas = leerFilas();
      let destino = 0;
      for (const fila of filas) {
        const rect = fila.getBoundingClientRect();
        if (clientY > rect.top + rect.height / 2) destino += 1;
      }
      return Math.max(0, Math.min(total - 1, destino));
    };

    const aplicar = () => {
      targetIndex = calcularDestino(lastY);
      const offsetY = lastY - startY + (window.scrollY - startScrollY);
      setDrag({ targetIndex, offsetY });
    };

    const pasoAutoScroll = () => {
      if (cancelado) return;
      if (scrollDir !== 0) {
        window.scrollBy(0, scrollDir * VELOCIDAD_AUTOSCROLL);
        aplicar();
      }
      rafId = window.requestAnimationFrame(pasoAutoScroll);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId || cancelado) return;
      lastY = e.clientY;
      if (e.clientY < UMBRAL_AUTOSCROLL) scrollDir = -1;
      else if (e.clientY > window.innerHeight - UMBRAL_AUTOSCROLL) scrollDir = 1;
      else scrollDir = 0;
      aplicar();
    };

    const limpiar = () => {
      cancelado = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
      document.body.style.userSelect = seleccionPrevia;
      try {
        handle.releasePointerCapture(pointerId);
      } catch {
        // Ya liberada por el navegador.
      }
      setDrag(null);
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const destino = targetIndex;
      limpiar();
      if (destino !== index) onMover(index, destino);
    };

    const onCancel = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      limpiar();
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        limpiar();
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    rafId = window.requestAnimationFrame(pasoAutoScroll);
    setDrag({ targetIndex: index, offsetY: 0 });
  };

  const activo = drag !== null;

  return (
    <li
      ref={rowRef}
      data-lista-item
      data-dragging={activo ? "true" : undefined}
      style={drag ? { transform: `translateY(${drag.offsetY}px)` } : undefined}
      className={cn(
        "relative border-b border-border/70 last:border-b-0",
        activo && "z-20 rounded-[14px] bg-[var(--surface-solid)] shadow-[var(--surface-shadow)]",
      )}
    >
      {/* Fila interactiva (se oculta al imprimir; el PDF usa la versión impresa) */}
      <div
        data-print="ocultar"
        className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 px-3.5 py-3.5 md:grid-cols-[2rem_minmax(0,1fr)_8.5rem_12rem_7.75rem] md:items-start md:gap-x-4 md:px-5 md:py-4"
      >
        {/* Posición + asa */}
        <div className="col-start-1 row-start-1 row-span-4 flex flex-col items-center gap-1.5 md:row-span-1">
          <span className="tnum text-[17px] leading-none font-semibold tracking-[-0.02em] text-foreground">
            {index + 1}
          </span>
          <span
            aria-hidden="true"
            title="Arrastra para cambiar el orden"
            onPointerDown={onPointerDownHandle}
            className={cn(
              "inline-flex size-8 touch-none items-center justify-center rounded-lg text-muted-foreground/70 transition-colors select-none hover:bg-secondary hover:text-foreground",
              activo ? "cursor-grabbing bg-secondary text-foreground" : "cursor-grab",
            )}
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </span>
        </div>

        {/* Identidad */}
        <div className="col-start-2 row-start-1 min-w-0">
          <p className="text-[11px] leading-snug text-muted-foreground">
            <span className="font-medium text-[var(--ink-soft)]">{GRADO_LABEL[ciclo.grado]}</span>{" "}
            · {ciclo.familiaProfesional}
            {registro.isSampleData && (
              <>
                {" "}
                · <SampleBadge />
              </>
            )}
          </p>
          <h2 className="mt-0.5 text-[14.5px] leading-[1.25] font-semibold tracking-[-0.015em] text-foreground md:text-[15px]">
            <Link
              href={enlaceFicha}
              prefetch={false}
              className="rounded-sm underline-offset-4 transition-colors outline-none hover:text-[var(--accent-strong)] hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              title={`Abrir ficha de ${ciclo.nombre} en ${centro.nombre}`}
            >
              {ciclo.nombre}
            </Link>
          </h2>
          <p className="mt-1 text-[12.5px] leading-snug font-medium text-foreground">
            {centro.nombre}
          </p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
            {localidad}, {provincia} · {comunidadNombre}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ background: meta?.color ?? "var(--accent-strong)" }}
              aria-hidden="true"
            />
            {MODALIDAD_LABEL[ciclo.modalidad]} · {TURNO_LABEL[ciclo.turno]} · {admision.viaAcceso}
          </p>
          <Link
            href={enlaceFicha}
            prefetch={false}
            className="mt-1.5 inline-flex min-h-7 items-center gap-1 text-[11.5px] font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
          >
            Abrir ficha
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Corte */}
        <div className="col-start-2 row-start-2 min-w-0 md:col-start-3 md:row-start-1">
          {esCorte ? (
            <>
              <p className="tnum text-[22px] leading-none font-semibold tracking-[-0.03em] text-foreground md:text-[24px]">
                {formatNota(admision.notaCorte)}
                <span className="ml-1 text-[11.5px] font-medium tracking-normal text-muted-foreground">
                  / {admision.escalaMaxima}
                </span>
              </p>
              <div
                className={cn(
                  "mt-2 h-[2px] w-14 overflow-hidden rounded-full",
                  CLASE_SCORE_BARRA_BASE,
                )}
                aria-hidden="true"
              >
                <div
                  className={cn("h-full rounded-full", CLASE_SCORE_BARRA.inactivo)}
                  style={{
                    width: `${porcentajeNota(admision.notaCorte ?? 0, admision.escalaMaxima)}%`,
                  }}
                />
              </div>
            </>
          ) : (
            <>
              <p className="text-[24px] leading-none font-semibold text-muted-foreground/60">—</p>
              <div className="mt-1.5">
                <EstadoBadge estado={admision.estado} />
              </div>
            </>
          )}
          <p className="tnum mt-1.5 text-[11px] leading-snug text-muted-foreground">
            Curso {admision.curso}
            {mostrarAdjudicacion ? ` · ${admision.adjudicacion}` : ""}
          </p>
        </div>

        {/* Margen o campo de nota */}
        <div className="col-start-2 row-start-3 min-w-0 md:col-start-4 md:row-start-1">
          {margen.tipo === "margen" ? (
            <div
              tabIndex={-1}
              data-margen-clave={claveNota}
              className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <p
                className={cn(
                  "flex flex-wrap items-baseline gap-x-1.5 text-[12.5px] leading-snug font-semibold",
                  CLASE_SCORE_TEXTO[margen.estado],
                )}
              >
                <span>{margen.etiqueta}</span>
                {margen.diferencia !== null && (
                  <span className="tnum">{formatDiferencia(margen.diferencia)}</span>
                )}
              </p>
              <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
                Con tu nota {formatNota(margen.nota)} / {margen.escala}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                {margen.detalle}
              </p>
            </div>
          ) : margen.tipo === "sin_nota" ? (
            <NotaCampo
              key={`${claveNota}-${nota ?? "vacio"}`}
              claveNota={claveNota}
              valor={nota}
              compacto
              onGuardar={(valor) => {
                onGuardarNota(claveNota, valor);
                window.requestAnimationFrame(() => {
                  rowRef.current
                    ?.querySelector<HTMLElement>("[data-margen-clave]")
                    ?.focus();
                });
              }}
            />
          ) : (
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              {ESTADO_LABEL[admision.estado]}. Sin nota de corte numérica: no hay margen que
              calcular.
            </p>
          )}
        </div>

        {/* Acciones */}
        <div className="col-start-2 row-start-4 flex flex-wrap items-center gap-1.5 md:col-start-5 md:row-start-1 md:flex-nowrap md:justify-end">
          <button
            type="button"
            aria-label={`Subir ${ciclo.nombre} de ${centro.nombre} a la posición ${index}`}
            aria-disabled={index === 0 ? true : undefined}
            title={index === 0 ? "Ya es la primera preferencia" : "Subir"}
            onClick={() => {
              if (index > 0) onMover(index, index - 1);
            }}
            className={cn(
              "inline-flex h-11 items-center justify-center gap-1 rounded-lg px-2.5 text-[12px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 md:h-9 md:px-2",
              index === 0
                ? "cursor-not-allowed text-muted-foreground/45"
                : "text-[var(--ink-soft)] hover:bg-secondary hover:text-foreground",
            )}
          >
            <ChevronUp className="size-4" aria-hidden="true" />
            <span className="md:sr-only">Subir</span>
          </button>
          <button
            type="button"
            aria-label={`Bajar ${ciclo.nombre} de ${centro.nombre} a la posición ${index + 2}`}
            aria-disabled={index === total - 1 ? true : undefined}
            title={index === total - 1 ? "Ya es la última preferencia" : "Bajar"}
            onClick={() => {
              if (index < total - 1) onMover(index, index + 1);
            }}
            className={cn(
              "inline-flex h-11 items-center justify-center gap-1 rounded-lg px-2.5 text-[12px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 md:h-9 md:px-2",
              index === total - 1
                ? "cursor-not-allowed text-muted-foreground/45"
                : "text-[var(--ink-soft)] hover:bg-secondary hover:text-foreground",
            )}
          >
            <ChevronDown className="size-4" aria-hidden="true" />
            <span className="md:sr-only">Bajar</span>
          </button>
          <button
            type="button"
            aria-label={`Quitar ${ciclo.nombre} de ${centro.nombre} de mi lista`}
            title="Quitar de mi lista"
            onClick={() => onQuitar(item.clave)}
            className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] focus-visible:ring-2 focus-visible:ring-ring/50 md:size-9"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}

/**
 * Versión impresa de un elemento (solo visible con `@media print`).
 * No se renderiza en pantalla ni queda en el árbol de accesibilidad.
 */
export function ListaItemImpreso({
  item,
  index,
  nota,
}: {
  item: PreferenciaItem;
  index: number;
  nota: number | undefined;
}) {
  const { registro, comunidadNombre } = item;
  const { centro, ciclo, admision, provincia, localidad } = registro;
  const claveNota = getClaveNota(registro);
  const margen = calcularMargen(registro, nota !== undefined ? { [claveNota]: nota } : {});
  const esCorte = admision.estado === "con_corte" && admision.notaCorte !== null;
  const mostrarAdjudicacion = esAdjudicacionExcepcion(admision.adjudicacion);

  let textoMargen: string;
  if (margen.tipo === "margen") {
    textoMargen = `${margen.etiqueta} (${formatDiferencia(margen.diferencia ?? 0)}) con tu nota ${formatNota(
      margen.nota,
    )} / ${margen.escala}. ${margen.detalle}.`;
  } else if (margen.tipo === "sin_nota") {
    textoMargen = `Sin tu nota sobre ${margen.escala}: no se calcula margen.`;
  } else {
    textoMargen = `${ESTADO_LABEL[admision.estado]}: sin nota de corte numérica.`;
  }

  return (
    <li className="lista-impresa__item">
      <p className="lista-impresa__titulo">
        <span className="lista-impresa__pos">{index + 1}.</span> {ciclo.nombre}
        {registro.isSampleData ? " · Dato de ejemplo" : ""}
      </p>
      <p className="lista-impresa__meta">
        {GRADO_LABEL[ciclo.grado]} · {ciclo.familiaProfesional}
      </p>
      <p className="lista-impresa__linea">
        {centro.nombre} — {localidad}, {provincia} ({comunidadNombre})
      </p>
      <p className="lista-impresa__linea">
        {MODALIDAD_LABEL[ciclo.modalidad]} · {TURNO_LABEL[ciclo.turno]} · Vía: {admision.viaAcceso}
      </p>
      <p className="lista-impresa__linea">
        <strong>Corte:</strong>{" "}
        {esCorte ? `${formatNota(admision.notaCorte)} / ${admision.escalaMaxima}` : "—"} · Curso{" "}
        {admision.curso}
        {mostrarAdjudicacion ? ` · ${admision.adjudicacion}` : ""}
      </p>
      <p className="lista-impresa__linea">
        <strong>Margen:</strong> {textoMargen}
      </p>
      <p className="lista-impresa__fuente">
        Fuente: {admision.fuente.nombre} · Actualizado el{" "}
        {formatFecha(admision.fuente.fechaActualizacion)} ·{" "}
        <span className="lista-impresa__url">{admision.fuente.url}</span>
      </p>
    </li>
  );
}
