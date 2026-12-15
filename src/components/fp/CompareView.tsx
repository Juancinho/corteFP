"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MotionConfig, motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  GitCompareArrows,
  Info,
  MapPin,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";

import { EstadoBadge, TitularidadTexto } from "@/components/fp/Badges";
import { Sparkline } from "@/components/fp/Sparkline";
import { useCompare } from "@/components/providers/CompareProvider";
import { useSearch } from "@/components/search/GlobalSearch";
import { Skeleton } from "@/components/ui/skeleton";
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
import { cn } from "@/lib/utils";
import type { ComunidadId, DatasetHistorico } from "@/types/fp";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 30 };

export function CompareView() {
  const { items, hydrated, removeItem, clear, undo, notice } = useCompare();
  const { openSearch } = useSearch();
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

  if (items.length === 0) {
    return (
      <div className="panel flex flex-col items-center px-5 py-14 text-center sm:px-10 sm:py-16">
        <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
          <GitCompareArrows className="size-5" />
        </div>
        <h2 className="mt-4 text-[22px] font-semibold tracking-[-0.025em] text-foreground">
          Tu comparador está vacío
        </h2>
        <p className="mt-2 max-w-[460px] text-[13.5px] leading-relaxed text-muted-foreground">
          Añade hasta 4 ciclos y centros desde cualquier tabla de resultados. Los guardamos en este
          dispositivo para que puedas compararlos cuando quieras.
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
      {/* Barra de acciones */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <span className="tnum font-bold text-foreground">
            {items.length} de 4
          </span>
          <span>opciones seleccionadas</span>
        </div>
        <div className="flex items-center gap-1">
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
          {/* Nota de corte */}
          <div role="rowheader" className="sticky left-0 z-10 border-r border-b border-border bg-[var(--surface-solid)] px-3.5 py-3 text-[11.5px] leading-snug font-medium text-[var(--ink-soft)] sm:px-4 sm:py-3.5 sm:text-[12px]">
            Nota de corte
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
                        Corte más bajo
                      </span>
                    )
                  ) : (
                    <EstadoBadge estado={a.estado} />
                  )}
                </div>
                {tieneCorte && a.escalaMaxima !== 10 && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    Equivale a {formatNota((a.notaCorte as number) * 10 / a.escalaMaxima)} sobre 10.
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
            Vía de acceso y curso
          </div>
          {items.map((item) => {
            const excepcion = esAdjudicacionExcepcion(item.registro.admision.adjudicacion);
            return (
              <div key={item.id} role="cell" className="border-r border-b border-border px-3.5 py-3 last:border-r-0 sm:px-4 sm:py-3.5">
                <p className="text-[12.5px] font-medium text-foreground">
                  {item.registro.admision.viaAcceso}
                </p>
                <p className="tnum mt-1 text-[11.5px] text-muted-foreground">
                  Curso {item.registro.admision.curso}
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
                  <p className="text-[12px] text-muted-foreground">Sin cursos anteriores publicados.</p>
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
                Actualizado el {formatFecha(item.registro.admision.fuente.fechaActualizacion)}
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
        «Corte más bajo» compara las notas normalizadas a base 10 y solo se marca cuando hay un único
        mínimo. Un corte más bajo no significa mejor centro: depende de la demanda, las plazas y la
        vía de acceso de cada curso.
      </p>
      </motion.div>
    </MotionConfig>
  );
}
