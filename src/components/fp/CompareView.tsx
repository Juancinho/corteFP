"use client";

import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MotionConfig, motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  GitCompareArrows,
  Info,
  ListPlus,
  MapPin,
  Plus,
  Search,
  Share2,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";

import { EstadoBadge, TitularidadTexto } from "@/components/fp/Badges";
import { Sparkline } from "@/components/fp/Sparkline";
import { useCompare } from "@/components/providers/CompareProvider";
import { useLista } from "@/components/providers/ListaProvider";
import { useSearch } from "@/components/search/GlobalSearch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useComparativaCompartida,
  type ErrorCompartida,
} from "@/hooks/use-comparativa-compartida";
import { useCompartirComparativa } from "@/hooks/use-compartir-comparativa";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import {
  esAdjudicacionExcepcion,
  ESTADO_DESCRIPCION,
  GRADO_LABEL,
  MODALIDAD_LABEL,
  TURNO_LABEL,
} from "@/lib/constants";
import { formatDiferencia, formatFecha, formatNota, formatNotaCompacta } from "@/lib/format";
import {
  analizarHistorico,
  ESTADO_PUNTO_LABEL,
  GRANULARIDAD_LABEL,
  resolverHistorico,
} from "@/lib/historico";
import { cargarHistoricoComunidad } from "@/lib/historico-client";
import { crearPreferencia, MAX_LISTA } from "@/lib/lista-preferencias";
import { cn } from "@/lib/utils";
import type { ComunidadId, DatasetHistorico } from "@/types/fp";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 30 };

