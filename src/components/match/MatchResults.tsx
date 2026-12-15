"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Info, RotateCcw } from "lucide-react";

import {
  ESTADO_LABEL,
  GRADO_LABEL,
  MODALIDAD_LABEL,
  TITULARIDAD_LABEL,
  TURNO_LABEL,
} from "@/lib/constants";
import { formatEntero, formatNota, formatNotaCompacta } from "@/lib/format";
import {
  ESTADO_MATCH_DESCRIPCION,
  ESTADO_MATCH_LABEL,
} from "@/lib/match";
import { cn } from "@/lib/utils";
import type {
  ComunidadMatchUI,
  EstadoMatch,
  GrupoCicloMatch,
  OpcionCentroMatch,
  ResultadoMatch,
} from "@/types/match";

const CLASE_ESTADO: Record<EstadoMatch, string> = {
  verde: "text-[var(--success)]",
  naranja: "text-[var(--warning)]",
  rojo: "text-[var(--danger)]",
  vacantes: "text-[var(--info)]",
  sin_comparar: "text-muted-foreground",
};

const ORDEN_SECCIONES: readonly EstadoMatch[] = ["verde", "vacantes", "naranja", "rojo", "sin_comparar"];

function PuntoEstado({ estado, className }: { estado: EstadoMatch; className?: string }) {
  return (
    <span
      className={cn("size-1.5 shrink-0 rounded-full bg-current", CLASE_ESTADO[estado], className)}
      aria-hidden="true"
    />
  );
}

function EtiquetaEstado({ estado, className }: { estado: EstadoMatch; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[11.5px] leading-snug font-medium",
        CLASE_ESTADO[estado],
        className,
      )}
    >
      <PuntoEstado estado={estado} />
      {ESTADO_MATCH_LABEL[estado]}
    </span>
  );
}

function rangoCorte(grupo: GrupoCicloMatch): { texto: string; escala: string | null } | null {
  if (grupo.escalaMaxima === null || grupo.corteMin === null || grupo.corteMax === null) return null;
  const texto =
    grupo.corteMin === grupo.corteMax
      ? formatNota(grupo.corteMin)
      : `${formatNota(grupo.corteMin)}–${formatNota(grupo.corteMax)}`;
  return { texto, escala: `/${grupo.escalaMaxima}` };
}

function FilaOpcion({
  opcion,
  mostrarEscala,
}: {
  opcion: OpcionCentroMatch;
  mostrarEscala: boolean;
}) {
  const { registro, evaluacion } = opcion;
  const tieneCorte = registro.estado === "con_corte" && registro.notaCorte !== null;
  return (
    <li className="px-3.5 py-3 sm:px-4">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] leading-snug font-medium text-foreground">
            {registro.centroNombre}
          </p>
          <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
            {registro.localidad}, {registro.provincia} · {TITULARIDAD_LABEL[registro.titularidad]} ·{" "}
            {MODALIDAD_LABEL[registro.modalidad]} · {TURNO_LABEL[registro.turno]}
          </p>
          <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
            Vía: <span className="font-medium text-[var(--ink-soft)]">{registro.viaAcceso}</span> ·
            Curso {registro.curso}
            {registro.adjudicacion.toLowerCase() !== "adjudicación publicada"
              ? ` · ${registro.adjudicacion}`
              : ""}
          </p>
        </div>
        <div className="shrink-0 text-right">
          {tieneCorte ? (
            <p className="tnum text-[18px] leading-none font-semibold tracking-[-0.03em] text-foreground">
              {formatNota(registro.notaCorte)}
              {mostrarEscala && (
                <span className="ml-0.5 text-[10.5px] font-medium text-muted-foreground">
                  /{registro.escalaMaxima}
                </span>
              )}
            </p>
          ) : (
            <p className="text-[11.5px] leading-snug font-medium text-muted-foreground">
              {ESTADO_LABEL[registro.estado]}
            </p>
          )}
          <p className={cn("mt-1 text-[11px] leading-snug font-medium", CLASE_ESTADO[evaluacion.estado])}>
            {evaluacion.etiqueta}
          </p>
        </div>
      </div>
      <p
        className={cn(
          "mt-1.5 text-[11.5px] leading-relaxed",
          evaluacion.estado === "sin_comparar" ? "text-muted-foreground" : CLASE_ESTADO[evaluacion.estado],
        )}
      >
        {evaluacion.detalle}
      </p>
    </li>
  );
}

