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
import {
  GRADO_CORTO,
  GRADO_LABEL,
  GRADO_ORDEN,
  MODALIDAD_LABEL,
  TURNO_LABEL,
} from "@/lib/constants";
import { formatEntero, pluralize } from "@/lib/format";
import { normalizarTexto } from "@/lib/fp-utils";
import { analizarConsulta, coincideDocumentoConAlias } from "@/lib/search-aliases";
import { cn } from "@/lib/utils";
import type {
  CicloCatalogo,
  ComunidadId,
  FamiliaProfesional,
  Grado,
  Modalidad,
  OpcionesFiltrosCatalogo,
  ResumenCatalogo,
  Turno,
} from "@/types/fp";

const POR_PAGINA = 40;
const VALOR_TODAS = "__todas__";

type FiltroGrado = "todos" | Grado;
type FiltroFamilia = "todas" | FamiliaProfesional;
type FiltroComunidad = "todas" | ComunidadId;

function primerNombreComunidad(nombre: string): string {
  return nombre.replace(/^Illes\s+/i, "");
}

function FiltroSelect({
  label,
  value,
  onChange,
  placeholder,
  options,
  disabled = false,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <Select
      value={value ?? VALOR_TODAS}
      onValueChange={(siguiente) => onChange(siguiente === VALOR_TODAS ? null : siguiente)}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={label}
        className={cn(
          "h-11 w-full rounded-xl bg-card px-3.5 text-[13.5px] font-medium",
          !value && "text-muted-foreground",
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-[min(340px,var(--radix-select-content-available-height))] rounded-2xl p-0">
        <SelectItem value={VALOR_TODAS} className="py-2.5 pl-3.5">
          {placeholder}
        </SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} className="py-2.5 pl-3.5">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CatalogoCiclos({
  ciclos,
  opcionesFiltros,
  resumen,
  comunidadesConDatos,
}: {
  ciclos: CicloCatalogo[];
  opcionesFiltros: OpcionesFiltrosCatalogo;
  resumen: ResumenCatalogo;
  comunidadesConDatos: number;
}) {
  const [q, setQ] = React.useState("");
  const [grado, setGrado] = React.useState<FiltroGrado>("todos");
  const [familia, setFamilia] = React.useState<FiltroFamilia>("todas");
  const [comunidad, setComunidad] = React.useState<FiltroComunidad>("todas");
  const [provincia, setProvincia] = React.useState<string | null>(null);
  const [localidad, setLocalidad] = React.useState<string | null>(null);
  const [modalidad, setModalidad] = React.useState<Modalidad | null>(null);
  const [turno, setTurno] = React.useState<Turno | null>(null);
  const [viaAcceso, setViaAcceso] = React.useState<string | null>(null);
  const [soloConNotas, setSoloConNotas] = React.useState(false);
  const [limite, setLimite] = React.useState(POR_PAGINA);
  const [urlLista, setUrlLista] = React.useState(false);
  const ultimoSearchRef = React.useRef<string | null>(null);

  const familiasDisponibles = React.useMemo(
    () =>
      FAMILIAS_META.map((f) => f.nombre).filter((nombre) =>
        ciclos.some((c) => c.familiaProfesional === nombre),
      ),
    [ciclos],
  );

  const provinciasDisponibles = React.useMemo(
    () =>
      opcionesFiltros.provincias
        .filter((p) => comunidad === "todas" || p.comunidadId === comunidad)
        .map((p) => p.nombre)
        .filter((nombre, indice, lista) => lista.indexOf(nombre) === indice),
    [opcionesFiltros, comunidad],
  );

  const localidadesDisponibles = React.useMemo(() => {
    if (!provincia) return [];
    return opcionesFiltros.localidades
      .filter(
        (l) =>
          l.provincia === provincia &&
          (comunidad === "todas" || l.comunidadId === comunidad),
      )
      .map((l) => l.nombre)
      .filter((nombre, indice, lista) => lista.indexOf(nombre) === indice)
      .sort((a, b) => a.localeCompare(b, "es"));
  }, [opcionesFiltros, provincia, comunidad]);

  const aplicarParamsUrl = React.useCallback(
    (qs: string) => {
      const params = new URLSearchParams(qs);
      const qInicial = params.get("q");
      const gradoInicial = params.get("grado");
      const familiaInicial = params.get("familia");
      const comunidadInicial = params.get("comunidad");
      const provinciaInicial = params.get("provincia");
      const localidadInicial = params.get("localidad");
      const modalidadInicial = params.get("modalidad");
      const turnoInicial = params.get("turno");
      const viaInicial = params.get("via");

      const comunidadValida: FiltroComunidad =
        comunidadInicial &&
        opcionesFiltros.comunidades.some((c) => c.id === comunidadInicial)
          ? (comunidadInicial as ComunidadId)
          : "todas";
      const provinciaValida =
        provinciaInicial &&
        opcionesFiltros.provincias.some(
          (p) =>
            p.nombre === provinciaInicial &&
            (comunidadValida === "todas" || p.comunidadId === comunidadValida),
        )
          ? provinciaInicial
          : null;
      const localidadValida =
        provinciaValida &&
        localidadInicial &&
        opcionesFiltros.localidades.some(
          (l) =>
            l.nombre === localidadInicial &&
            l.provincia === provinciaValida &&
            (comunidadValida === "todas" || l.comunidadId === comunidadValida),
        )
          ? localidadInicial
          : null;
      const modalidadValida =
        modalidadInicial &&
        (opcionesFiltros.modalidades as readonly string[]).includes(modalidadInicial)
          ? (modalidadInicial as Modalidad)
          : null;
      const turnoValida =
        turnoInicial && (opcionesFiltros.turnos as readonly string[]).includes(turnoInicial)
          ? (turnoInicial as Turno)
          : null;
      const viaValida =
        viaInicial && opcionesFiltros.viasAcceso.includes(viaInicial) ? viaInicial : null;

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
      setComunidad(comunidadValida);
      setProvincia(provinciaValida);
      setLocalidad(localidadValida);
      setModalidad(modalidadValida);
      setTurno(turnoValida);
      setViaAcceso(viaValida);
      setSoloConNotas(params.get("con-notas") === "1");
      setLimite(POR_PAGINA);
    },
    [familiasDisponibles, opcionesFiltros],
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
    if (comunidad !== "todas") params.set("comunidad", comunidad);
    if (provincia) params.set("provincia", provincia);
    if (localidad) params.set("localidad", localidad);
    if (modalidad) params.set("modalidad", modalidad);
    if (turno) params.set("turno", turno);
    if (viaAcceso) params.set("via", viaAcceso);
    if (soloConNotas) params.set("con-notas", "1");
    const qs = params.toString();
    ultimoSearchRef.current = qs;
    const url = `/ciclos${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", url);
  }, [
    urlLista,
    q,
    grado,
    familia,
    comunidad,
    provincia,
    localidad,
    modalidad,
    turno,
    viaAcceso,
    soloConNotas,
  ]);

  const analizada = React.useMemo(() => analizarConsulta(q), [q]);

  const textosCiclo = React.useMemo(() => {
    const mapa = new Map<string, string>();
    for (const ciclo of ciclos) {
      mapa.set(
        ciclo.id,
        normalizarTexto(
          [
            ciclo.nombre,
            ciclo.nombreCorto,
            ciclo.familiaProfesional,
            GRADO_LABEL[ciclo.grado],
            ...ciclo.comunidades.map((c) => c.nombre),
            ...ciclo.provinciasIdx.map((i) => opcionesFiltros.provincias[i]?.nombre ?? ""),
            ...ciclo.localidadesIdx.map((i) => opcionesFiltros.localidades[i]?.nombre ?? ""),
          ].join(" "),
        ),
      );
    }
    return mapa;
  }, [ciclos, opcionesFiltros]);

  const filtrados = React.useMemo(() => {
    const filtrarTexto = analizada.usaAlias || analizada.terminos.length > 0;
    const provinciaSel = provincia
      ? opcionesFiltros.provincias.find(
          (p) =>
            p.nombre === provincia &&
            (comunidad === "todas" || p.comunidadId === comunidad),
        )
      : undefined;
    const localidadSel = localidad
      ? opcionesFiltros.localidades.find(
          (l) =>
            l.nombre === localidad &&
            l.provincia === provincia &&
            (comunidad === "todas" || l.comunidadId === comunidad),
        )
      : undefined;

    return ciclos.filter((ciclo) => {
      if (grado !== "todos" && ciclo.grado !== grado) return false;
      if (familia !== "todas" && ciclo.familiaProfesional !== familia) return false;
      if (soloConNotas && !ciclo.disponible) return false;
      if (comunidad !== "todas" && !ciclo.comunidades.some((c) => c.id === comunidad)) {
        return false;
      }
      if (provincia && provinciaSel) {
        const tieneProvincia = ciclo.provinciasIdx.some((i) => {
          const p = opcionesFiltros.provincias[i];
          return p?.nombre === provinciaSel.nombre && p.comunidadId === provinciaSel.comunidadId;
        });
        if (!tieneProvincia) return false;
      }
      if (localidad && localidadSel) {
        const tieneLocalidad = ciclo.localidadesIdx.some((i) => {
          const l = opcionesFiltros.localidades[i];
          return (
            l?.nombre === localidadSel.nombre &&
            l.provincia === localidadSel.provincia &&
            l.comunidadId === localidadSel.comunidadId
          );
        });
        if (!tieneLocalidad) return false;
      }
      if (modalidad && !ciclo.modalidades.includes(modalidad)) return false;
      if (turno && !ciclo.turnos.includes(turno)) return false;
      if (viaAcceso && !ciclo.viasAcceso.includes(viaAcceso)) return false;
      if (filtrarTexto) {
        const texto = textosCiclo.get(ciclo.id) ?? "";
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
  }, [
    ciclos,
    textosCiclo,
    analizada,
    grado,
    familia,
    soloConNotas,
    comunidad,
    provincia,
    localidad,
    modalidad,
    turno,
    viaAcceso,
    opcionesFiltros,
  ]);

  const visibles = filtrados.slice(0, limite);
  const hayFiltros =
    Boolean(q.trim()) ||
    grado !== "todos" ||
    familia !== "todas" ||
    comunidad !== "todas" ||
    Boolean(provincia) ||
    Boolean(localidad) ||
    Boolean(modalidad) ||
    Boolean(turno) ||
    Boolean(viaAcceso) ||
    soloConNotas;

  const limpiarFiltros = () => {
    setQ("");
    setGrado("todos");
    setFamilia("todas");
    setComunidad("todas");
    setProvincia(null);
    setLocalidad(null);
    setModalidad(null);
    setTurno(null);
    setViaAcceso(null);
    setSoloConNotas(false);
    setLimite(POR_PAGINA);
  };

  const cambiarComunidad = (valor: string | null) => {
    const siguiente: FiltroComunidad = (valor as FiltroComunidad | null) ?? "todas";
    setComunidad(siguiente);
    if (
      provincia &&
      !opcionesFiltros.provincias.some(
        (p) =>
          p.nombre === provincia &&
          (siguiente === "todas" || p.comunidadId === siguiente),
      )
    ) {
      setProvincia(null);
      setLocalidad(null);
    }
    setLimite(POR_PAGINA);
  };

  const cambiarProvincia = (valor: string | null) => {
    setProvincia(valor);
    setLocalidad(null);
    setLimite(POR_PAGINA);
  };

  const enlaceComunidad = (ciclo: CicloCatalogo) => {
    const localidadSel = localidad
      ? opcionesFiltros.localidades.find(
          (l) =>
            l.nombre === localidad &&
            l.provincia === provincia &&
            (comunidad === "todas" || l.comunidadId === comunidad),
        )
      : undefined;
    const provinciaSel = provincia
      ? opcionesFiltros.provincias.find(
          (p) =>
            p.nombre === provincia &&
            (comunidad === "todas" || p.comunidadId === comunidad),
        )
      : undefined;
    const idObjetivo =
      comunidad !== "todas"
        ? comunidad
        : localidadSel?.comunidadId ??
          provinciaSel?.comunidadId ??
          ciclo.comunidadPrincipal ??
          ciclo.comunidades[0]?.id;
    const destino = idObjetivo
      ? ciclo.comunidades.find((c) => c.id === idObjetivo)
      : undefined;
    if (!destino) return null;
    const params = new URLSearchParams();
    params.set("grado", ciclo.grado);
    params.set("q", destino.consulta ?? ciclo.consulta ?? ciclo.nombreCorto);
    if (provinciaSel) params.set("provincia", provinciaSel.nombre);
    if (localidadSel) params.set("localidad", localidadSel.nombre);
    if (modalidad) params.set("modalidad", modalidad);
    if (turno) params.set("turno", turno);
    if (viaAcceso) params.set("via", viaAcceso);
    return {
      id: destino.id,
      href: `/comunidades/${destino.id}?${params.toString()}`,
      nombre: destino.nombre,
    };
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
              placeholder="Busca un ciclo, sigla, familia, comunidad, provincia o localidad…"
              aria-label="Buscar en el catálogo oficial de ciclos por ciclo, familia, comunidad, provincia o localidad"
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

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <FiltroSelect
            label="Filtrar catálogo por comunidad"
            value={comunidad === "todas" ? null : comunidad}
            onChange={cambiarComunidad}
            placeholder="Todas las comunidades"
            options={opcionesFiltros.comunidades.map((c) => ({
              value: c.id,
              label: c.nombre,
            }))}
          />
          <FiltroSelect
            label="Filtrar catálogo por provincia"
            value={provincia}
            onChange={cambiarProvincia}
            placeholder="Todas las provincias"
            options={provinciasDisponibles.map((p) => ({ value: p, label: p }))}
          />
          <FiltroSelect
            label="Filtrar catálogo por localidad"
            value={localidad}
            onChange={(valor) => {
              setLocalidad(valor);
              setLimite(POR_PAGINA);
            }}
            placeholder={provincia ? "Todas las localidades" : "Elige provincia para localidad"}
            options={localidadesDisponibles.map((l) => ({ value: l, label: l }))}
            disabled={!provincia}
          />
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <FiltroSelect
            label="Filtrar catálogo por modalidad"
            value={modalidad}
            onChange={(valor) => {
              setModalidad(valor as Modalidad | null);
              setLimite(POR_PAGINA);
            }}
            placeholder="Todas las modalidades"
            options={opcionesFiltros.modalidades.map((m) => ({
              value: m,
              label: MODALIDAD_LABEL[m],
            }))}
          />
          <FiltroSelect
            label="Filtrar catálogo por turno"
            value={turno}
            onChange={(valor) => {
              setTurno(valor as Turno | null);
              setLimite(POR_PAGINA);
            }}
            placeholder="Todos los turnos"
            options={opcionesFiltros.turnos.map((t) => ({
              value: t,
              label: TURNO_LABEL[t],
            }))}
          />
          <FiltroSelect
            label="Filtrar catálogo por vía de acceso"
            value={viaAcceso}
            onChange={(valor) => {
              setViaAcceso(valor);
              setLimite(POR_PAGINA);
            }}
            placeholder="Todas las vías de acceso"
            options={opcionesFiltros.viasAcceso.map((via) => ({
              value: via,
              label: via,
            }))}
          />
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
                const destino = enlaceComunidad(ciclo);
                const otras = destino
                  ? ciclo.comunidades.filter((c) => c.id !== destino.id)
                  : ciclo.comunidades.slice(1);
                const mostrarOtras =
                  comunidad === "todas" && !provincia && !localidad && otras.length > 0;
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
                      {destino ? (
                        <>
                          <Link
                            href={destino.href}
                            prefetch={false}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-[var(--accent-strong)] transition-colors hover:bg-[color-mix(in_srgb,var(--accent-strong)_8%,transparent)] md:-mr-2.5"
                          >
                            Ver cortes en {primerNombreComunidad(destino.nombre)}
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
                          {mostrarOtras && (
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