function SkeletonComparador() {
  return (
    <div className="panel p-5">
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="space-y-2.5 border-r border-border pr-4 last:border-0">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="mt-4 h-8 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

function mensajeErrorCompartida(error: ErrorCompartida): string {
  switch (error) {
    case "red":
      return "No se ha podido cargar la comparativa compartida. Comprueba tu conexión e inténtalo de nuevo.";
    case "version_no_soportada":
      return "Este enlace usa una versión de comparativa que esta web todavía no admite.";
    case "demasiado_largo":
      return "El enlace de la comparativa es demasiado largo para poder cargarlo.";
    case "no_disponible":
      return "Las opciones de esta comparativa ya no están disponibles en los datos actuales. Tu comparador no se ha modificado.";
    case "invalido":
    default:
      return "El enlace de la comparativa no es válido o está incompleto. Tu comparador no se ha modificado.";
  }
}

export function CompareView() {
  const { items, hydrated, removeItem, clear, undo, notice, haySeleccionAnterior } = useCompare();
  const { openSearch } = useSearch();
  const {
    fase: faseCompartida,
    error: errorCompartido,
    resumen: resumenCompartido,
    reintentar: reintentarCompartida,
    descartarEnlace,
    restaurarAnterior,
    ocultarAviso,
  } = useComparativaCompartida();
  const {
    puedeCompartir,
    copiado,
    fallback: fallbackCompartido,
    copiar,
    compartir,
    cerrarFallback,
  } = useCompartirComparativa(items);
  const { fusionar, hydrated: listaHydrated } = useLista();
  const [mensajeLista, setMensajeLista] = React.useState<string | null>(null);

  const guardarEnLista = () => {
    if (items.length === 0) return;
    const nuevas = items.map((item) => crearPreferencia(item.registro, item.comunidadNombre));
    const resultado = fusionar(nuevas);
    const partes: string[] = [];
    if (resultado.anadidos > 0) {
      partes.push(
        `Se ${resultado.anadidos === 1 ? "añadió 1 opción" : `añadieron ${resultado.anadidos} opciones`} a tu lista`,
      );
    }
    if (resultado.duplicados > 0) {
      partes.push(
        `${resultado.duplicados} ya ${resultado.duplicados === 1 ? "estaba" : "estaban"} en tu lista`,
      );
    }
    if (resultado.noCaben > 0) {
      partes.push(
        `${resultado.noCaben} no ${resultado.noCaben === 1 ? "cupo" : "cupieron"} (máximo ${MAX_LISTA})`,
      );
    }
    setMensajeLista(partes.length > 0 ? `${partes.join(" · ")}.` : "Tu lista no ha cambiado.");
  };

  const avisoCompartido = (
    <>
      {faseCompartida === "cargando" && items.length > 0 && (
        <p role="status" aria-live="polite" className="mb-3 text-[12.5px] text-muted-foreground">
          Cargando comparativa compartida…
        </p>
      )}
      {faseCompartida === "error" && errorCompartido && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--danger)]"
        >
          <p className="flex max-w-[68ch] items-start gap-2">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{mensajeErrorCompartida(errorCompartido)}</span>
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-1">
            {errorCompartido === "red" && (
              <button
                type="button"
                onClick={reintentarCompartida}
                className="rounded-md px-2 py-1 font-semibold underline-offset-4 hover:underline"
              >
                Reintentar
              </button>
            )}
            <button
              type="button"
              onClick={descartarEnlace}
              className="rounded-md px-2 py-1 font-medium underline-offset-4 hover:underline"
            >
              Cerrar aviso
            </button>
          </div>
        </div>
      )}
      {faseCompartida === "listo" && resumenCompartido && (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-[var(--surface-soft)] px-3.5 py-3 text-[12px] leading-relaxed text-muted-foreground"
        >
          <p className="max-w-[78ch]">
            <strong className="font-semibold text-foreground">
              {resumenCompartido.identica
                ? "Ya tienes esta comparativa en tu comparador."
                : "Comparativa compartida cargada."}
            </strong>{" "}
            {resumenCompartido.reemplazo && "Se ha sustituido tu selección anterior. "}
            {resumenCompartido.actualizados > 0 &&
              `${resumenCompartido.actualizados} ${
                resumenCompartido.actualizados === 1
                  ? "opción se ha actualizado"
                  : "opciones se han actualizado"
              } al curso ${resumenCompartido.cursosActualizados.join(", ")}. `}
            {resumenCompartido.noDisponibles > 0 &&
              `${resumenCompartido.noDisponibles} ${
                resumenCompartido.noDisponibles === 1
                  ? "opción ya no está disponible"
                  : "opciones ya no están disponibles"
              } en los datos actuales. `}
            {resumenCompartido.descartadas > 0 &&
              `${resumenCompartido.descartadas} ${
                resumenCompartido.descartadas === 1
                  ? "opción repetida o no válida del enlace se ha ignorado"
                  : "opciones repetidas o no válidas del enlace se han ignorado"
              }.`}
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {resumenCompartido.reemplazo && haySeleccionAnterior && (
              <button
                type="button"
                onClick={restaurarAnterior}
                className="rounded-md px-2 py-1 font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline"
              >
                Recuperar mi selección anterior
              </button>
            )}
            <button
              type="button"
              onClick={ocultarAviso}
              aria-label="Ocultar aviso de comparativa compartida"
              className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </>
  );

  const [historicos, setHistoricos] = useState<
    Partial<Record<ComunidadId, DatasetHistorico | null>>
  >({});

  const comunidadesComparadas = useMemo(
    () => [...new Set(items.map((item) => item.comunidadId))].sort(),
    [items],
  );

  // El histórico no se guarda en localStorage (solo los registros actuales):
  // se pide al vuelo para las comunidades presentes en el comparador.
  useEffect(() => {
    const pendientes = comunidadesComparadas.filter((id) => !(id in historicos));
    if (pendientes.length === 0) return;
    let cancelado = false;
    void Promise.all(
      pendientes.map(async (id) => [id, await cargarHistoricoComunidad(id)] as const),
    ).then((resultados) => {
      if (cancelado) return;
      setHistoricos((previos) => {
        const siguiente = { ...previos };
        for (const [id, dataset] of resultados) siguiente[id] = dataset;
        return siguiente;
      });
    });
    return () => {
      cancelado = true;
    };
  }, [comunidadesComparadas, historicos]);

  if (!hydrated) {
    return <SkeletonComparador />;
  }

  if (faseCompartida === "cargando" && items.length === 0) {
    return (
      <div>
        <p role="status" aria-live="polite" className="mb-3 text-[12.5px] text-muted-foreground">
          Cargando comparativa compartida…
        </p>
        <SkeletonComparador />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div>
        {avisoCompartido}
        <div className="panel flex flex-col items-center px-5 py-14 text-center sm:px-10 sm:py-16">
          <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
            <GitCompareArrows className="size-5" />
          </div>
          <h2 className="mt-4 text-[22px] font-semibold tracking-[-0.025em] text-foreground">
            Tu comparador está vacío
          </h2>
          <p className="mt-2 max-w-[460px] text-[13.5px] leading-relaxed text-muted-foreground">
            Añade hasta 4 ciclos y centros desde cualquier tabla de resultados. Los guardamos en este
            dispositivo para que puedas compararlos cuando quieras, y puedes compartirlos con un
            enlace.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <Link href="/" className="cta-button cta-primary">
              Explorar el mapa
              <ArrowRight className="size-4" />
            </Link>
            <button type="button" onClick={() => openSearch()} className="cta-button cta-ghost">
              <Search className="size-4" />
              Buscar un ciclo
            </button>
          </div>
          {notice?.tipo === "cleared" && (
            <p role="status" aria-live="polite" className="mt-5 flex items-center gap-2 text-[13px] text-muted-foreground">
              {notice.mensaje}.
              <button
                type="button"
                onClick={undo}
                className="rounded-md px-2 py-1 font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline"
              >
                Deshacer
              </button>
            </p>
          )}
        </div>
      </div>
    );
  }

  const hayEjemplo = items.some((item) => item.registro.isSampleData);
  const historicoDeItem = (item: (typeof items)[number]) =>
    resolverHistorico(item.registro, historicos[item.comunidadId]);
  const hayHistorico = items.some((item) =>
    (historicoDeItem(item)?.puntos ?? item.registro.admision.historico ?? []).some(
      (punto) => punto.notaCorte !== null,
    ),
  );

  // Corte más bajo del grupo, comparando siempre en base 10.
  const normalizadas = items.map((item) => {
    const { estado, notaCorte, escalaMaxima } = item.registro.admision;
    if (estado !== "con_corte" || notaCorte === null) return null;
    return notaCorte / escalaMaxima;
  });
  const valores = normalizadas.filter((v): v is number => v !== null);
  const minimo = valores.length > 0 ? Math.min(...valores) : null;
  const indicesMinimos = normalizadas
    .map((valor, index) => (valor !== null && minimo !== null && Math.abs(valor - minimo) < 1e-9 ? index : -1))
    .filter((index) => index >= 0);
  const indiceCorteMasBajo = indicesMinimos.length === 1 ? indicesMinimos[0] : null;

  // La columna de etiquetas se estrecha en móvil/tablet para que la primera
  // opción se lea completa y asome la siguiente al deslizar.
  const columnas = `clamp(112px, 15vw, 164px) repeat(${items.length}, minmax(220px, 1fr))`;

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING}
      >
      {avisoCompartido}

      {/* Barra de acciones */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <span className="tnum font-bold text-foreground">
            {items.length} de 4
          </span>
          <span>opciones seleccionadas</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {listaHydrated && (
            <button
              type="button"
              onClick={guardarEnLista}
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-[var(--accent-strong)] transition-colors hover:bg-[color-mix(in_srgb,var(--accent-strong)_8%,transparent)]"
            >
              <ListPlus className="size-3.5" aria-hidden="true" />
              Guardar en mi lista
            </button>
          )}
          <button
            type="button"
            onClick={copiar}
            title="Copia un enlace para compartir esta comparativa"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-strong)] px-4 text-[12.5px] font-semibold text-white shadow-[0_8px_18px_-12px_color-mix(in_srgb,var(--accent-strong)_80%,transparent)] transition-transform active:scale-[0.97] dark:text-neutral-950"
          >
            {copiado ? (
              <Check className="size-3.5" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5" aria-hidden="true" />
            )}
            {copiado ? "Enlace copiado" : "Copiar enlace"}
          </button>
          {puedeCompartir && (
            <button
              type="button"
              onClick={compartir}
              title="Compartir con el menú del sistema"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-[var(--surface-soft)] px-3.5 text-[12.5px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <Share2 className="size-3.5" aria-hidden="true" />
              Compartir
            </button>
          )}
          <span role="status" aria-live="polite" className="sr-only">
            {copiado ? "Enlace de la comparativa copiado al portapapeles." : ""}
          </span>
          {items.length < 4 && (
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-[var(--accent-strong)] transition-colors hover:bg-[color-mix(in_srgb,var(--accent-strong)_8%,transparent)]"
            >
              <Plus className="size-3.5" />
              Añadir otra
            </Link>
          )}
          <button
            type="button"
            onClick={clear}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <Trash2 className="size-3.5" />
            Vaciar comparador
          </button>
        </div>
      </div>

      {fallbackCompartido && (
        <div className="mt-4 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--warning)]">
          <p>
            {fallbackCompartido.motivo === "copiar"
              ? "No se ha podido copiar automáticamente. Selecciona el enlace y cópialo manualmente:"
              : "No se ha podido abrir el menú de compartir. Puedes copiar el enlace manualmente:"}
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              readOnly
              name="enlace-comparativa"
              aria-label="Enlace de la comparativa"
              autoComplete="off"
              spellCheck={false}
              value={fallbackCompartido.url}
              autoFocus
              onFocus={(event) => event.currentTarget.select()}
              onClick={(event) => event.currentTarget.select()}
              className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-[var(--surface-solid)] px-3 text-[16px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:text-[12px]"
            />
            <button
              type="button"
              onClick={cerrarFallback}
              className="h-10 shrink-0 self-end rounded-full px-4 text-[12px] font-semibold underline-offset-4 hover:underline sm:self-auto"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {mensajeLista && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-[var(--surface-soft)] px-3.5 py-2.5 text-[12.5px] text-muted-foreground"
        >
          <span>{mensajeLista}</span>
          <Link
            href="/mi-lista"
            prefetch={false}
            className="shrink-0 font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline"
          >
            Ver mi lista
          </Link>
        </div>
      )}

      {notice && (notice.tipo === "removed" || notice.tipo === "cleared") && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-[var(--surface-soft)] px-3.5 py-2.5 text-[12.5px] text-muted-foreground"
        >
          <span>{notice.mensaje}</span>
          <button
            type="button"
            onClick={undo}
            className="shrink-0 rounded-md px-2 py-1 font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline"
          >
            Deshacer
          </button>
        </div>
      )}

      {hayEjemplo && (
        <div className="mt-4 flex gap-2.5 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--warning)]">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            <strong>Alguna opción usa datos de ejemplo.</strong> Sirven para probar el comparador,
            no son notas oficiales. Cada columna indica su fuente.
          </p>
        </div>
      )}

      {/* Rejilla comparativa con columna de etiquetas fija al hacer scroll horizontal */}
      <div className="thin-scrollbar mt-4 overflow-x-auto rounded-[18px] border border-border bg-[var(--surface-solid)] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div
          role="table"
          aria-label="Comparación de ciclos y centros"
          className="grid w-full"
          style={{ gridTemplateColumns: columnas }}
        >
          <div role="row" className="contents">
          {/* Cabecera */}
          <div
            role="columnheader"
            className="sticky left-0 z-20 border-r border-b border-border bg-[var(--surface-soft)] px-3.5 py-3 sm:px-4 sm:py-3.5"
          >
            <p className="text-[11px] font-medium text-muted-foreground">Comparando</p>
            <p className="tnum mt-1 text-[14px] font-semibold tracking-[-0.015em] text-foreground">
              {items.length} {items.length === 1 ? "opción" : "opciones"}
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
              Desliza para ver el resto.
            </p>
          </div>

          {items.map((item, index) => {
            const meta = getCcaaMeta(item.comunidadId);
            return (
              <div
                key={item.id}
                role="columnheader"
                className="relative border-r border-b border-border bg-[var(--surface-soft)] px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-soft)]">
                    <span
                      className="size-2 rounded-full"
                      style={{ background: meta?.color ?? "var(--accent-strong)" }}
                      aria-hidden="true"
                    />
                    {item.comunidadNombre}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={`Quitar ${item.registro.ciclo.nombre} de ${item.registro.centro.nombre} de la comparación`}
                    title="Quitar de la comparación"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <p className="mt-2 text-[11.5px] text-muted-foreground">
                  {GRADO_LABEL[item.registro.ciclo.grado]}
                  {item.registro.isSampleData && (
                    <span className="text-[var(--warning)]"> · Ejemplo</span>
                  )}
                </p>
                <h2 className="mt-1 text-[16px] leading-[1.2] font-semibold tracking-[-0.02em] text-foreground">
                  {item.registro.ciclo.nombre}
                </h2>
                <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
                  {item.registro.centro.nombre}
                </p>
                <Link
                  href={`/comunidades/${item.comunidadId}?registro=${item.id}`}
                  prefetch={false}
                  className="mt-2.5 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
                >
                  Abrir ficha
                  <ArrowUpRight className="size-3.5" />
                </Link>
                <span className="sr-only">Columna {index + 1}</span>
              </div>
            );
          })}

          </div>
          <div role="row" className="contents">
          {/* Último corte publicado */}
          <div role="rowheader" className="sticky left-0 z-10 border-r border-b border-border bg-[var(--surface-solid)] px-3.5 py-3 text-[11.5px] leading-snug font-medium text-[var(--ink-soft)] sm:px-4 sm:py-3.5 sm:text-[12px]">
            Último corte publicado
          </div>
          {items.map((item, index) => {
            const a = item.registro.admision;
            const tieneCorte = a.estado === "con_corte" && a.notaCorte !== null;
            return (
              <div key={item.id} role="cell" className="border-r border-b border-border px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5">
                {tieneCorte ? (
                  <p
                    className={cn(
                      "tnum leading-none font-semibold tracking-[-0.035em] text-foreground",
                      a.escalaMaxima !== 10 ? "text-[30px]" : "text-[32px]",
                    )}
                  >
                    {formatNota(a.notaCorte)}
                    {a.escalaMaxima !== 10 && (
                      <span className="ml-1 text-[12px] font-medium text-muted-foreground">
                        /{a.escalaMaxima}
                      </span>
                    )}
                  </p>
                ) : (
                  <p className="text-[30px] leading-none font-semibold text-muted-foreground/60">—</p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {tieneCorte ? (
                    indiceCorteMasBajo === index && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--success)]">
                        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                        Último corte más bajo
                      </span>
                    )
                  ) : (
                    <EstadoBadge estado={a.estado} />
                  )}
                </div>
                {tieneCorte && a.escalaMaxima !== 10 && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    Equivale a {formatNota((a.notaCorte as number) * 10 / a.escalaMaxima)} sobre 10
                    (normalización proporcional orientativa).
                  </p>
                )}
                {!tieneCorte && (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                    {ESTADO_DESCRIPCION[a.estado]}
                  </p>
                )}
              </div>
            );
          })}

          </div>
          <div role="row" className="contents">
          {/* Centro */}
          <div role="rowheader" className="sticky left-0 z-10 border-r border-b border-border bg-[var(--surface-solid)] px-3.5 py-3 text-[11.5px] leading-snug font-medium text-[var(--ink-soft)] sm:px-4 sm:py-3.5 sm:text-[12px]">
            Centro y ubicación
          </div>
          {items.map((item) => (
            <div key={item.id} role="cell" className="border-r border-b border-border px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5">
              <p className="text-[12.5px] leading-snug font-medium text-foreground">
                {item.registro.centro.nombre}
              </p>
              <p className="mt-1 flex items-start gap-1.5 text-[11.5px] leading-snug text-muted-foreground">
                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {item.registro.localidad}, {item.registro.provincia}
              </p>
              <p className="mt-1 text-[11.5px] leading-snug">
                <TitularidadTexto titularidad={item.registro.centro.titularidad} />
                {!item.registro.centro.codigoCentro.startsWith("EDU-") && (
                  <span className="text-muted-foreground">
                    {" "}
                    · Cód. {item.registro.centro.codigoCentro}
                  </span>
                )}
              </p>
            </div>
          ))}

          </div>
          <div role="row" className="contents">
          {/* Ciclo */}
          <div role="rowheader" className="sticky left-0 z-10 border-r border-b border-border bg-[var(--surface-solid)] px-3.5 py-3 text-[11.5px] leading-snug font-medium text-[var(--ink-soft)] sm:px-4 sm:py-3.5 sm:text-[12px]">
            Grado y familia
          </div>
          {items.map((item) => (
            <div key={item.id} role="cell" className="border-r border-b border-border px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5">
              <p className="text-[12.5px] font-medium text-foreground">
                {GRADO_LABEL[item.registro.ciclo.grado]}
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                {item.registro.ciclo.familiaProfesional}
              </p>
              {!item.registro.ciclo.codigoCiclo.startsWith("EDU-") && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Código {item.registro.ciclo.codigoCiclo}
                </p>
              )}
            </div>
          ))}

          </div>
          <div role="row" className="contents">
          {/* Modalidad y turno */}
          <div role="rowheader" className="sticky left-0 z-10 border-r border-b border-border bg-[var(--surface-solid)] px-3.5 py-3 text-[11.5px] leading-snug font-medium text-[var(--ink-soft)] sm:px-4 sm:py-3.5 sm:text-[12px]">
            Modalidad y turno
          </div>
          {items.map((item) => (
            <div key={item.id} role="cell" className="border-r border-b border-border px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5">
              <p className="text-[12.5px] font-medium text-foreground">
                {MODALIDAD_LABEL[item.registro.ciclo.modalidad]}
              </p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">
                Turno de {TURNO_LABEL[item.registro.ciclo.turno].toLowerCase()}
              </p>
            </div>
          ))}

          </div>
          <div role="row" className="contents">
          {/* Vía de acceso */}
          <div role="rowheader" className="sticky left-0 z-10 border-r border-b border-border bg-[var(--surface-solid)] px-3.5 py-3 text-[11.5px] leading-snug font-medium text-[var(--ink-soft)] sm:px-4 sm:py-3.5 sm:text-[12px]">
            Vía de acceso y curso de referencia
          </div>
          {items.map((item) => {
            const excepcion = esAdjudicacionExcepcion(item.registro.admision.adjudicacion);
            return (
              <div key={item.id} role="cell" className="border-r border-b border-border px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5">
                <p className="text-[12.5px] font-medium text-foreground">
                  {item.registro.admision.viaAcceso}
                </p>
                <p className="tnum mt-1 text-[11.5px] text-muted-foreground">
                  Curso de referencia {item.registro.admision.curso}
                  {excepcion ? ` · ${item.registro.admision.adjudicacion}` : ""}
                </p>
              </div>
            );
          })}

          </div>
          {/* Tendencia e histórico: solo si alguna opción tiene serie publicada */}
          {hayHistorico && (
            <>
          <div role="row" className="contents">
          <div role="rowheader" className="sticky left-0 z-10 border-r border-b border-border bg-[var(--surface-solid)] px-3.5 py-3 text-[11.5px] leading-snug font-medium text-[var(--ink-soft)] sm:px-4 sm:py-3.5 sm:text-[12px]">
            Tendencia
          </div>
          {items.map((item) => {
            const resuelto = historicoDeItem(item);
            const analisis = analizarHistorico(
              resuelto?.puntos ?? item.registro.admision.historico,
              item.registro.admision.escalaMaxima,
            );
            const tendencia = analisis.variacion;
            const cargando = !(item.comunidadId in historicos);
            return (
              <div key={item.id} role="cell" className="border-r border-b border-border px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5">
                <Sparkline
                  historico={resuelto?.puntos ?? item.registro.admision.historico}
                  escalaMaxima={item.registro.admision.escalaMaxima}
                  width={112}
                  height={34}
                />
                <div className="mt-2">
                  {tendencia ? (
                    <span
                      className={cn(
                        "tnum inline-flex items-center gap-1 text-[11.5px] font-medium",
                        tendencia.delta > 0
                          ? "text-[var(--warning)]"
                          : tendencia.delta < 0
                            ? "text-[var(--success)]"
                            : "text-muted-foreground",
                      )}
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
                  ) : (
                    <span className="text-[11.5px] text-muted-foreground">
                      {cargando
                        ? "Cargando histórico…"
                        : analisis.numericos.length === 1
                          ? "Un solo curso publicado"
                          : analisis.numericos.length > 1
                            ? "Sin cursos consecutivos en la misma escala"
                            : "Sin serie histórica suficiente"}
                    </span>
                  )}
                  {resuelto?.isSampleData && (
                    <span className="mt-1 block text-[10.5px] font-medium text-[var(--warning)]">
                      Serie de ejemplo
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          </div>
          <div role="row" className="contents">
          {/* Histórico */}
          <div role="rowheader" className="sticky left-0 z-10 border-r border-b border-border bg-[var(--surface-solid)] px-3.5 py-3 text-[11.5px] leading-snug font-medium text-[var(--ink-soft)] sm:px-4 sm:py-3.5 sm:text-[12px]">
            Histórico publicado
          </div>
          {items.map((item) => {
            const resuelto = historicoDeItem(item);
            const historico = resuelto?.puntos ?? item.registro.admision.historico ?? [];
            const cargando = !(item.comunidadId in historicos);
            const analisis = analizarHistorico(
              historico,
              item.registro.admision.escalaMaxima,
            );
            return (
              <div key={item.id} role="cell" className="border-r border-b border-border px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5">
                {historico.length > 0 ? (
                  <>
                    <ul className="space-y-1.5">
                      {analisis.puntos.map((punto) => {
                        const mostrarEscala = punto.escalaMaxima !== 10;
                        return (
                          <li
                            key={punto.curso}
                            className="flex items-center justify-between gap-3 text-[12px]"
                          >
                            <span className="text-muted-foreground">{punto.curso}</span>
                            <span className="tnum font-medium text-foreground">
                              {punto.notaCorte === null
                                ? ESTADO_PUNTO_LABEL[punto.estado]
                                : formatNotaCompacta(punto.notaCorte)}
                              {punto.notaCorte !== null && mostrarEscala && (
                                <span className="ml-0.5 text-[10.5px] font-normal text-muted-foreground">
                                  /{punto.escalaMaxima}
                                </span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {resuelto && resuelto.granularidad !== "via" && (
                      <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
                        {GRANULARIDAD_LABEL[resuelto.granularidad]}.
                      </p>
                    )}
                  </>
                ) : cargando ? (
                  <p className="text-[12px] text-muted-foreground">Cargando histórico…</p>
                ) : (
                  <p className="text-[12px] text-muted-foreground">
                    Sin datos publicados de cursos anteriores.
                  </p>
                )}
              </div>
            );
          })}
          </div>
            </>
          )}

          <div role="row" className="contents">
          {/* Fuente */}
          <div role="rowheader" className="sticky left-0 z-10 border-r border-border bg-[var(--surface-solid)] px-3.5 py-3 text-[11.5px] leading-snug font-medium text-[var(--ink-soft)] sm:px-4 sm:py-3.5 sm:text-[12px]">
            Fuente oficial
          </div>
          {items.map((item) => (
            <div key={item.id} role="cell" className="border-r border-border px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5">
              <p className="text-[12px] leading-snug font-medium text-foreground">
                {item.registro.admision.fuente.nombre}
              </p>
              <p className="tnum mt-1 text-[11.5px] text-muted-foreground">
                Fecha de la referencia:{" "}
                {formatFecha(item.registro.admision.fuente.fechaActualizacion)}
              </p>
              <a
                href={item.registro.admision.fuente.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
              >
                Ver fuente oficial
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          ))}
          </div>
        </div>
      </div>

      <p className="mt-4 flex items-start gap-2 px-1 text-[11.5px] leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        «Último corte más bajo» compara los cortes normalizados a base 10 y solo se marca cuando hay
        un único mínimo. Un corte más bajo no significa mejor centro ni mayor facilidad de
        admisión: depende de la demanda, las plazas, la vía de acceso, el cupo y el curso. La
        normalización es orientativa porque los baremos no son equivalentes. La fecha de la
        referencia corresponde al documento o a la recopilación; el curso de referencia es el
        indicado en cada columna.
      </p>
      </motion.div>
    </MotionConfig>
  );
}
