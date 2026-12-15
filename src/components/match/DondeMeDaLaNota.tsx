"use client";

import * as React from "react";
import { Info } from "lucide-react";

import { MatchResults } from "@/components/match/MatchResults";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { GRADO_CORTO, GRADO_LABEL } from "@/lib/constants";
import { formatNota } from "@/lib/format";
import { calcularMatch } from "@/lib/match";
import { ORIGEN_DESCRIPCION, ORIGEN_LABEL } from "@/lib/match-baremos";
import {
  crearParametrosBase,
  parsearNotaTexto,
  parsearParamsMatch,
  serializarParamsMatch,
  type ParametrosMatchUI,
} from "@/lib/match-params";
import { descomprimirMatch } from "@/lib/payload-match";
import { guardarPerfilNota, leerPerfilNota } from "@/lib/perfil-nota";
import { cn } from "@/lib/utils";
import { GRADOS } from "@/types/fp-base";
import type { ComunidadId, FamiliaProfesional, Grado } from "@/types/fp";
import { ORIGENES_ACADEMICOS } from "@/types/match";
import type {
  ComunidadMatchUI,
  EstadoMatch,
  OrigenAcademico,
  PayloadMatch,
} from "@/types/match";

const VALOR_TODAS = "__todas__";

export interface FamiliaOpcion {
  slug: string;
  nombre: string;
}

export interface DondeMeDaLaNotaProps {
  payload: PayloadMatch;
  comunidades: readonly ComunidadMatchUI[];
  familias: readonly FamiliaOpcion[];
}

