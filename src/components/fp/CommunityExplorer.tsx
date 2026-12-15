"use client";

import * as React from "react";
import { useDeferredValue } from "react";
import dynamic from "next/dynamic";
import { Info, X } from "lucide-react";

import { FilterBar, filtrosIniciales, type FiltrosUI } from "@/components/fp/FilterBar";
import { ResultsTable } from "@/components/fp/ResultsTable";
import { useSetAmbient } from "@/components/providers/AmbientProvider";
import { MAX_COMPARE, useCompare } from "@/components/providers/CompareProvider";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { CcaaMetadata } from "@/data/ccaa-metadata";
import { useMediaQuery } from "@/hooks/use-media-query";
import { SORT_LABEL, type SortDir, type SortKey } from "@/lib/constants";
import { formatEntero, formatNota } from "@/lib/format";
import {
  aplicarFiltros,
  contarFiltrosActivos,
  getDisponibilidadFiltros,
  getEscalaParaGrado,
  getOpcionesFiltro,
  ordenarRegistros,
} from "@/lib/fp-utils";
import { descomprimirRegistros, type PayloadComunidad } from "@/lib/payload";
import { detectarConsultaDesdeUrl } from "@/lib/recent-history";
import {
  registrarCentroDesdeFiltro,
  registrarCentroDesdeRegistro,
  registrarCiclo,
} from "@/lib/recent-history-store";
import type {
  FiltrosComunidad,
  Grado,
  Modalidad,
  OpcionesFiltro,
  RegistroFP,
  ResumenComunidad,
  Turno,
} from "@/types/fp";

const DetailSheet = dynamic(
  () => import("@/components/fp/DetailSheet").then((mod) => mod.DetailSheet),
  { ssr: false },
);

export type InitialCommunityParams = Record<string, string | undefined>;

function escalarNumero(valor: string | undefined): number | null {
  if (!valor) return null;
  const numero = Number(valor.replace(",", "."));
  return Number.isFinite(numero) ? numero : null;
}

function inicialesDesdeParams(
  opciones: OpcionesFiltro,
  params: InitialCommunityParams,
): FiltrosUI {
  const grado =
    params.grado && (opciones.grados as readonly string[]).includes(params.grado)
      ? (params.grado as Grado)
      : null;
  const escala = getEscalaParaGrado(opciones, grado);
  const base = filtrosIniciales(escala);

  const familia =
    params.familia && (opciones.familias as readonly string[]).includes(params.familia)
      ? (params.familia as FiltrosUI["familia"])
      : null;
  const provincia =
    params.provincia && opciones.provincias.includes(params.provincia)
      ? params.provincia
      : null;
  const localidades = provincia
    ? (opciones.localidadesPorProvincia[provincia] ?? [])
    : [];
  const localidad =
    provincia && params.localidad && localidades.includes(params.localidad)
      ? params.localidad
      : null;
  const viaAcceso =
    params.via && opciones.viasAcceso.includes(params.via) ? params.via : null;
  const modalidad =
    params.modalidad && (opciones.modalidades as readonly string[]).includes(params.modalidad)
      ? (params.modalidad as Modalidad)
      : null;
  const turno =
    params.turno && (opciones.turnos as readonly string[]).includes(params.turno)
      ? (params.turno as Turno)
      : null;

  const notaParam = escalarNumero(params.nota);
  const usarNota = notaParam !== null;
  const notaUsuario =
    notaParam !== null
      ? Math.min(escala, Math.max(0, Math.round(notaParam * 10) / 10))
      : base.notaUsuario;

  return {
    ...base,
    q: params.q ?? "",
    grado,
    familia,
    provincia,
    localidad,
    viaAcceso,
    modalidad,
    turno,
    usarNota,
    notaUsuario,
  };
}

function inicialesOrden(params: InitialCommunityParams): { sortKey: SortKey; sortDir: SortDir } {
  const sortKey =
    params.sort && params.sort in SORT_LABEL ? (params.sort as SortKey) : "nota";
  const sortDir: SortDir =
    params.dir === "asc" || params.dir === "desc"
      ? params.dir
      : sortKey === "nota"
        ? "desc"
        : "asc";
  return { sortKey, sortDir };
}

