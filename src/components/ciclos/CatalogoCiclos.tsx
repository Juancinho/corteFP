"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Switch } from "glisse";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FAMILIAS_META } from "@/data/familias";
import { GRADO_CORTO, GRADO_LABEL, GRADO_ORDEN } from "@/lib/constants";
import { formatEntero, pluralize } from "@/lib/format";
import { normalizarTexto } from "@/lib/fp-utils";
import { analizarConsulta, coincideDocumentoConAlias } from "@/lib/search-aliases";
import { cn } from "@/lib/utils";
import type { CicloCatalogo, FamiliaProfesional, Grado, ResumenCatalogo } from "@/types/fp";

const POR_PAGINA = 40;

type FiltroGrado = "todos" | Grado;
type FiltroFamilia = "todas" | FamiliaProfesional;

function primerNombreComunidad(nombre: string): string {
  return nombre.replace(/^Illes\s+/i, "");
}

export function CatalogoCiclos({
  ciclos,
  resumen,
  comunidadesConDatos,
}: {
  ciclos: CicloCatalogo[];
  resumen: ResumenCatalogo;
  comunidadesConDatos: number;
}) {
  const [q, setQ] = React.useState("");
  const [grado, setGrado] = React.useState<FiltroGrado>("todos");
  const [familia, setFamilia] = React.useState<FiltroFamilia>("todas");
  const [soloConNotas, setSoloConNotas] = React.useState(false);
  const [limite, setLimite] = React.useState(POR_PAGINA);
  const [urlLista, setUrlLista] = React.useState(false);
  const ultimoSearchRef = React.useRef<string | null>(null);

  const familiasDisponibles = React.useMemo(
    () => FAMILIAS_META.map((f) => f.nombre).filter((nombre) => ciclos.some((c) => c.familiaProfesional === nombre)),
    [ciclos],
  );

  const aplicarParamsUrl = React.useCallback(
    (qs: string) => {
      const params = new URLSearchParams(qs);
      const qInicial = params.get("q");
      const gradoInicial = params.get("grado");
      const familiaInicial = params.get("familia");
      setQ(qInicial ?? "");
      setGrado(
        gradoInicial && (gradoInicial === "todos" || (GRADO_ORDEN as readonly string[]).includes(gradoInicial))
          ? (gradoInicial as FiltroGrado)
          : "todos",
      );
      setFamilia(
        familiaInicial && familiasDisponibles.includes(familiaInicial as FamiliaProfesional)
          ? (familiaInicial as FiltroFamilia)
          : "todas",
      );
      setSoloConNotas(params.get("con-notas") === "1");
      setLimite(POR_PAGINA);
    },
    [familiasDisponibles],
  );

  // El catálogo es estático: lee los filtros de la URL al montar en cliente y
  // escucha cambios de query del router (p. ej. resultados del buscador global).
  React.useEffect(() => {
    const search = window.location.search.replace(/^\?/, "");
    const qs = new URLSearchParams(search).toString();
    ultimoSearchRef.current = qs;
    /* eslint-disable react-hooks/set-state-in-effect */
    if (qs) aplicarParamsUrl(qs);
    setUrlLista(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    const onParams = (event: Event) => {
      const siguiente = (event as CustomEvent<string>).detail ?? "";
      if (siguiente === ultimoSearchRef.current) return;
      ultimoSearchRef.current = siguiente;
      aplicarParamsUrl(siguiente);
    };
    window.addEventListener("cortefp:urlparams", onParams);
    return () => window.removeEventListener("cortefp:urlparams", onParams);
  }, [aplicarParamsUrl]);

  // Sincroniza los filtros del catálogo con la URL (enlaces compartibles).
  React.useEffect(() => {
    if (!urlLista || typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (grado !== "todos") params.set("grado", grado);
    if (familia !== "todas") params.set("familia", familia);
    if (soloConNotas) params.set("con-notas", "1");
    const qs = params.toString();
    ultimoSearchRef.current = qs;
    const url = `/ciclos${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", url);
  }, [urlLista, q, grado, familia, soloConNotas]);

  const analizada = React.useMemo(() => analizarConsulta(q), [q]);

  const filtrados = React.useMemo(() => {
    const filtrarTexto = analizada.usaAlias || analizada.terminos.length > 0;
    return ciclos.filter((ciclo) => {
      if (grado !== "todos" && ciclo.grado !== grado) return false;
      if (familia !== "todas" && ciclo.familiaProfesional !== familia) return false;
      if (soloConNotas && !ciclo.disponible) return false;
      if (filtrarTexto) {
        const texto = normalizarTexto(
          `${ciclo.nombre} ${ciclo.nombreCorto} ${ciclo.familiaProfesional} ${GRADO_LABEL[ciclo.grado]}`,
        );
        const tituloCiclo = analizada.usaAlias
          ? normalizarTexto(`${ciclo.nombre} ${ciclo.nombreCorto}`)
          : undefined;
        return coincideDocumentoConAlias(analizada, {
          texto,
          tituloCiclo,
          grado: ciclo.grado,
        });
      }
      return true;
    });
  }, [ciclos, analizada, grado, familia, soloConNotas]);

  const visibles = filtrados.slice(0, limite);
  const hayFiltros = Boolean(q.trim()) || grado !== "todos" || familia !== "todas" || soloConNotas;

  const limpiarFiltros = () => {
    setQ("");
    setGrado("todos");
    setFamilia("todas");
    setSoloConNotas(false);
    setLimite(POR_PAGINA);
  };

  return (
    <div id="catalogo" className="scroll-mt-28">
      {/* Resumen del catálogo */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-y border-border py-5 sm:grid-cols-4">
        {[
          { label: "Ciclos oficiales", value: resumen.total },
          { label: "Con cortes publicados", value: resumen.conNotas },
          { label: "Sin datos publicados", value: resumen.sinNotas },
          { label: "Familias profesionales", value: resumen.familias },
        ].map((item) => (
          <div key={item.label}>
            <dd className="tnum text-[28px] leading-none font-semibold tracking-[-0.035em] text-foreground">
              {formatEntero(item.value)}
            </dd>
            <dt className="mt-1.5 text-[12.5px] text-muted-foreground">{item.label}</dt>
          </div>
        ))}
      </dl>

      {/* Filtros del catálogo */}
      <div className="mt-6 flex flex-col gap-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              name="q"
              autoComplete="off"
              spellCheck={false}
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setLimite(POR_PAGINA);
              }}
              placeholder="Busca un ciclo, sigla o familia…"
              aria-label="Buscar en el catálogo oficial de ciclos"
              className="h-11 rounded-xl pr-10 pl-10 text-[14px] [&::-webkit-search-cancel-button]:hidden"
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setLimite(POR_PAGINA);
                }}
                aria-label="Limpiar búsqueda del catálogo"
                className="absolute top-1/2 right-3 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="lg:w-[270px]">
            <Select
              value={familia}
              onValueChange={(valor) => {
                setFamilia(valor as FiltroFamilia);
                setLimite(POR_PAGINA);
              }}
            >
              <SelectTrigger
                aria-label="Filtrar catálogo por familia profesional"
                className={cn(
                  "h-11 w-full rounded-xl bg-card px-3.5 text-[13.5px] font-medium",
                  familia === "todas" && "text-muted-foreground",
                )}
              >
                <SelectValue placeholder="Todas las familias" />
              </SelectTrigger>
              <SelectContent className="max-h-[min(340px,var(--radix-select-content-available-height))] rounded-2xl p-0">
                <SelectItem value="todas" className="py-2.5 pl-3.5">
                  Todas las familias
                </SelectItem>
                {familiasDisponibles.map((nombre) => (
                  <SelectItem key={nombre} value={nombre} className="py-2.5 pl-3.5">
                    {nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {analizada.interpretacion.length > 0 && (
          <p className="text-[12px] leading-snug text-muted-foreground" role="status">
            <span className="font-medium text-foreground">Interpretado como </span>
            {analizada.interpretacion
              .map((item) => `${item.alias} → ${item.etiqueta}`)
              .join(" · ")}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Filtrar catálogo por grado"
            value={grado}
            onValueChange={(valor) => {
              setGrado((valor || "todos") as FiltroGrado);
              setLimite(POR_PAGINA);
            }}
            className="flex w-fit flex-wrap gap-0.5 rounded-[10px] border-transparent bg-secondary/70 p-0.5"
          >
            <ToggleGroupItem value="todos" className="h-8 rounded-lg px-3 text-[12.5px]">
              Todos
            </ToggleGroupItem>
            {GRADO_ORDEN.map((g) => (
              <ToggleGroupItem
                key={g}
                value={g}
                aria-label={`${GRADO_LABEL[g]}: ${resumen.porGrado[g].total} ciclos`}
                className="h-8 rounded-lg px-3 text-[12.5px]"
              >
                {GRADO_CORTO[g]}
                <span className="tnum ml-0.5 text-[11px] text-muted-foreground">
                  {resumen.porGrado[g].total}
                </span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <div className="inline-flex items-center gap-2.5 text-[13px] font-medium text-foreground">
            <Switch
              aria-label="Mostrar solo ciclos con cortes publicados"
              checked={soloConNotas}
              onCheckedChange={(checked) => {
                setSoloConNotas(checked);
                setLimite(POR_PAGINA);
              }}
            />
            <span>Solo con cortes publicados</span>
          </div>
        </div>
      </div>

      {/* Contador y limpieza */}
      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="tnum text-[13.5px] font-medium text-foreground" role="status" aria-live="polite">
          {formatEntero(filtrados.length)} {filtrados.length === 1 ? "ciclo" : "ciclos"}
          <span className="font-normal text-muted-foreground">
            {" "}
            de {formatEntero(ciclos.length)} oficiales
          </span>
        </p>
        {hayFiltros && (
          <button
            type="button"
            onClick={limpiarFiltros}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-[var(--accent-strong)] transition-colors hover:bg-[color-mix(in_srgb,var(--accent-strong)_9%,transparent)]"
          >
            <RotateCcw className="size-3.5" />
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Lista del catálogo */}
      {filtrados.length === 0 ? (
        <div className="data-sheet flex flex-col items-center px-5 py-12 text-center">
          <p className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
            Ningún ciclo oficial coincide con esos filtros
          </p>
          <p className="mt-1.5 max-w-md text-[13.5px] leading-relaxed text-muted-foreground">
            Prueba con el nombre oficial o el nombre corto del ciclo, o quita algún filtro. El
            catálogo incluye los {ciclos.length} ciclos publicados por TodoFP.
          </p>
          <button type="button" onClick={limpiarFiltros} className="cta-button cta-primary mt-5">
            <RotateCcw className="size-4" />
            Limpiar filtros
          </button>
        </div>
      ) : (
        <>
          <div className="data-sheet">
            <ul className="divide-y divide-border">
              {visibles.map((ciclo) => {
                const otras = ciclo.comunidades.slice(1);
                return (
                  <li
                    key={ciclo.id}
                    className="grid gap-3 px-4 py-3.5 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-8"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[11px] leading-snug text-muted-foreground">
                        <span className="font-medium text-[var(--ink-soft)]">
                          {GRADO_LABEL[ciclo.grado]}
                        </span>{" "}
                        · {ciclo.familiaProfesional}
                        {!ciclo.disponible && (
                          <span className="font-medium text-[var(--warning)]">
                            {" "}
                            · Sin datos publicados
                          </span>
                        )}
                      </p>

                      <h2 className="mt-1 font-display text-[17px] leading-[1.22] font-semibold tracking-[-0.02em] text-foreground sm:text-[19px]">
                        {ciclo.nombreMostrar}
                      </h2>

                      <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground tabular-nums">
                        {ciclo.disponible ? (
                          <>
                            Con cortes publicados en{" "}
                            <span className="font-medium text-foreground">
                              {pluralize(ciclo.comunidades.length, "comunidad", "comunidades")}
                            </span>{" "}
                            · {pluralize(ciclo.totalCentros, "centro", "centros")} ·{" "}
                            {pluralize(ciclo.totalRegistros, "registro", "registros")}
                          </>
                        ) : (
                          <>
                            Sin datos publicados de este ciclo en las {comunidadesConDatos}{" "}
                            comunidades con datos cargados. Consulta la ficha oficial.
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-col items-start gap-1 md:items-end">
                      {ciclo.disponible && ciclo.comunidadPrincipal && ciclo.consulta ? (
                        <>
                          <Link
                            href={`/comunidades/${ciclo.comunidadPrincipal}?grado=${ciclo.grado}&q=${encodeURIComponent(ciclo.consulta)}`}
                            prefetch={false}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-[var(--accent-strong)] transition-colors hover:bg-[color-mix(in_srgb,var(--accent-strong)_8%,transparent)] md:-mr-2.5"
                          >
                            Ver cortes en{" "}
                            {primerNombreComunidad(ciclo.comunidades[0]?.nombre ?? "")}
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
                          {otras.length > 0 && (
                            <p className="max-w-[300px] px-2.5 text-[11.5px] leading-relaxed text-muted-foreground md:-mr-2.5 md:pr-0 md:text-right">
                              También en{" "}
                              {otras
                                .slice(0, 3)
                                .map((c) => primerNombreComunidad(c.nombre))
                                .join(", ")}
                              {otras.length > 3 ? ` y ${otras.length - 3} más` : ""}.
                            </p>
                          )}
                        </>
                      ) : (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                          <a
                            href={ciclo.urlTodoFp}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline"
                          >
                            Ficha oficial en TodoFP
                            <ExternalLink className="size-3.5" />
                          </a>
                          {ciclo.urlDondeEstudiar && (
                            <a
                              href={ciclo.urlDondeEstudiar}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                            >
                              Dónde estudiarlo
                              <ArrowUpRight className="size-3.5" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {filtrados.length > limite && (
            <div className="mt-4 flex items-center justify-between gap-3 px-1">
              <p className="tnum text-[12px] text-muted-foreground">
                Mostrando {formatEntero(visibles.length)} de {formatEntero(filtrados.length)}
              </p>
              <button
                type="button"
                onClick={() => setLimite((prev) => prev + POR_PAGINA)}
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-transparent px-4 text-[12.5px] font-medium text-foreground transition-colors hover:bg-secondary",
                )}
              >
                Mostrar más ciclos
                <ChevronDown className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
