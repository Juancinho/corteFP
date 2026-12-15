"use client";

import { useMemo, useSyncExternalStore } from "react";

import type {
  BusquedaReciente,
  EntradaHistorial,
  HistorialReciente,
} from "@/lib/recent-history";
import {
  borrarBusqueda,
  borrarEntrada,
  establecerHistorialActivo,
  obtenerHistorial,
  obtenerHistorialServidor,
  restaurarHistorial,
  suscribirHistorial,
  vaciarHistorial,
} from "@/lib/recent-history-store";

const obtenerHidratado = () => true;
const obtenerNoHidratado = () => false;

export interface UseRecentHistoryResult {
  /** `false` en SSR y en la primera pasada de hidratación. */
  hidratado: boolean;
  historial: HistorialReciente;
  activo: boolean;
  items: EntradaHistorial[];
  busquedas: BusquedaReciente[];
  borrarEntrada: typeof borrarEntrada;
  borrarBusqueda: typeof borrarBusqueda;
  vaciarHistorial: typeof vaciarHistorial;
  restaurarHistorial: typeof restaurarHistorial;
  establecerActivo: typeof establecerHistorialActivo;
}

/**
 * Lee el historial local con `useSyncExternalStore`: el servidor siempre ve el
 * historial vacío y, tras hidratar, React actualiza al estado real sin avisos de
 * hidratación. El flag `hidratado` permite mostrar un esqueleto en lugar de un
 * estado vacío falso mientras tanto.
 */
export function useRecentHistory(): UseRecentHistoryResult {
  const historial = useSyncExternalStore(
    suscribirHistorial,
    obtenerHistorial,
    obtenerHistorialServidor,
  );
  const hidratado = useSyncExternalStore(
    suscribirHistorial,
    obtenerHidratado,
    obtenerNoHidratado,
  );

  return useMemo(
    () => ({
      hidratado,
      historial,
      activo: historial.activo,
      items: historial.items,
      busquedas: historial.busquedas,
      borrarEntrada,
      borrarBusqueda,
      vaciarHistorial,
      restaurarHistorial,
      establecerActivo: establecerHistorialActivo,
    }),
    [hidratado, historial],
  );
}