function GrupoFila({
  grupo,
  abierto,
  onToggle,
  comunidadesPorId,
}: {
  grupo: GrupoCicloMatch;
  abierto: boolean;
  onToggle: () => void;
  comunidadesPorId: Map<string, ComunidadMatchUI>;
}) {
  const panelId = `match-panel-${grupo.key.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const comunidad = comunidadesPorId.get(grupo.comunidadId);
  const rango = rangoCorte(grupo);
  const opcionesVisibles = abierto ? grupo.opciones.slice(0, 12) : [];
  const hayRango =
    grupo.estado !== "sin_comparar" &&
    grupo.opciones.some((opcion) => opcion.evaluacion.modo === "rango");
  const hayExacto = grupo.opciones.some((opcion) => opcion.evaluacion.modo === "exacto");

  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={abierto}
        aria-controls={panelId}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3.5 py-3.5 text-left transition-colors outline-none hover:bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:px-4"
      >
        <span className="min-w-0">
          <span className="block truncate text-[11px] leading-snug text-muted-foreground">
            <span className="font-medium text-[var(--ink-soft)]">{GRADO_LABEL[grupo.grado]}</span> ·{" "}
            {grupo.familiaProfesional}
            {comunidad ? ` · ${comunidad.nombre}` : ""}
          </span>
          <span className="mt-0.5 block font-display text-[16.5px] leading-snug font-semibold tracking-[-0.02em] text-foreground sm:text-[17.5px]">
            {grupo.cicloNombre}
          </span>
          <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">
            {grupo.totalCentros} {grupo.totalCentros === 1 ? "centro" : "centros"}
            {grupo.opciones.length > 1
              ? ` · ${grupo.opciones.length} ${grupo.opciones.length === 1 ? "opción" : "opciones"} de vía o turno`
              : ""}
          </span>
        </span>

        <span className="text-right">
          {rango ? (
            <span className="tnum block text-[15px] leading-none font-semibold tracking-[-0.02em] text-foreground sm:text-[16px]">
              {rango.texto}
              <span className="ml-0.5 text-[10.5px] font-medium text-muted-foreground">
                {rango.escala}
              </span>
            </span>
          ) : (
            <span className="block text-[12px] text-muted-foreground">Sin corte numérico</span>
          )}
          <EtiquetaEstado estado={grupo.estado} className="mt-1 justify-end" />
        </span>

        <ChevronDown
          className={cn(
            "hidden size-4 shrink-0 text-muted-foreground transition-transform duration-150 sm:block",
            abierto && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>

      {abierto && (
        <div id={panelId} className="border-t border-border bg-[var(--surface-soft)]">
          {grupo.estado === "sin_comparar" && grupo.evaluacion.motivo === "via_pendiente" && (
            <p className="flex items-start gap-2 border-b border-border px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground sm:px-4">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>{grupo.evaluacion.detalle}</span>
            </p>
          )}
          {(hayRango || hayExacto) && (
            <p className="border-b border-border px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground sm:px-4">
              {hayRango && (
                <>
                  Baremo de {comunidad?.nombre ?? "la comunidad"}: sin tu puntuación exacta
                  comparamos un rango entre tu nota media sin méritos y el máximo del baremo. Puedes
                  introducir tu puntuación exacta arriba para afinar.
                </>
              )}
              {hayRango && hayExacto ? " " : null}
              {hayExacto && <>Se usa la puntuación de baremo que has indicado.</>}
            </p>
          )}
          <ul className="divide-y divide-border">
            {opcionesVisibles.map((opcion, index) => (
              <FilaOpcion
                key={`${opcion.registro.centroCodigo}|${opcion.registro.viaAcceso}|${opcion.registro.modalidad}|${opcion.registro.turno}|${index}`}
                opcion={opcion}
                mostrarEscala={opcion.registro.escalaMaxima !== 10}
              />
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3.5 py-2.5 text-[12px] sm:px-4">
            {grupo.opciones.length > 12 ? (
              <span className="text-muted-foreground">
                Mostrando 12 de {grupo.opciones.length} opciones.
              </span>
            ) : (
              <span />
            )}
            <Link
              href={`/comunidades/${grupo.comunidadId}?grado=${grupo.grado}&q=${encodeURIComponent(grupo.cicloNombre)}`}
              prefetch={false}
              className="inline-flex min-h-9 items-center gap-1.5 font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
            >
              Ver en {comunidad?.nombre ?? "la comunidad"}
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}

export interface MatchResultsProps {
  resultado: ResultadoMatch | null;
  nota: number | null;
  textoNotaVacio: boolean;
  textoNotaInvalido: boolean;
  comunidadesSeleccionadas: number;
  comunidades: readonly ComunidadMatchUI[];
  comunidadesSeleccionadasIds: readonly string[];
  grado: GrupoCicloMatch["grado"];
  origenLabel: string;
  familiaNombre: string | null;
  estadoFiltro: EstadoMatch | null;
  onEstadoFiltro: (estado: EstadoMatch | null) => void;
  limite: number;
  onMostrarMas: () => void;
  onLimpiarFiltroEstado: () => void;
}

export function MatchResults({
  resultado,
  nota,
  textoNotaVacio,
  textoNotaInvalido,
  comunidadesSeleccionadas,
  comunidades,
  comunidadesSeleccionadasIds,
  grado,
  origenLabel,
  familiaNombre,
  estadoFiltro,
  onEstadoFiltro,
  limite,
  onMostrarMas,
  onLimpiarFiltroEstado,
}: MatchResultsProps) {
  const [abiertos, setAbiertos] = React.useState<Set<string>>(() => new Set());
  const [limitePendientes, setLimitePendientes] = React.useState(8);

  const comunidadesPorId = React.useMemo(
    () => new Map(comunidades.map((c) => [c.id, c])),
    [comunidades],
  );
  const comunidadesSinDatos = React.useMemo(
    () =>
      comunidades.filter(
        (c) => comunidadesSeleccionadasIds.includes(c.id) && !c.notasPublicas,
      ),
    [comunidades, comunidadesSeleccionadasIds],
  );

  const toggleGrupo = (key: string) => {
    setAbiertos((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(key)) siguiente.delete(key);
      else siguiente.add(key);
      return siguiente;
    });
  };

  React.useEffect(() => {
    // Al cambiar los filtros se colapsan los grupos abiertos y se reinicia el límite de pendientes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAbiertos(new Set());
    setLimitePendientes(8);
  }, [resultado, estadoFiltro]);

  if (textoNotaVacio) {
    return (
      <div className="panel flex flex-col items-center px-5 py-12 text-center sm:px-8 sm:py-14">
        <div className="flex size-11 items-center justify-center rounded-full border border-border text-muted-foreground">
          <Info className="size-4" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.02em] text-foreground">
          Escribe tu nota para empezar
        </h2>
        <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted-foreground">
          Introduce tu nota media sobre 10, tu procedencia y el grado que buscas. Te mostraremos
          ciclos y centros ordenados según si superas el último corte, estás cerca o quedas por
          debajo, respetando el baremo y la vía de cada comunidad.
        </p>
        <ul className="mt-5 grid gap-2 text-left text-[12px] leading-relaxed text-muted-foreground sm:grid-cols-2">
          <li className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-[var(--success)]" aria-hidden="true" />
            Verde: superas el corte con margen
          </li>
          <li className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-[var(--info)]" aria-hidden="true" />
            Azul: hubo plazas vacantes
          </li>
          <li className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-[var(--warning)]" aria-hidden="true" />
            Naranja: cerca o depende de tus méritos
          </li>
          <li className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-[var(--danger)]" aria-hidden="true" />
            Rojo: el corte queda por encima
          </li>
        </ul>
      </div>
    );
  }

  if (textoNotaInvalido) {
    return (
      <div className="panel px-5 py-8 text-center sm:px-8">
        <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
          Revisa tu nota media
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          Debe ser un número entre 0 y 10. Puedes usar coma o punto decimal (por ejemplo, 7,8).
        </p>
      </div>
    );
  }

  if (comunidadesSeleccionadas === 0) {
    return (
      <div className="panel px-5 py-8 text-center sm:px-8">
        <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
          Elige al menos una comunidad
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          Marca en el formulario las comunidades donde estudiarías para ver tus opciones.
        </p>
      </div>
    );
  }

  if (!resultado || nota === null) return null;

  const visibles = estadoFiltro
    ? resultado.comparables.filter((g) => g.estado === estadoFiltro)
    : resultado.comparables;
  const visiblesRecortados = visibles.slice(0, limite);
  const hayMas = visibles.length > limite;
  const conteo = resultado.conteo;
  const totalColoreados = conteo.verde + conteo.vacantes + conteo.naranja + conteo.rojo;
  const pendientes = resultado.pendientes;
  const pendientesVisibles = pendientes.slice(0, limitePendientes);

  const chips: { estado: EstadoMatch | null; label: string; count: number }[] = [
    { estado: null, label: "Todos", count: totalColoreados + conteo.sin_comparar },
    { estado: "verde", label: ESTADO_MATCH_LABEL.verde, count: conteo.verde },
    { estado: "vacantes", label: ESTADO_MATCH_LABEL.vacantes, count: conteo.vacantes },
    { estado: "naranja", label: ESTADO_MATCH_LABEL.naranja, count: conteo.naranja },
    { estado: "rojo", label: ESTADO_MATCH_LABEL.rojo, count: conteo.rojo },
  ];

  const secciones = ORDEN_SECCIONES.map((estado) => ({
    estado,
    grupos: visiblesRecortados.filter((g) => g.estado === estado),
    total: visibles.filter((g) => g.estado === estado).length,
  })).filter((s) => s.grupos.length > 0);

  return (
    <div className="space-y-4">
      <div role="status" aria-live="polite" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="font-display text-[22px] leading-tight font-semibold tracking-[-0.03em] text-foreground sm:text-[25px]">
            {totalColoreados === 0 && conteo.sin_comparar === 0
              ? "Sin ciclos comparables con estos filtros"
              : `${formatEntero(totalColoreados + conteo.sin_comparar)} ${
                  totalColoreados + conteo.sin_comparar === 1 ? "ciclo" : "ciclos"
                } para tu perfil`}
          </h2>
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Con tu nota {formatNotaCompacta(nota)} / 10 · {GRADO_LABEL[grado]} · {origenLabel}
            {familiaNombre ? ` · ${familiaNombre}` : " · Todas las familias"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar resultados por situación">
          {chips.map((chip) => {
            const activo = estadoFiltro === chip.estado;
            const deshabilitado = chip.estado !== null && chip.count === 0;
            return (
              <button
                key={chip.label}
                type="button"
                aria-pressed={activo}
                disabled={deshabilitado}
                onClick={() => onEstadoFiltro(activo ? null : chip.estado)}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-35",
                  activo
                    ? "border-transparent bg-[var(--accent-strong)] text-white dark:text-neutral-950"
                    : "border-border bg-[var(--surface-solid)] text-[var(--ink-soft)] hover:bg-secondary hover:text-foreground",
                )}
              >
                {chip.estado && (
                  <span
                    className={cn(
                      "size-1.5 rounded-full bg-current",
                      activo ? "" : CLASE_ESTADO[chip.estado],
                    )}
                    aria-hidden="true"
                  />
                )}
                {chip.label}
                <span className="tnum opacity-75">{formatEntero(chip.count)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="flex items-start gap-2 border-y border-border py-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span>
          Los cortes son los últimos publicados en cada comunidad y pueden cambiar de curso a curso.
          Superar el corte el curso pasado no garantiza plaza: es una orientación, no una promesa de
          admisión. La información vinculante está en las bases oficiales.
        </span>
      </p>

      {secciones.map(({ estado, grupos, total }) => (
        <section key={estado} aria-labelledby={`match-seccion-${estado}`} className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div className="flex items-center gap-2">
              <PuntoEstado estado={estado} />
              <h3
                id={`match-seccion-${estado}`}
                className={cn(
                  "text-[14px] leading-snug font-semibold tracking-[-0.01em]",
                  CLASE_ESTADO[estado],
                )}
              >
                {ESTADO_MATCH_LABEL[estado]}
                <span className="tnum ml-1.5 font-medium text-muted-foreground">
                  {formatEntero(total)}
                </span>
              </h3>
            </div>
            <p className="max-w-[560px] text-[11.5px] leading-relaxed text-muted-foreground">
              {ESTADO_MATCH_DESCRIPCION[estado]}
            </p>
          </div>
          <ul className="data-sheet">
            {grupos.map((grupo) => (
              <GrupoFila
                key={grupo.key}
                grupo={grupo}
                abierto={abiertos.has(grupo.key)}
                onToggle={() => toggleGrupo(grupo.key)}
                comunidadesPorId={comunidadesPorId}
              />
            ))}
          </ul>
        </section>
      ))}

      {visibles.length === 0 && (
        <div className="panel px-5 py-8 text-center sm:px-8">
          <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-foreground">
            {estadoFiltro
              ? `No hay ciclos en «${ESTADO_MATCH_LABEL[estadoFiltro]}»`
              : "No hay ciclos comparables con tu vía en las comunidades elegidas"}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted-foreground">
            {estadoFiltro
              ? "Prueba a quitar el filtro de situación o a ampliar las comunidades o la familia."
              : pendientes.length > 0
                ? "En algunas comunidades los datos publican cupos codificados cuya equivalencia con tu procedencia no está verificada. Los mostramos aparte, sin colorear, más abajo."
                : "Prueba con otra procedencia, otro grado, otra familia o amplía las comunidades. Solo mostramos cortes publicados en los datos cargados."}
          </p>
          {estadoFiltro && (
            <button
              type="button"
              onClick={onLimpiarFiltroEstado}
              className="cta-button cta-ghost mt-4"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Ver todos los estados
            </button>
          )}
        </div>
      )}

      {hayMas && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="tnum text-[12px] text-muted-foreground">
            Mostrando {formatEntero(visiblesRecortados.length)} de {formatEntero(visibles.length)} ciclos
          </p>
          <button type="button" onClick={onMostrarMas} className="cta-button cta-ghost">
            Mostrar más ciclos
          </button>
        </div>
      )}

      {comunidadesSinDatos.length > 0 && (
        <section
          aria-labelledby="match-sin-datos"
          className="rounded-[14px] border border-border bg-[var(--surface-soft)] px-4 py-3.5 text-[12px] leading-relaxed text-muted-foreground sm:px-5"
        >
          <h3 id="match-sin-datos" className="text-[13px] font-semibold text-foreground">
            Comunidades seleccionadas sin listado público de notas
          </h3>
          <ul className="mt-2 space-y-2">
            {comunidadesSinDatos.map((comunidad) => (
              <li key={comunidad.id}>
                <span className="font-medium text-foreground">{comunidad.nombre}:</span>{" "}
                {comunidad.motivoSinNotas ??
                  "No publica un listado abierto de notas de corte por ciclo."}{" "}
                <a
                  href={comunidad.portalAdmision.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
                >
                  {comunidad.portalAdmision.nombre}
                  <ArrowUpRight className="size-3 w-3" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pendientes.length > 0 && (
        <section aria-labelledby="match-pendientes" className="space-y-2.5 pt-2">
          <div className="border-t border-border pt-4">
            <h3
              id="match-pendientes"
              className="font-display text-[18px] leading-tight font-semibold tracking-[-0.02em] text-foreground"
            >
              Cupos sin equivalencia verificada
            </h3>
            <p className="mt-1 max-w-[720px] text-[12px] leading-relaxed text-muted-foreground">
              Estas comunidades publican cupos codificados (por ejemplo, «Cupo A» o «Cupo 1A») cuya
              equivalencia con tu procedencia no podemos verificar con los datos actuales.{" "}
              <strong className="font-medium text-foreground">No los comparamos con tu nota</strong>{" "}
              para no mezclar vías distintas: puedes ver sus cortes y consultar en las bases
              oficiales cuál te corresponde.
            </p>
          </div>
          <ul className="data-sheet opacity-90">
            {pendientesVisibles.map((grupo) => (
              <GrupoFila
                key={grupo.key}
                grupo={grupo}
                abierto={abiertos.has(grupo.key)}
                onToggle={() => toggleGrupo(grupo.key)}
                comunidadesPorId={comunidadesPorId}
              />
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="tnum text-[12px] text-muted-foreground">
              Mostrando {formatEntero(pendientesVisibles.length)} de {formatEntero(pendientes.length)} ciclos
              en cupos pendientes
            </p>
            {pendientes.length > limitePendientes && (
              <button
                type="button"
                onClick={() => setLimitePendientes((prev) => prev + 8)}
                className="cta-button cta-ghost"
              >
                Mostrar más cupos
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