export function DondeMeDaLaNota({ payload, comunidades, familias }: DondeMeDaLaNotaProps) {
  const comunidadesConDatos = React.useMemo(
    () => comunidades.filter((c) => c.notasPublicas).map((c) => c.id),
    [comunidades],
  );
  const familiaSlugs = React.useMemo(() => familias.map((f) => f.slug), [familias]);
  const registros = React.useMemo(() => descomprimirMatch(payload), [payload]);

  const [estado, setEstado] = React.useState<ParametrosMatchUI>(() =>
    crearParametrosBase(comunidadesConDatos),
  );
  const [hidratado, setHidratado] = React.useState(false);
  const [limite, setLimite] = React.useState(20);
  const ultimoSearchRef = React.useRef<string | null>(null);

  const aplicarSearch = React.useCallback(
    (search: string, base?: ParametrosMatchUI): ParametrosMatchUI => {
      const inicial = base ?? crearParametrosBase(comunidadesConDatos);
      const desdeUrl = parsearParamsMatch(search, { comunidadesConDatos, familiaSlugs });
      return { ...inicial, ...desdeUrl };
    },
    [comunidadesConDatos, familiaSlugs],
  );

  React.useEffect(() => {
    const search = window.location.search.replace(/^\?/, "");
    const qs = new URLSearchParams(search).toString();
    ultimoSearchRef.current = qs;
    let inicial = aplicarSearch(qs);
    const tieneParams = Object.keys(
      parsearParamsMatch(qs, { comunidadesConDatos, familiaSlugs }),
    ).length > 0;
    if (!tieneParams) {
      const perfil = leerPerfilNota();
      if (perfil) {
        inicial = {
          ...inicial,
          ...(perfil.notaTexto !== undefined ? { notaTexto: perfil.notaTexto } : {}),
          ...(perfil.origen !== undefined ? { origen: perfil.origen } : {}),
          ...(perfil.grado !== undefined ? { grado: perfil.grado } : {}),
          ...(perfil.familiaSlug !== undefined &&
          (perfil.familiaSlug === null || familiaSlugs.includes(perfil.familiaSlug))
            ? { familiaSlug: perfil.familiaSlug }
            : {}),
          ...(perfil.comunidades !== undefined ? { comunidades: perfil.comunidades } : {}),
          ...(perfil.baremos !== undefined ? { baremos: perfil.baremos } : {}),
        };
      }
    }
    // Sincronización única con la URL/localStorage tras hidratar una página estática.
    /* eslint-disable react-hooks/set-state-in-effect */
    setEstado(inicial);
    setHidratado(true);
    /* eslint-enable react-hooks/set-state-in-effect */

    const onParams = (event: Event) => {
      const siguiente = (event as CustomEvent<string>).detail ?? "";
      if (siguiente === ultimoSearchRef.current) return;
      ultimoSearchRef.current = siguiente;
      setEstado(aplicarSearch(siguiente));
      setLimite(20);
    };
    window.addEventListener("cortefp:urlparams", onParams);
    return () => window.removeEventListener("cortefp:urlparams", onParams);
  }, [aplicarSearch, comunidadesConDatos, familiaSlugs]);

  React.useEffect(() => {
    if (!hidratado || typeof window === "undefined") return;
    const qs = serializarParamsMatch(estado, { comunidadesConDatos });
    ultimoSearchRef.current = qs;
    const url = `/donde-me-da-la-nota${qs ? `?${qs}` : ""}`;
    window.history.replaceState(null, "", url);
    guardarPerfilNota({
      notaTexto: estado.notaTexto,
      origen: estado.origen,
      grado: estado.grado,
      familiaSlug: estado.familiaSlug,
      comunidades: estado.comunidades,
      baremos: estado.baremos,
    });
  }, [estado, hidratado, comunidadesConDatos]);

  const actualizar = React.useCallback((patch: Partial<ParametrosMatchUI>) => {
    setEstado((prev) => ({ ...prev, ...patch }));
    setLimite(20);
  }, []);

  const nota = parsearNotaTexto(estado.notaTexto);
  const textoNotaVacio = estado.notaTexto.trim() === "";
  const textoNotaInvalido = !textoNotaVacio && nota === null;

  const familiaSeleccionada = estado.familiaSlug
    ? familias.find((f) => f.slug === estado.familiaSlug)
    : undefined;
  const familiaNombre = (familiaSeleccionada?.nombre ?? null) as FamiliaProfesional | null;

  const escalasPorComunidad = React.useMemo(() => {
    const mapa = new Map<ComunidadId, number>();
    for (const r of registros) {
      if (r.grado !== estado.grado) continue;
      const actual = mapa.get(r.comunidadId) ?? 0;
      if (r.escalaMaxima > actual) mapa.set(r.comunidadId, r.escalaMaxima);
    }
    return mapa;
  }, [registros, estado.grado]);

  const baremosValidos = React.useMemo(() => {
    const validos: Partial<Record<ComunidadId, number>> = {};
    for (const [ccaa, valor] of Object.entries(estado.baremos)) {
      const id = ccaa as ComunidadId;
      const escala = escalasPorComunidad.get(id) ?? 0;
      if (
        escala > 10 &&
        typeof valor === "number" &&
        Number.isFinite(valor) &&
        valor >= 0 &&
        valor <= escala
      ) {
        validos[id] = valor;
      }
    }
    return validos;
  }, [estado.baremos, escalasPorComunidad]);

  const resultado = React.useMemo(() => {
    if (nota === null) return null;
    return calcularMatch(
      registros,
      {
        nota,
        origen: estado.origen,
        grado: estado.grado,
        comunidades: estado.comunidades,
        baremos: baremosValidos,
      },
      familiaNombre,
    );
  }, [
    registros,
    nota,
    estado.origen,
    estado.grado,
    estado.comunidades,
    baremosValidos,
    familiaNombre,
  ]);

  const comunidadesConBaremo = React.useMemo(
    () =>
      comunidades.filter(
        (c) =>
          estado.comunidades.includes(c.id) && (escalasPorComunidad.get(c.id) ?? 0) > 10,
      ),
    [comunidades, estado.comunidades, escalasPorComunidad],
  );

  const cambiarComunidad = (id: ComunidadId, marcada: boolean) => {
    setEstado((prev) => {
      const seleccion = new Set(prev.comunidades);
      if (marcada) seleccion.add(id);
      else seleccion.delete(id);
      return {
        ...prev,
        comunidades: comunidades.map((c) => c.id).filter((cid) => seleccion.has(cid)),
      };
    });
    setLimite(20);
  };

  const cambiarBaremo = (ccaa: ComunidadId, texto: string) => {
    setEstado((prev) => {
      const baremos = { ...prev.baremos };
      if (texto.trim() === "") {
        delete baremos[ccaa];
      } else {
        const n = Number(texto.replace(",", "."));
        if (Number.isFinite(n) && n >= 0) {
          baremos[ccaa] = Math.round(n * 100) / 100;
        }
      }
      return { ...prev, baremos };
    });
    setLimite(20);
  };

  const origenLabel = ORIGEN_LABEL[estado.origen];
  const hayBaremosInvalidos = comunidadesConBaremo.some((c) => {
    const valor = estado.baremos[c.id];
    const escala = escalasPorComunidad.get(c.id) ?? 0;
    return valor !== undefined && (valor < 0 || valor > escala);
  });

  return (
    <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-8">
      {/* Formulario */}
      <aside aria-label="Tus datos académicos" className="min-w-0">
        <form
          onSubmit={(event) => event.preventDefault()}
          className="space-y-5 rounded-[18px] border border-border bg-[var(--surface-solid)] p-4 sm:p-5 lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto lg:overscroll-contain"
        >
          <div>
            <h2 className="font-display text-[19px] leading-tight font-semibold tracking-[-0.025em] text-foreground">
              Tus datos
            </h2>
            <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
              El cálculo se hace en tu dispositivo: tu nota no se envía a ningún servidor.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="match-nota"
              className="block px-0.5 text-[12px] font-medium text-[var(--ink-soft)]"
            >
              Tu nota media (sobre 10)
            </label>
            <div className="relative">
              <Input
                id="match-nota"
                name="nota"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                placeholder="Ej. 7,8"
                value={estado.notaTexto}
                onChange={(event) => actualizar({ notaTexto: event.target.value })}
                aria-invalid={textoNotaInvalido}
                aria-describedby={textoNotaInvalido ? "match-nota-error" : undefined}
                className="h-11 rounded-xl pr-12 text-[16px] sm:text-[14px]"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] font-medium text-muted-foreground">
                / 10
              </span>
            </div>
            {textoNotaInvalido && (
              <p id="match-nota-error" role="alert" className="px-0.5 text-[12px] text-[var(--danger)]">
                Introduce un número entre 0 y 10 (por ejemplo, 7,8).
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="match-origen"
              className="block px-0.5 text-[12px] font-medium text-[var(--ink-soft)]"
            >
              Procedencia académica
            </label>
            <Select
              value={estado.origen}
              onValueChange={(valor) => actualizar({ origen: valor as OrigenAcademico })}
            >
              <SelectTrigger
                id="match-origen"
                aria-label="Procedencia académica"
                className="h-11 w-full rounded-xl bg-card px-3 text-[13.5px] font-medium"
              >
                <SelectValue placeholder="Elige tu procedencia" />
              </SelectTrigger>
              <SelectContent className="max-h-[min(320px,var(--radix-select-content-available-height))] rounded-2xl p-0">
                {ORIGENES_ACADEMICOS.map((origen) => (
                  <SelectItem key={origen} value={origen} className="py-2.5 pl-3 text-[13.5px]">
                    {ORIGEN_LABEL[origen]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="px-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
              {ORIGEN_DESCRIPCION[estado.origen]}
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="px-0.5 text-[12px] font-medium text-[var(--ink-soft)]">Grado que quieres estudiar</p>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="Grado que quieres estudiar"
              value={estado.grado}
              onValueChange={(valor) => {
                if (!valor) return;
                actualizar({ grado: valor as Grado, baremos: {} });
              }}
              className="grid w-full grid-cols-2 gap-1"
            >
              {GRADOS.map((grado) => (
                <ToggleGroupItem
                  key={grado}
                  value={grado}
                  aria-label={GRADO_LABEL[grado]}
                  className="h-10 justify-center rounded-lg px-2 text-[12px]"
                >
                  {GRADO_CORTO[grado]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="match-familia"
              className="block px-0.5 text-[12px] font-medium text-[var(--ink-soft)]"
            >
              Familia profesional
            </label>
            <Select
              value={estado.familiaSlug ?? VALOR_TODAS}
              onValueChange={(valor) =>
                actualizar({ familiaSlug: valor === VALOR_TODAS ? null : valor })
              }
            >
              <SelectTrigger
                id="match-familia"
                aria-label="Familia profesional"
                className={cn(
                  "h-11 w-full rounded-xl bg-card px-3 text-[13.5px] font-medium",
                  !estado.familiaSlug && "text-muted-foreground",
                )}
              >
                <SelectValue placeholder="Todas las familias" />
              </SelectTrigger>
              <SelectContent className="max-h-[min(340px,var(--radix-select-content-available-height))] rounded-2xl p-0">
                <SelectItem value={VALOR_TODAS} className="py-2.5 pl-3 text-[13.5px]">
                  Todas las familias
                </SelectItem>
                {familias.map((familia) => (
                  <SelectItem
                    key={familia.slug}
                    value={familia.slug}
                    className="py-2.5 pl-3 text-[13.5px]"
                  >
                    {familia.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <fieldset className="space-y-2">
            <legend className="flex w-full flex-wrap items-center justify-between gap-2 px-0.5 text-[12px] font-medium text-[var(--ink-soft)]">
              <span>Comunidades donde estudiarías</span>
              <span className="flex items-center gap-2 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => actualizar({ comunidades: [...comunidadesConDatos] })}
                  className="rounded-md px-1 py-0.5 text-[var(--accent-strong)] underline-offset-4 hover:underline"
                >
                  Todas con datos
                </button>
                <span aria-hidden="true" className="text-muted-foreground">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => actualizar({ comunidades: [] })}
                  className="rounded-md px-1 py-0.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Ninguna
                </button>
              </span>
            </legend>
            <div className="thin-scrollbar grid max-h-[248px] grid-cols-1 gap-0.5 overflow-y-auto rounded-xl border border-border p-2 min-[420px]:grid-cols-2">
              {comunidades.map((comunidad) => {
                const marcada = estado.comunidades.includes(comunidad.id);
                return (
                  <label
                    key={comunidad.id}
                    className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-[12.5px] leading-snug transition-colors hover:bg-secondary"
                  >
                    <input
                      type="checkbox"
                      name="ccaa"
                      value={comunidad.id}
                      checked={marcada}
                      onChange={(event) => cambiarComunidad(comunidad.id, event.target.checked)}
                      className="size-4 shrink-0 accent-[var(--accent-strong)]"
                    />
                    <span className="min-w-0 truncate font-medium text-foreground">
                      {comunidad.nombre}
                    </span>
                    {!comunidad.notasPublicas && (
                      <span className="ml-auto shrink-0 text-[10.5px] text-muted-foreground">
                        Sin listado
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
            <p className="tnum px-0.5 text-[11px] text-muted-foreground">
              {estado.comunidades.length === 0
                ? "Ninguna comunidad seleccionada"
                : `${estado.comunidades.length} ${
                    estado.comunidades.length === 1 ? "comunidad seleccionada" : "comunidades seleccionadas"
                  }`}
            </p>
          </fieldset>

          {comunidadesConBaremo.length > 0 && (
            <details className="rounded-xl border border-border p-3">
              <summary className="cursor-pointer text-[12.5px] leading-snug font-medium text-foreground">
                ¿Ya conoces tu puntuación de baremo? (opcional)
              </summary>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
                En estas comunidades el corte se publica en un baremo con méritos; la escala de cada
                una se indica en su campo. Si no indicas tu puntuación exacta, comparamos un rango
                honesto entre tu nota media sin méritos y el máximo del baremo.
              </p>
              <div className="mt-3 space-y-3">
                {comunidadesConBaremo.map((comunidad) => {
                  const escala = escalasPorComunidad.get(comunidad.id) ?? 0;
                  const valor = estado.baremos[comunidad.id];
                  const invalido = valor !== undefined && (valor < 0 || valor > escala);
                  return (
                    <div key={comunidad.id} className="space-y-1">
                      <label
                        htmlFor={`match-baremo-${comunidad.id}`}
                        className="block text-[11.5px] font-medium text-[var(--ink-soft)]"
                      >
                        {comunidad.nombre} (sobre {escala})
                      </label>
                      <div className="relative">
                        <Input
                          id={`match-baremo-${comunidad.id}`}
                          name={`baremo-${comunidad.id}`}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={escala}
                          step={0.01}
                          placeholder="Sin baremo exacto"
                          value={valor ?? ""}
                          onChange={(event) => cambiarBaremo(comunidad.id, event.target.value)}
                          aria-invalid={invalido}
                          className="h-10 rounded-lg pr-12 text-[16px] sm:text-[13px]"
                        />
                        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11.5px] font-medium text-muted-foreground">
                          / {escala}
                        </span>
                      </div>
                      {invalido && (
                        <p role="alert" className="text-[11px] text-[var(--danger)]">
                          Debe estar entre 0 y {escala}. Se ignorará hasta que sea válido.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              {hayBaremosInvalidos && (
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  Las puntuaciones fuera de escala no se usan: para esa comunidad se aplica el rango.
                </p>
              )}
            </details>
          )}

          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              {nota !== null
                ? `Nota ${formatNota(nota)} sobre 10. Para baremos con méritos usamos rango si no indicas tu puntuación exacta.`
                : "Introduce tu nota media sobre 10 para ver resultados."}
            </span>
          </p>
        </form>
      </aside>

      {/* Resultados */}
      <section aria-label="Resultados" className="min-w-0">
        <MatchResults
          resultado={resultado}
          nota={nota}
          textoNotaVacio={textoNotaVacio}
          textoNotaInvalido={textoNotaInvalido}
          comunidadesSeleccionadas={estado.comunidades.length}
          comunidades={comunidades}
          comunidadesSeleccionadasIds={estado.comunidades}
          grado={estado.grado}
          origenLabel={origenLabel}
          familiaNombre={familiaSeleccionada?.nombre ?? null}
          estadoFiltro={estado.estadoFiltro}
          onEstadoFiltro={(siguiente: EstadoMatch | null) => actualizar({ estadoFiltro: siguiente })}
          limite={limite}
          onMostrarMas={() => setLimite((prev) => prev + 20)}
          onLimpiarFiltroEstado={() => actualizar({ estadoFiltro: null })}
        />
      </section>
    </div>
  );
}
