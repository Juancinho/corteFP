"use client";

import * as React from "react";
import { useDeferredValue } from "react";
import dynamic from "next/dynamic";
import { Info, X } from "lucide-react";

import { FilterBar, filtrosIniciales, type FiltrosUI } from "@/components/fp/FilterBar";
import { MiNotaDialog } from "@/components/fp/MiNotaDialog";
import { ResultsTable } from "@/components/fp/ResultsTable";
import { useSetAmbient } from "@/components/providers/AmbientProvider";
import { MAX_COMPARE, useCompare } from "@/components/providers/CompareProvider";
import { useNota } from "@/components/providers/NotaProvider";
import { useLista } from "@/components/providers/ListaProvider";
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
import { getCcaaMeta, type CcaaMetadata } from "@/data/ccaa-metadata";
import { useMediaQuery } from "@/hooks/use-media-query";
import { GRADO_LABEL, SORT_LABEL, type SortDir, type SortKey } from "@/lib/constants";
import { formatEntero, formatNota, formatNotaCompacta } from "@/lib/format";
import {
  aplicarFiltros,
  contarFiltrosActivos,
  getDisponibilidadFiltros,
  getEscalaParaGrado,
  getOpcionesFiltro,
  getViasParaGrado,
  ordenarRegistros,
} from "@/lib/fp-utils";
import {
  evaluarPerfilEnContexto,
  obtenerContextoNota,
  resolverNotaInicial,
  type AvisoNota,
  type NotaFuente,
} from "@/lib/nota-explorer";
import { redondearNota, type DatosPerfilNota, type PerfilNota } from "@/lib/nota-perfil";
import { descomprimirRegistros, type PayloadComunidad } from "@/lib/payload";
import { cargarHistoricoComunidad, historicoEnCache } from "@/lib/historico-client";
import { detectarConsultaDesdeUrl } from "@/lib/recent-history";
import {
  registrarCentroDesdeFiltro,
  registrarCentroDesdeRegistro,
  registrarCiclo,
} from "@/lib/recent-history-store";
import type {
  ComunidadId,
  DatasetHistorico,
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

interface ResultadoInicialParams {
  filtros: FiltrosUI;
  fuente: NotaFuente;
  aviso: AvisoNota | null;
}

function inicialesDesdeParams({
  opciones,
  params,
  comunidadId,
  perfil,
  pausada,
}: {
  opciones: OpcionesFiltro;
  params: InitialCommunityParams;
  comunidadId: ComunidadId;
  perfil: PerfilNota | null;
  pausada: boolean;
}): ResultadoInicialParams {
  const gradoUrl =
    params.grado && (opciones.grados as readonly string[]).includes(params.grado)
      ? (params.grado as Grado)
      : null;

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
  const viaUrl =
    params.via && opciones.viasAcceso.includes(params.via) ? params.via : null;
  const modalidad =
    params.modalidad && (opciones.modalidades as readonly string[]).includes(params.modalidad)
      ? (params.modalidad as Modalidad)
      : null;
  const turno =
    params.turno && (opciones.turnos as readonly string[]).includes(params.turno)
      ? (params.turno as Turno)
      : null;

  const tieneFiltrosUrl = Boolean(
    params.q?.trim() ||
      params.familia ||
      params.provincia ||
      params.localidad ||
      params.via ||
      params.modalidad ||
      params.turno,
  );
  const resolucion = resolverNotaInicial({
    comunidadId,
    opciones,
    gradoUrl,
    viaUrl,
    notaRaw: params.nota,
    perfil,
    pausada,
    puedeAdoptarGrado: !tieneFiltrosUrl,
  });
  const gradoFinal = resolucion.grado;
  const escalaFinal = getEscalaParaGrado(opciones, gradoFinal);
  const base = filtrosIniciales(escalaFinal);

  return {
    filtros: {
      ...base,
      q: params.q ?? "",
      grado: gradoFinal,
      familia,
      provincia,
      localidad,
      viaAcceso: resolucion.viaAcceso,
      modalidad,
      turno,
      usarNota: resolucion.usarNota,
      notaUsuario: resolucion.notaUsuario ?? base.notaUsuario,
    },
    fuente: resolucion.fuente,
    aviso: resolucion.aviso,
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
  tieneHistorico = false,
}: {
  meta: CcaaMetadata;
  resumen: ResumenComunidad;
  payload: PayloadComunidad;
  /** true si existe `data/historico/<slug>.json`; activa la carga diferida. */
  tieneHistorico?: boolean;
}) {
  const registros = React.useMemo(
    () => descomprimirRegistros(payload, meta.id, resumen.isSampleData),
    [payload, meta.id, resumen.isSampleData],
  );
  const [historico, setHistorico] = React.useState<DatasetHistorico | null | undefined>(() =>
    historicoEnCache(meta.id),
  );
  const historicoDataset = historico ?? null;
  const cargandoHistorico = tieneHistorico && historico === undefined;

  // El histórico vive en un JSON estático aparte para no engordar el payload
  // principal ni el HTML inicial. Solo se pide si la comunidad tiene histórico.
  React.useEffect(() => {
    if (!tieneHistorico || historico !== undefined) return;
    let cancelado = false;
    void cargarHistoricoComunidad(meta.id).then((dataset) => {
      if (!cancelado) setHistorico(dataset);
    });
    return () => {
      cancelado = true;
    };
  }, [meta.id, tieneHistorico, historico]);

  const opciones = React.useMemo(() => getOpcionesFiltro(registros), [registros]);
  const {
    perfil,
    hydrated: notaHydrated,
    pausada,
    persistenciaDisponible,
    guardarPerfil,
    actualizarValor,
    actualizarVia,
    borrarPerfil,
    pausar,
    reanudar,
  } = useNota();
  const [filtros, setFiltros] = React.useState<FiltrosUI>(() =>
    filtrosIniciales(getEscalaParaGrado(opciones, null)),
  );
  const [{ sortKey, sortDir }, setOrden] = React.useState(() => inicialesOrden({}));
  const [pagina, setPagina] = React.useState(1);
  const [filtrosSheetOpen, setFiltrosSheetOpen] = React.useState(false);
  const [miNotaOpen, setMiNotaOpen] = React.useState(false);
  const [valorInicialDialogo, setValorInicialDialogo] = React.useState<number | null>(null);
  const [notaFuente, setNotaFuente] = React.useState<NotaFuente>(null);
  const [avisoNota, setAvisoNota] = React.useState<AvisoNota | null>(null);
  const [avisoPerfil, setAvisoPerfil] = React.useState<string | null>(null);
  const esPantallaMedia = useMediaQuery("(min-width: 768px)");

  const [detalleId, setDetalleId] = React.useState<string | null>(null);
  const [detalleOpen, setDetalleOpen] = React.useState(false);
  const [urlLista, setUrlLista] = React.useState(false);
  const [detalleMontado, setDetalleMontado] = React.useState(false);
  const [avisoRegistro, setAvisoRegistro] = React.useState<string | null>(null);
  const [origenNota, setOrigenNota] = React.useState<"calculadora" | null>(null);
  const ultimoSearchRef = React.useRef<string | null>(null);
  const inicializadoRef = React.useRef(false);
  const ultimoValorActivoRef = React.useRef<number | null>(null);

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
      const resultado = inicialesDesdeParams({
        opciones,
        params,
        comunidadId: meta.id,
        perfil,
        pausada,
      });
      setFiltros(resultado.filtros);
      setNotaFuente(resultado.fuente);
      setAvisoNota(resultado.aviso);
      setAvisoPerfil(null);
      setOrigenNota(params.origen === "calculadora" ? "calculadora" : null);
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
    [opciones, registros, meta.id, perfil, pausada, registrarConsultaDesdeParams],
  );

  // La ficha de comunidad se prerrenderiza: los filtros, la nota y el registro
  // abierto se aplican en cliente cuando ya se conoce el perfil local.
  React.useEffect(() => {
    if (!notaHydrated || inicializadoRef.current) return;
    inicializadoRef.current = true;
    const search = window.location.search.replace(/^\?/, "");
    ultimoSearchRef.current = new URLSearchParams(search).toString();
    // Sincronización única con la URL y localStorage tras hidratar una página estática.
    aplicarParamsUrl(search);
    setUrlLista(true);
  }, [notaHydrated, aplicarParamsUrl]);

  // Navegaciones del router dentro de la misma comunidad (p. ej. buscador global).
  React.useEffect(() => {
    const onParams = (event: Event) => {
      const qs = (event as CustomEvent<string>).detail ?? "";
      if (qs === ultimoSearchRef.current) return;
      ultimoSearchRef.current = qs;
      aplicarParamsUrl(qs);
    };
    window.addEventListener("cortefp:urlparams", onParams);
    return () => window.removeEventListener("cortefp:urlparams", onParams);
  }, [aplicarParamsUrl]);

  // Recuerda el último valor activo para poder recuperarlo al reactivar el interruptor.
  React.useEffect(() => {
    if (filtros.usarNota) ultimoValorActivoRef.current = filtros.notaUsuario;
  }, [filtros.usarNota, filtros.notaUsuario]);

  // Cambios del perfil guardado en otra pestaña (evento `storage`).
  React.useEffect(() => {
    if (!notaHydrated || !inicializadoRef.current) return;
    if (notaFuente !== "perfil" && notaFuente !== "manual") return;
    /* eslint-disable react-hooks/set-state-in-effect */
    if (!perfil) {
      setFiltros((prev) => ({ ...prev, usarNota: false }));
      setNotaFuente(null);
      setAvisoPerfil(
        "Tu nota guardada se ha borrado en otra pestaña. La comparación se ha desactivado.",
      );
      return;
    }
    const contexto = obtenerContextoNota(meta.id, opciones, filtros.grado);
    const compat = evaluarPerfilEnContexto(perfil, contexto);
    if (compat.estado !== "compatible") {
      setFiltros((prev) => ({ ...prev, usarNota: false }));
      setNotaFuente(null);
      setAvisoPerfil(
        "Tu nota guardada ha cambiado en otra pestaña y ya no es compatible con esta escala. La comparación se ha desactivado.",
      );
      return;
    }
    if (filtros.notaUsuario !== perfil.valor) {
      setFiltros((prev) => ({ ...prev, notaUsuario: perfil.valor }));
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [perfil, notaHydrated, meta.id, opciones, filtros.grado, filtros.notaUsuario, notaFuente]);

  const { items: compareItems, toggleItem } = useCompare();
  const compareIds = React.useMemo(
    () => new Set(compareItems.map((item) => item.id)),
    [compareItems],
  );
  const compareFull = compareItems.length >= MAX_COMPARE;
  const { items: listaItems, addItem: addToLista, isFull: listaFull } = useLista();
  const listIds = React.useMemo(
    () => new Set(listaItems.map((item) => item.clave)),
    [listaItems],
  );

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
    if (filtros.usarNota && origenNota) params.set("origen", origenNota);
    if (sortKey !== "nota") params.set("sort", sortKey);
    if (sortDir !== (sortKey === "nota" ? "desc" : "asc")) params.set("dir", sortDir);
    if (pagina > 1) params.set("pagina", String(pagina));
    if (detalleOpen && detalleId) params.set("registro", detalleId);
    const qs = params.toString();
    ultimoSearchRef.current = qs;
    const url = `/comunidades/${meta.id}${qs ? `?${qs}` : ""}`;
    window.history.replaceState(null, "", url);
  }, [urlLista, filtros, origenNota, sortKey, sortDir, pagina, detalleOpen, detalleId, meta.id]);

  const abrirDialogo = React.useCallback((valorInicial: number | null = null) => {
    setFiltrosSheetOpen(false);
    setValorInicialDialogo(valorInicial);
    setMiNotaOpen(true);
  }, []);

  const abrirDialogoControl = React.useCallback(() => {
    abrirDialogo(filtros.usarNota ? filtros.notaUsuario : ultimoValorActivoRef.current);
  }, [abrirDialogo, filtros.usarNota, filtros.notaUsuario]);

  const onChangeFiltros = React.useCallback(
    (patch: Partial<FiltrosUI>) => {
      setAvisoRegistro(null);
      setPagina(1);
      if (patch.notaUsuario !== undefined) setOrigenNota(null);

      // 1. Edición directa de la nota (deslizador).
      if (patch.notaUsuario !== undefined) {
        const grado = patch.grado !== undefined ? patch.grado : filtros.grado;
        const contexto = obtenerContextoNota(meta.id, opciones, grado);
        const escala = contexto?.escala ?? getEscalaParaGrado(opciones, grado);
        const valor = Math.min(escala, Math.max(0, redondearNota(patch.notaUsuario)));

        setFiltros((prev) => ({
          ...prev,
          ...patch,
          grado: grado ?? null,
          usarNota: true,
          notaUsuario: valor,
        }));
        setAvisoNota(null);
        setAvisoPerfil(null);

        if (!grado || !contexto?.reglaId) {
          // Sin grado no se puede guardar un perfil; la nota vive solo en la URL.
          setNotaFuente("url");
          return;
        }
        const compat = evaluarPerfilEnContexto(perfil, contexto);
        if (perfil && compat.estado === "compatible") {
          actualizarValor(valor);
          setNotaFuente("manual");
          reanudar();
          return;
        }
        if (perfil && notaFuente === "url" && compat.estado === "incompatible") {
          // Editar una nota de enlace en un contexto incompatible no pisa el perfil guardado.
          setNotaFuente("url");
          return;
        }
        const viaActual =
          filtros.viaAcceso && contexto.vias.includes(filtros.viaAcceso) ? filtros.viaAcceso : null;
        const guardado = guardarPerfil({
          valor,
          escala: contexto.escala,
          grado: contexto.grado,
          viaAcceso: viaActual,
          comunidadId: meta.id,
          reglaId: contexto.reglaId,
        });
        setNotaFuente(guardado ? "manual" : "url");
        return;
      }

      // 2. Interruptor «Mi nota».
      if (patch.usarNota !== undefined) {
        if (!patch.usarNota) {
          setFiltros((prev) => ({ ...prev, usarNota: false }));
          setNotaFuente(null);
          setAvisoNota(null);
          setAvisoPerfil(null);
          if (perfil) pausar();
          return;
        }
        if (!filtros.usarNota) {
          const gradoObjetivo =
            filtros.grado ??
            (perfil && (opciones.grados as readonly Grado[]).includes(perfil.grado)
              ? perfil.grado
              : null);
          if (perfil && gradoObjetivo) {
            const contexto = obtenerContextoNota(meta.id, opciones, gradoObjetivo);
            const compat = evaluarPerfilEnContexto(perfil, contexto);
            if (contexto && compat.estado === "compatible") {
              const via = filtros.viaAcceso ?? compat.viaAplicable ?? null;
              setFiltros((prev) => ({
                ...prev,
                grado: gradoObjetivo,
                viaAcceso: via,
                usarNota: true,
                notaUsuario: perfil.valor,
              }));
              setNotaFuente("perfil");
              reanudar();
              setAvisoNota(
                !via && perfil.viaAcceso
                  ? { tipo: "via-no-disponible", via: perfil.viaAcceso, grado: gradoObjetivo }
                  : null,
              );
              setAvisoPerfil(null);
              return;
            }
          }
          // Sin perfil compatible: pedir la nota en el panel, nunca usar el relleno del 70 %.
          setFiltrosSheetOpen(false);
          setValorInicialDialogo(perfil ? null : ultimoValorActivoRef.current);
          setMiNotaOpen(true);
          return;
        }
        return;
      }

      // 3. Cambio de grado: el baremo puede cambiar, así que no se arrastra la nota.
      if (patch.grado !== undefined) {
        setPagina(1);
        const siguienteGrado = patch.grado;
        const viasGrado = getViasParaGrado(opciones, siguienteGrado);
        if (filtros.usarNota) {
          setFiltros((prev) => ({
            ...prev,
            grado: siguienteGrado,
            viaAcceso:
              prev.viaAcceso && viasGrado.includes(prev.viaAcceso) ? prev.viaAcceso : null,
            usarNota: false,
            notaUsuario: filtrosIniciales(getEscalaParaGrado(opciones, siguienteGrado)).notaUsuario,
          }));
          setNotaFuente(null);
          setAvisoNota(null);
          setAvisoPerfil(null);
          return;
        }
        setFiltros((prev) => ({
          ...prev,
          grado: siguienteGrado,
          viaAcceso: prev.viaAcceso && viasGrado.includes(prev.viaAcceso) ? prev.viaAcceso : null,
          notaUsuario: filtrosIniciales(getEscalaParaGrado(opciones, siguienteGrado)).notaUsuario,
        }));
        return;
      }

      // 4. Resto de filtros.
      setPagina(1);
      setFiltros((prev) => ({ ...prev, ...patch }));
      if (patch.viaAcceso !== undefined) {
        setAvisoNota(null);
        if (
          filtros.usarNota &&
          perfil &&
          perfil.comunidadId === meta.id &&
          perfil.grado === filtros.grado
        ) {
          actualizarVia(patch.viaAcceso);
        }
      }
    },
    [
      opciones,
      meta.id,
      perfil,
      notaFuente,
      filtros,
      actualizarValor,
      guardarPerfil,
      reanudar,
      pausar,
      actualizarVia,
    ],
  );

  const onReset = React.useCallback(() => {
    setAvisoRegistro(null);
    setPagina(1);
    setOrigenNota(null);
    const escalaGeneral = getEscalaParaGrado(opciones, null);
    setFiltros({ ...filtrosIniciales(escalaGeneral), usarNota: false });
    setNotaFuente(null);
    setAvisoNota(null);
    setAvisoPerfil(null);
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

  const onToggleList = React.useCallback(
    (registro: RegistroFP) => {
      addToLista(registro, resumen.nombre);
    },
    [addToLista, resumen.nombre],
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

  const contextoActual = obtenerContextoNota(meta.id, opciones, filtros.grado);
  const compatibilidadActual = evaluarPerfilEnContexto(perfil, contextoActual);
  const perfilOrigenNombre = perfil
    ? (getCcaaMeta(perfil.comunidadId)?.nombre ?? perfil.comunidadId)
    : "";

  const guardarMiNota = React.useCallback(
    (datos: DatosPerfilNota) => {
      const guardado = guardarPerfil(datos);
      if (!guardado) return;
      const contexto = obtenerContextoNota(meta.id, opciones, datos.grado);
      const via =
        datos.viaAcceso && contexto?.vias.includes(datos.viaAcceso) ? datos.viaAcceso : null;
      setFiltros((prev) => ({
        ...prev,
        grado: datos.grado,
        viaAcceso: via,
        usarNota: true,
        notaUsuario: guardado.valor,
      }));
      setNotaFuente("manual");
      setAvisoNota(null);
      setAvisoPerfil(null);
      setMiNotaOpen(false);
      setValorInicialDialogo(null);
      setPagina(1);
    },
    [guardarPerfil, meta.id, opciones],
  );

  const usarSoloEnConsulta = React.useCallback(
    (datos: DatosPerfilNota) => {
      const contexto = obtenerContextoNota(meta.id, opciones, datos.grado);
      const via =
        datos.viaAcceso && contexto?.vias.includes(datos.viaAcceso) ? datos.viaAcceso : null;
      setFiltros((prev) => ({
        ...prev,
        grado: datos.grado,
        viaAcceso: via,
        usarNota: true,
        notaUsuario: datos.valor,
      }));
      setNotaFuente("url");
      setAvisoNota(null);
      setAvisoPerfil(null);
      setMiNotaOpen(false);
      setValorInicialDialogo(null);
      setPagina(1);
    },
    [meta.id, opciones],
  );

  const borrarMiNota = React.useCallback(() => {
    const dependiaDelPerfil = notaFuente === "perfil" || notaFuente === "manual";
    borrarPerfil();
    if (dependiaDelPerfil) {
      const escala = getEscalaParaGrado(opciones, filtros.grado);
      setFiltros((prev) => ({
        ...prev,
        usarNota: false,
        notaUsuario: filtrosIniciales(escala).notaUsuario,
      }));
      setNotaFuente(null);
      setAvisoPerfil("Has borrado tu nota guardada de este dispositivo.");
    } else if (notaFuente === "url") {
      setAvisoPerfil("Has borrado tu nota guardada. La nota de este enlace sigue activa.");
    }
    setAvisoNota(null);
    setMiNotaOpen(false);
    setValorInicialDialogo(null);
  }, [borrarPerfil, notaFuente, opciones, filtros.grado]);

  const usarPerfilGuardado = React.useCallback(() => {
    if (!perfil) return;
    const gradoObjetivo = filtros.grado ?? perfil.grado;
    if (!(opciones.grados as readonly Grado[]).includes(gradoObjetivo)) {
      setFiltrosSheetOpen(false);
      setValorInicialDialogo(null);
      setMiNotaOpen(true);
      return;
    }
    const contexto = obtenerContextoNota(meta.id, opciones, gradoObjetivo);
    const compat = evaluarPerfilEnContexto(perfil, contexto);
    if (contexto && compat.estado === "compatible") {
      const via =
        filtros.viaAcceso && contexto.vias.includes(filtros.viaAcceso)
          ? filtros.viaAcceso
          : (compat.viaAplicable ?? null);
      setFiltros((prev) => ({
        ...prev,
        grado: gradoObjetivo,
        viaAcceso: via,
        usarNota: true,
        notaUsuario: perfil.valor,
      }));
      setNotaFuente("perfil");
      setAvisoNota(
        !via && perfil.viaAcceso
          ? { tipo: "via-no-disponible", via: perfil.viaAcceso, grado: gradoObjetivo }
          : null,
      );
      setAvisoPerfil(null);
      reanudar();
      setMiNotaOpen(false);
      setValorInicialDialogo(null);
      setPagina(1);
      return;
    }
    setFiltrosSheetOpen(false);
    setValorInicialDialogo(null);
    setMiNotaOpen(true);
  }, [perfil, filtros.grado, filtros.viaAcceso, opciones, meta.id, reanudar]);

  return (
    <>
      {/* Barra de filtros fija en móvil y tablet */}
      <div className="filter-bar-sticky sticky top-[calc(4.55rem+env(safe-area-inset-top))] z-30 mb-4 sm:top-[calc(4.95rem+env(safe-area-inset-top))] sm:mb-5 lg:hidden">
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
          notaOrigen={notaFuente}
          onOpenMiNota={abrirDialogoControl}
        />
      </div>

      {/* Barra de filtros flotante en escritorio */}
      <div className="filter-bar-sticky sticky top-[calc(5rem+env(safe-area-inset-top))] z-30 mb-5 hidden lg:block">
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
          notaOrigen={notaFuente}
          onOpenMiNota={abrirDialogoControl}
        />
      </div>

      {(avisoPerfil || avisoNota || (filtros.usarNota && notaFuente === "url")) && (
        <div className="mb-4 space-y-2">
          {avisoPerfil && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[14px] border border-border bg-[var(--surface-soft)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted-foreground"
            >
              <span className="min-w-0 flex-1">{avisoPerfil}</span>
              <button
                type="button"
                onClick={() => setAvisoPerfil(null)}
                className="min-h-9 rounded-lg px-2 text-[12px] font-semibold text-[var(--accent-strong)] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                Cerrar
              </button>
            </div>
          )}

          {filtros.usarNota && notaFuente === "url" && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] border border-border bg-[var(--surface-soft)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted-foreground"
            >
              <span className="min-w-0 flex-1">
                {perfil ? (
                  compatibilidadActual.estado === "compatible" ? (
                    <>
                      Esta consulta usa una nota de{" "}
                      <strong className="font-medium text-foreground">
                        {formatNota(filtros.notaUsuario)}
                      </strong>{" "}
                      sobre {escalaUsuario}, sin guardar. Tu nota guardada es {formatNota(perfil.valor)}{" "}
                      sobre {perfil.escala} ({perfilOrigenNombre} · {GRADO_LABEL[perfil.grado]}).
                    </>
                  ) : (
                    <>
                      Esta consulta usa una nota de{" "}
                      <strong className="font-medium text-foreground">
                        {formatNota(filtros.notaUsuario)}
                      </strong>{" "}
                      sobre {escalaUsuario} y no está guardada en tu dispositivo. Tu nota guardada (
                      {formatNota(perfil.valor)}/{perfil.escala}, {GRADO_LABEL[perfil.grado]}) no se
                      aplica aquí porque cambia el grado o el baremo.
                    </>
                  )
                ) : (
                  <>
                    Estás comparando con una nota de{" "}
                    <strong className="font-medium text-foreground">
                      {formatNota(filtros.notaUsuario)}
                    </strong>{" "}
                    sobre {escalaUsuario} que no está guardada en tu dispositivo.
                  </>
                )}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => abrirDialogo(filtros.notaUsuario)}
                  className="min-h-9 rounded-lg px-2.5 text-[12px] font-semibold text-[var(--accent-strong)] outline-none hover:bg-[color-mix(in_srgb,var(--accent-strong)_8%,transparent)] focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  Guardar como mi nota
                </button>
                {perfil && compatibilidadActual.estado === "compatible" && (
                  <button
                    type="button"
                    onClick={usarPerfilGuardado}
                    className="min-h-9 rounded-lg border border-border px-2.5 text-[12px] font-medium text-foreground outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    Usar mi nota guardada ({formatNotaCompacta(perfil.valor)}/{perfil.escala})
                  </button>
                )}
              </div>
            </div>
          )}

          {avisoNota && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[14px] border border-border bg-[var(--surface-soft)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted-foreground"
            >
              <span className="min-w-0 flex-1">
                {avisoNota.tipo === "url-fuera-rango" &&
                  `La nota del enlace (${formatNota(avisoNota.valor)}) no cabe en la escala de esta consulta (sobre ${avisoNota.escala}). No la aplicamos.`}
                {avisoNota.tipo === "url-invalida" &&
                  "La nota del enlace no es un número válido. No la aplicamos."}
                {avisoNota.tipo === "via-no-disponible" &&
                  `Tu vía guardada es «${avisoNota.via}», pero en ${meta.nombre} no existe con ese nombre para ${GRADO_LABEL[avisoNota.grado]}. No la aplicamos para no filtrar de más.`}
              </span>
              <button
                type="button"
                onClick={() => setAvisoNota(null)}
                className="min-h-9 rounded-lg px-2 text-[12px] font-semibold text-[var(--accent-strong)] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                Cerrar
              </button>
            </div>
          )}
        </div>
      )}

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
          comunidadId={meta.id}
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
          listIds={listIds}
          listaFull={listaFull}
          onToggleList={onToggleList}
          onOpen={abrirDetalle}
          isFiltering={isFiltering}
          onReset={onReset}
          pagina={pagina}
          onPaginaChange={setPagina}
          historico={historicoDataset}
        />
      </div>

      <p className="mt-4 px-1 text-[12px] leading-relaxed text-muted-foreground">
        {activos > 0
          ? `${formatEntero(filtrados.length)} de ${formatEntero(registros.length)} registros cumplen los filtros.`
          : `${formatEntero(registros.length)} registros de últimos cortes publicados de ${meta.nombre}. Referencia oficial: `}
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
          ? `${notaFuente === "perfil" || notaFuente === "manual" ? "Comparando con tu nota guardada" : "Comparando con la nota de este enlace"} ${formatNota(filtros.notaUsuario)} sobre ${escalaUsuario}${filtros.grado ? ` · ${GRADO_LABEL[filtros.grado]}` : ""} con el último corte publicado. Resultado orientativo; no garantiza plaza.${origenNota === "calculadora" ? " Nota importada de la calculadora de baremo." : ""}`
          : "Activa «Mi nota» para comparar tu nota con el último corte publicado."}
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {urlLista && notaFuente === "perfil" && filtros.usarNota
          ? `Se ha aplicado tu nota guardada: ${formatNota(filtros.notaUsuario)} sobre ${escalaUsuario}.`
          : ""}
      </p>

      {/* Filtros en hoja lateral (escritorio) o inferior (móvil) */}
      <Sheet open={filtrosSheetOpen} onOpenChange={setFiltrosSheetOpen}>
        <SheetContent
          side={esPantallaMedia ? "right" : "bottom"}
          className={
            esPantallaMedia
              ? "sheet-filtros gap-0 p-0 sm:max-w-[440px]"
              : "sheet-filtros gap-0 p-0 sm:max-w-none"
          }
        >
          <SheetHeader className="shrink-0 border-b border-border pr-14 pb-4 text-left">
            <SheetTitle className="text-[20px] tracking-[-0.025em]">
              {activos > 0 ? `Filtros · ${activos} ${activos === 1 ? "activo" : "activos"}` : "Filtros"}
            </SheetTitle>
            <SheetDescription>
              Afina por familia, provincia, vía de acceso, modalidad o turno. También puedes
              comparar tu nota con el último corte publicado.
            </SheetDescription>
          </SheetHeader>
          <div className="sheet-scroll thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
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
              notaOrigen={notaFuente}
              onOpenMiNota={abrirDialogoControl}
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

      <MiNotaDialog
        open={miNotaOpen}
        onOpenChange={(abierto) => {
          setMiNotaOpen(abierto);
          if (!abierto) setValorInicialDialogo(null);
        }}
        meta={meta}
        opciones={opciones}
        perfil={perfil}
        gradoActual={filtros.grado}
        viaActual={filtros.viaAcceso}
        notaActual={filtros.usarNota ? filtros.notaUsuario : null}
        origenActual={notaFuente}
        valorInicial={valorInicialDialogo}
        persistenciaDisponible={persistenciaDisponible}
        onGuardar={guardarMiNota}
        onUsarSoloConsulta={usarSoloEnConsulta}
        onBorrar={borrarMiNota}
        onUsarPerfilGuardado={usarPerfilGuardado}
      />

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
          selectedListIds={listIds}
          listaFull={listaFull}
          onToggleList={onToggleList}
          usarNota={filtros.usarNota}
          notaUsuario={filtros.notaUsuario}
          escalaUsuario={escalaUsuario}
          historico={historicoDataset}
          cargandoHistorico={cargandoHistorico}
        />
      )}
    </>
  );
}
