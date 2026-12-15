"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useCompare } from "@/components/providers/CompareProvider";
import { COMPARE_SHARE_PARAM, leerTokenCompartido } from "@/lib/comparativa-compartida";
import type {
  ResultadoResolucionCompartida,
  RespuestaComparativaCompartida,
} from "@/lib/comparativa-resolver";
import type { CompareItem } from "@/types/fp";

export type FaseCompartida = "inactivo" | "cargando" | "listo" | "error";

export type ErrorCompartida =
  | "red"
  | "invalido"
  | "version_no_soportada"
  | "demasiado_largo"
  | "no_disponible";

export interface ResumenCompartida {
  cargados: number;
  actualizados: number;
  cursosActualizados: string[];
  noDisponibles: number;
  descartadas: number;
  reemplazo: boolean;
  identica: boolean;
}

function firmaSeleccion(items: readonly CompareItem[]): string {
  return items.map((item) => `${item.comunidadId}:${item.id}`).join(",");
}

function limpiarParametroCompartido() {
  const url = new URL(window.location.href);
  url.searchParams.delete(COMPARE_SHARE_PARAM);
  const qs = url.searchParams.toString();
  window.history.replaceState(null, "", `${url.pathname}${qs ? `?${qs}` : ""}${url.hash}`);
}

function fijarTokenCanonico(token: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(COMPARE_SHARE_PARAM, token);
  const qs = url.searchParams.toString();
  window.history.replaceState(null, "", `${url.pathname}?${qs}${url.hash}`);
}

/**
 * Carga una comparativa compartida desde `/comparar?c=...` contra la API de
 * resolución, la aplica al comparador local y limpia la URL cuando la persona
 * edita la selección para que recargar no vuelva a importar el enlace.
 */
export function useComparativaCompartida() {
  const { hydrated, items, importarCompartida, restaurarSeleccionAnterior } = useCompare();
  const [token, setToken] = useState<string | null>(null);
  const [fase, setFase] = useState<FaseCompartida>("inactivo");
  const [error, setError] = useState<ErrorCompartida | null>(null);
  const [resumen, setResumen] = useState<ResumenCompartida | null>(null);
  const [intento, setIntento] = useState(0);
  const ultimaFirmaRef = useRef<string | null>(null);

  // Lee el token de la URL tras hidratar (la página /comparar es estática) y
  // escucha atrás/adelante del navegador.
  useEffect(() => {
    if (!hydrated) return;
    const leer = () => {
      const siguiente = leerTokenCompartido(window.location.search);
      setToken(siguiente);
      if (!siguiente) {
        ultimaFirmaRef.current = null;
        setFase("inactivo");
        setError(null);
        setResumen(null);
      }
    };
    leer();
    window.addEventListener("popstate", leer);
    return () => window.removeEventListener("popstate", leer);
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated || !token) return;
    const controlador = new AbortController();

    /* eslint-disable react-hooks/set-state-in-effect */
    setFase("cargando");
    setError(null);
    /* eslint-enable react-hooks/set-state-in-effect */

    void (async () => {
      try {
        const respuesta = await fetch(
          `/api/comparativa?${COMPARE_SHARE_PARAM}=${encodeURIComponent(token)}`,
          {
            signal: controlador.signal,
            headers: { Accept: "application/json" },
          },
        );
        const cuerpo = (await respuesta.json().catch(() => null)) as
          | RespuestaComparativaCompartida
          | { error?: string }
          | null;
        if (controlador.signal.aborted) return;

        if (!respuesta.ok || !cuerpo || !("v" in cuerpo) || cuerpo.v !== 1) {
          const motivo = !respuesta.ok && cuerpo && "error" in cuerpo ? cuerpo.error : undefined;
          const conocidos: ErrorCompartida[] = [
            "invalido",
            "version_no_soportada",
            "demasiado_largo",
          ];
          setError(
            motivo && (conocidos as string[]).includes(motivo)
              ? (motivo as ErrorCompartida)
              : "invalido",
          );
          setFase("error");
          return;
        }

        const resultados = cuerpo.resultados;
        const validos = resultados.filter(
          (resultado): resultado is ResultadoResolucionCompartida & { item: CompareItem } =>
            Boolean(resultado.item),
        );
        if (validos.length === 0) {
          setError("no_disponible");
          setFase("error");
          return;
        }

        const nuevos = validos.map((resultado) => resultado.item);
        const importacion = importarCompartida(nuevos);
        ultimaFirmaRef.current = firmaSeleccion(nuevos);
        const cursosActualizados = [
          ...new Set(
            validos
              .filter(
                (resultado) => resultado.estado === "actualizado" && resultado.cursoActual,
              )
              .map((resultado) => resultado.cursoActual as string),
          ),
        ];

        if (cuerpo.canonical && cuerpo.canonical !== token) {
          fijarTokenCanonico(cuerpo.canonical);
        }

        setResumen({
          cargados: nuevos.length,
          actualizados: validos.filter((resultado) => resultado.estado === "actualizado")
            .length,
          cursosActualizados,
          noDisponibles: resultados.filter(
            (resultado) => resultado.estado === "no_disponible",
          ).length,
          descartadas: cuerpo.descartadas ?? 0,
          reemplazo: importacion.reemplazo,
          identica: !importacion.cambio,
        });
        setFase("listo");
      } catch {
        if (controlador.signal.aborted) return;
        setError("red");
        setFase("error");
      }
    })();

    return () => controlador.abort();
  }, [hydrated, token, intento, importarCompartida]);

  // Si la persona modifica la selección compartida, se quita `?c=` de la URL:
  // recargar debe conservar sus cambios, no reimportar el enlace original.
  useEffect(() => {
    if (fase !== "listo") return;
    if (ultimaFirmaRef.current === null) return;
    if (firmaSeleccion(items) === ultimaFirmaRef.current) return;
    limpiarParametroCompartido();
    ultimaFirmaRef.current = null;
    setToken(null);
    setFase("inactivo");
    setResumen(null);
    setError(null);
  }, [items, fase]);

  const reintentar = useCallback(() => {
    setIntento((anterior) => anterior + 1);
  }, []);

  const descartarEnlace = useCallback(() => {
    limpiarParametroCompartido();
    ultimaFirmaRef.current = null;
    setToken(null);
    setFase("inactivo");
    setResumen(null);
    setError(null);
  }, []);

  const restaurarAnterior = useCallback(() => {
    restaurarSeleccionAnterior();
    limpiarParametroCompartido();
    ultimaFirmaRef.current = null;
    setToken(null);
    setResumen(null);
    setError(null);
    setFase("inactivo");
  }, [restaurarSeleccionAnterior]);

  const ocultarAviso = useCallback(() => {
    setResumen(null);
  }, []);

  return {
    fase,
    error,
    resumen,
    reintentar,
    descartarEnlace,
    restaurarAnterior,
    ocultarAviso,
  };
}