export function CommunityExplorer({
  meta,
  resumen,
  payload,
}: {
  meta: CcaaMetadata;
  resumen: ResumenComunidad;
  payload: PayloadComunidad;
}) {
  const initialParams: InitialCommunityParams = {};
  const registros = React.useMemo(
    () => descomprimirRegistros(payload, meta.id, resumen.isSampleData),
    [payload, meta.id, resumen.isSampleData],
  );
  const opciones = React.useMemo(() => getOpcionesFiltro(registros), [registros]);
  const [filtros, setFiltros] = React.useState<FiltrosUI>(() =>
    inicialesDesdeParams(opciones, initialParams),
  );
  const [{ sortKey, sortDir }, setOrden] = React.useState(() => inicialesOrden(initialParams));
  const [pagina, setPagina] = React.useState(() => {
    const n = Number(initialParams.pagina);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
  });
  const [filtrosSheetOpen, setFiltrosSheetOpen] = React.useState(false);
  const esPantallaMedia = useMediaQuery("(min-width: 768px)");

  const [detalleId, setDetalleId] = React.useState<string | null>(() => {
    const id = initialParams.registro;
    return id && registros.some((r) => r.id === id) ? id : null;
  });
  const [detalleOpen, setDetalleOpen] = React.useState(() => {
    const id = initialParams.registro;
    return Boolean(id && registros.some((r) => r.id === id));
  });
  const [urlLista, setUrlLista] = React.useState(false);
  const [detalleMontado, setDetalleMontado] = React.useState(false);
  const [avisoRegistro, setAvisoRegistro] = React.useState<string | null>(null);
  const ultimoSearchRef = React.useRef<string | null>(null);

  // La ficha de detalle se carga como chunk aparte al primer gesto sobre los
  // resultados (puntero, toque o foco), no en idle: así la carga inicial de la
  // comunidad no descarga TrendChart/Sheet/OSM si no se va a abrir la ficha.
  const precargarDetalle = React.useCallback(() => {
    void import("@/components/fp/DetailSheet");
  }, []);

  /**
   * Registra en el historial local la consulta que representa una URL externa:
   * un registro abierto, un ciclo filtrado por código o un centro filtrado por
   * nombre. Solo se llama al hidratar y cuando el router cambia la query, nunca
   * al editar filtros locales.
   */
  const registrarConsultaDesdeParams = React.useCallback(
    (params: Record<string, string | undefined>) => {
      const detectada = detectarConsultaDesdeUrl(
        { q: params.q, grado: params.grado, registro: params.registro },
        registros,
      );
      if (!detectada) return;

      if (detectada.tipo === "centro") {
        registrarCentroDesdeRegistro(detectada.registro, meta.nombre);
      } else if (detectada.tipo === "centro-filtro") {
        registrarCentroDesdeFiltro(detectada.registro, meta.nombre);
      } else {
        registrarCiclo({
          comunidadId: meta.id,
          comunidadNombre: meta.nombre,
          codigoCiclo: detectada.codigoCiclo,
          grado: detectada.grado,
          titulo: detectada.titulo,
          familia: detectada.familia,
        });
      }
    },
    [meta.id, meta.nombre, registros],
  );

  const aplicarParamsUrl = React.useCallback(
    (search: string) => {
      const params = Object.fromEntries(new URLSearchParams(search).entries());
      setFiltros(inicialesDesdeParams(opciones, params));
      setOrden(inicialesOrden(params));
      const n = Number(params.pagina);
      setPagina(Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1);
      const id = params.registro;
      if (id && registros.some((r) => r.id === id)) {
        setDetalleId(id);
        setDetalleOpen(true);
        setDetalleMontado(true);
        setAvisoRegistro(null);
      } else {
        setDetalleOpen(false);
        if (id) {
          setAvisoRegistro(
            params.q
              ? "El registro que tenías guardado ya no está disponible. Te mostramos los resultados de la búsqueda."
              : "El registro que tenías guardado ya no está disponible. Prueba a buscar de nuevo el ciclo o el centro.",
          );
        } else {
          setAvisoRegistro(null);
        }
      }
      registrarConsultaDesdeParams(params);
    },
    [opciones, registros, registrarConsultaDesdeParams],
  );

  // La ficha de comunidad se prerrenderiza: los filtros y el registro abierto
  // de la URL se aplican en cliente tras montar, sin bloquear la navegación.
  React.useEffect(() => {
    const search = window.location.search.replace(/^\?/, "");
    ultimoSearchRef.current = new URLSearchParams(search).toString();
    // Sincronización única con la URL tras hidratar una página estática.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (search) aplicarParamsUrl(search);
    setUrlLista(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    const onParams = (event: Event) => {
      const qs = (event as CustomEvent<string>).detail ?? "";
      if (qs === ultimoSearchRef.current) return;
      ultimoSearchRef.current = qs;
      aplicarParamsUrl(qs);
    };
    window.addEventListener("cortefp:urlparams", onParams);
    return () => window.removeEventListener("cortefp:urlparams", onParams);
  }, [aplicarParamsUrl]);

  const { items: compareItems, toggleItem } = useCompare();
  const compareIds = React.useMemo(
    () => new Set(compareItems.map((item) => item.id)),
    [compareItems],
  );
  const compareFull = compareItems.length >= MAX_COMPARE;

  useSetAmbient(meta.id);

  const escalaUsuario = getEscalaParaGrado(opciones, filtros.grado);
  const activos = contarFiltrosActivos(filtros);

  // Solo los campos de filtrado pasan por useDeferredValue: el slider de nota
  // responde al instante y el filtrado pesado no bloquea la escritura.
  const filtrosBase = React.useMemo<FiltrosComunidad>(
    () => ({
      q: filtros.q,
      grado: filtros.grado,
      familia: filtros.familia,
      provincia: filtros.provincia,
      localidad: filtros.localidad,
      viaAcceso: filtros.viaAcceso,
      modalidad: filtros.modalidad,
      turno: filtros.turno,
    }),
    [
      filtros.q,
      filtros.grado,
      filtros.familia,
      filtros.provincia,
      filtros.localidad,
      filtros.viaAcceso,
      filtros.modalidad,
      filtros.turno,
    ],
  );
  const filtrosDiferidos = useDeferredValue(filtrosBase);
  const isFiltering = filtrosDiferidos !== filtrosBase;

  const filtrados = React.useMemo(
    () => aplicarFiltros(registros, filtrosDiferidos),
    [registros, filtrosDiferidos],
  );
  const disponibilidad = React.useMemo(
    () => getDisponibilidadFiltros(registros, filtrosDiferidos),
    [registros, filtrosDiferidos],
  );
  const ordenados = React.useMemo(
    () => ordenarRegistros(filtrados, sortKey, sortDir),
    [filtrados, sortKey, sortDir],
  );

  const claveTabla = `${filtrosDiferidos.q}|${filtrosDiferidos.grado ?? ""}|${filtrosDiferidos.familia ?? ""}|${filtrosDiferidos.provincia ?? ""}|${filtrosDiferidos.localidad ?? ""}|${filtrosDiferidos.viaAcceso ?? ""}|${filtrosDiferidos.modalidad ?? ""}|${filtrosDiferidos.turno ?? ""}|${sortKey}|${sortDir}`;

  // Sincroniza el estado con la URL sin navegación (compartible y recargable).
  React.useEffect(() => {
    if (!urlLista || typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (filtros.q) params.set("q", filtros.q);
    if (filtros.grado) params.set("grado", filtros.grado);
    if (filtros.familia) params.set("familia", filtros.familia);
    if (filtros.provincia) params.set("provincia", filtros.provincia);
    if (filtros.localidad) params.set("localidad", filtros.localidad);
    if (filtros.viaAcceso) params.set("via", filtros.viaAcceso);
    if (filtros.modalidad) params.set("modalidad", filtros.modalidad);
    if (filtros.turno) params.set("turno", filtros.turno);
    if (filtros.usarNota) params.set("nota", String(filtros.notaUsuario));
    if (sortKey !== "nota") params.set("sort", sortKey);
    if (sortDir !== (sortKey === "nota" ? "desc" : "asc")) params.set("dir", sortDir);
    if (pagina > 1) params.set("pagina", String(pagina));
    if (detalleOpen && detalleId) params.set("registro", detalleId);
    const qs = params.toString();
    ultimoSearchRef.current = qs;
    const url = `/comunidades/${meta.id}${qs ? `?${qs}` : ""}`;
    window.history.replaceState(null, "", url);
  }, [urlLista, filtros, sortKey, sortDir, pagina, detalleOpen, detalleId, meta.id]);

  const onChangeFiltros = React.useCallback(
    (patch: Partial<FiltrosUI>) => {
      setAvisoRegistro(null);
      setPagina(1);
      setFiltros((prev) => {
        const siguienteGrado = patch.grado !== undefined ? patch.grado : prev.grado;
        const escala = getEscalaParaGrado(opciones, siguienteGrado);
        const cambioDeGrado = patch.grado !== undefined && patch.grado !== prev.grado;
        // Al cambiar de grado se recoloca la nota por defecto en la escala nueva
        // (Castilla y León, Cataluña y La Rioja usan baremos distintos por nivel).
        const notaBase = cambioDeGrado
          ? filtrosIniciales(escala).notaUsuario
          : prev.notaUsuario;
        const siguienteNota = patch.notaUsuario !== undefined ? patch.notaUsuario : notaBase;
        return {
          ...prev,
          ...patch,
          notaUsuario: Math.min(escala, Math.max(0, Math.round(siguienteNota * 10) / 10)),
        };
      });
    },
    [opciones],
  );

  const onReset = React.useCallback(() => {
    setAvisoRegistro(null);
    setPagina(1);
    setFiltros((prev) => {
      const escalaGeneral = getEscalaParaGrado(opciones, null);
      return {
        ...filtrosIniciales(escalaGeneral),
        usarNota: prev.usarNota,
      };
    });
  }, [opciones]);

  const onSortChange = React.useCallback((key: SortKey, dir?: SortDir) => {
    setPagina(1);
    setOrden((prev) => {
      if (dir) return { sortKey: key, sortDir: dir };
      if (prev.sortKey === key) {
        return { sortKey: key, sortDir: prev.sortDir === "asc" ? "desc" : "asc" };
      }
      return { sortKey: key, sortDir: key === "nota" ? "desc" : "asc" };
    });
  }, []);

  const onToggleCompare = React.useCallback(
    (registro: RegistroFP) => {
      toggleItem(registro, resumen.nombre);
    },
    [toggleItem, resumen.nombre],
  );

  const registroDetalle = React.useMemo(
    () => (detalleId ? (registros.find((r) => r.id === detalleId) ?? null) : null),
    [detalleId, registros],
  );

  const abrirDetalle = React.useCallback(
    (registro: RegistroFP) => {
      precargarDetalle();
      setAvisoRegistro(null);
      registrarCentroDesdeRegistro(registro, meta.nombre);
      setDetalleMontado(true);
      setDetalleId(registro.id);
      setDetalleOpen(true);
    },
    [meta.nombre, precargarDetalle],
  );

  const seleccionarEnDetalle = React.useCallback(
    (registro: RegistroFP) => {
      // Cambiar de vía o de ciclo dentro de la ficha actualiza la misma entrada
      // de centro (la clave es comunidad + código de centro), sin duplicarla.
      registrarCentroDesdeRegistro(registro, meta.nombre);
      setDetalleId(registro.id);
    },
    [meta.nombre],
  );

  return (
    <>
      {/* Barra de filtros fija en móvil y tablet */}
      <div className="sticky top-[calc(4.55rem+env(safe-area-inset-top))] z-30 mb-4 sm:top-[calc(4.95rem+env(safe-area-inset-top))] sm:mb-5 lg:hidden">
        <FilterBar
          filtros={filtros}
          onChange={onChangeFiltros}
          onReset={onReset}
          opciones={opciones}
          disponibilidad={disponibilidad}
          modo="sticky"
          escala={escalaUsuario}
          resultados={filtrados.length}
          total={registros.length}
          onOpenSheet={() => setFiltrosSheetOpen(true)}
        />
      </div>

      {/* Barra de filtros flotante en escritorio */}
      <div className="sticky top-[calc(5rem+env(safe-area-inset-top))] z-30 mb-5 hidden lg:block">
        <FilterBar
          filtros={filtros}
          onChange={onChangeFiltros}
          onReset={onReset}
          opciones={opciones}
          disponibilidad={disponibilidad}
          modo="toolbar"
          escala={escalaUsuario}
          resultados={filtrados.length}
          total={registros.length}
          onOpenSheet={() => setFiltrosSheetOpen(true)}
        />
      </div>

      {avisoRegistro && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[var(--warning)]"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1">{avisoRegistro}</p>
          <button
            type="button"
            onClick={() => setAvisoRegistro(null)}
            aria-label="Cerrar aviso"
            className="-my-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full transition-colors outline-none hover:bg-black/[0.06] focus-visible:ring-2 focus-visible:ring-ring/50 dark:hover:bg-white/[0.08]"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div
        onPointerEnter={precargarDetalle}
        onPointerDown={precargarDetalle}
        onTouchStart={precargarDetalle}
        onFocusCapture={precargarDetalle}
      >
        <ResultsTable
          key={claveTabla}
          registros={ordenados}
          totalRegistros={registros.length}
          sortKey={sortKey}
          sortDir={sortDir}
          onSortChange={onSortChange}
          usarNota={filtros.usarNota}
          notaUsuario={filtros.notaUsuario}
          escalaUsuario={escalaUsuario}
          compareIds={compareIds}
          compareFull={compareFull}
          onToggleCompare={onToggleCompare}
          onOpen={abrirDetalle}
          isFiltering={isFiltering}
          onReset={onReset}
          pagina={pagina}
          onPaginaChange={setPagina}
        />
      </div>

      <p className="mt-4 px-1 text-[12px] leading-relaxed text-muted-foreground">
        {activos > 0
          ? `${formatEntero(filtrados.length)} de ${formatEntero(registros.length)} registros cumplen los filtros.`
          : `${formatEntero(registros.length)} registros de notas de corte de ${meta.nombre}. Fuente oficial: `}
        {activos === 0 && (
          <a
            href={meta.portalAdmision.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
          >
            {meta.portalAdmision.nombre}
          </a>
        )}
        {activos === 0 && ". "}{" "}
        {filtros.usarNota
          ? `Comparando con tu nota ${formatNota(filtros.notaUsuario)} sobre ${escalaUsuario}.`
          : "Activa «Mi nota» para ver en qué ciclos entrarías."}
      </p>

      {/* Filtros en hoja lateral (escritorio) o inferior (móvil) */}
      <Sheet open={filtrosSheetOpen} onOpenChange={setFiltrosSheetOpen}>
        <SheetContent
          side={esPantallaMedia ? "right" : "bottom"}
          className={
            esPantallaMedia
              ? "gap-0 p-0 sm:max-w-[440px]"
              : "gap-0 p-0 sm:max-w-none"
          }
        >
          <SheetHeader className="shrink-0 border-b border-border pr-14 pb-4 text-left">
            <SheetTitle className="text-[20px] tracking-[-0.025em]">
              {activos > 0 ? `Filtros · ${activos} ${activos === 1 ? "activo" : "activos"}` : "Filtros"}
            </SheetTitle>
            <SheetDescription>
              Afina por familia, provincia, vía de acceso, modalidad o turno. También puedes
              comparar los cortes con tu nota.
            </SheetDescription>
          </SheetHeader>
          <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <FilterBar
              filtros={filtros}
              onChange={onChangeFiltros}
              onReset={onReset}
              opciones={opciones}
              disponibilidad={disponibilidad}
              modo="sheet"
              escala={escalaUsuario}
              resultados={filtrados.length}
              total={registros.length}
            />
          </div>
          <SheetFooter className="flex-row items-center justify-between gap-2 bg-card px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
            <SheetClose asChild>
              <Button variant="ghost" className="h-11 rounded-full px-5 text-[13px]">
                Cerrar
              </Button>
            </SheetClose>
            <Button
              type="button"
              onClick={() => setFiltrosSheetOpen(false)}
              className="h-11 flex-1 rounded-full px-5 text-[13px] font-semibold sm:flex-none"
            >
              Ver {formatEntero(filtrados.length)} {filtrados.length === 1 ? "resultado" : "resultados"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Ficha lateral de detalle */}
      {detalleMontado && (
        <DetailSheet
          open={detalleOpen}
          onOpenChange={setDetalleOpen}
          registro={registroDetalle}
          registrosComunidad={registros}
          meta={meta}
          onSelectRegistro={seleccionarEnDetalle}
          selectedCompareIds={compareIds}
          compareFull={compareFull}
          onToggleCompare={onToggleCompare}
          usarNota={filtros.usarNota}
          notaUsuario={filtros.notaUsuario}
          escalaUsuario={escalaUsuario}
        />
      )}
    </>
  );
}
