"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  crearPerfilNota,
  escribirPausaNota,
  escribirPerfilNota,
  leerPausaNota,
  leerPerfilNota,
  NOTA_STORAGE_KEY,
  normalizarNota,
  parsearAlmacenNota,
  serializarAlmacenNota,
  type DatosPerfilNota,
  type PerfilNota,
} from "@/lib/nota-perfil";

export interface NotaContextValue {
  /** Perfil guardado en este dispositivo, o null si no hay ninguno. */
  perfil: PerfilNota | null;
  /** true tras leer localStorage en cliente (evita desajustes de hidratación). */
  hydrated: boolean;
  /** Pausa por pestaña: el interruptor se apagó a mano y no se reaplica solo. */
  pausada: boolean;
  /** false si el navegador bloquea localStorage; la nota vive solo en memoria. */
  persistenciaDisponible: boolean;
  guardarPerfil: (datos: DatosPerfilNota) => PerfilNota | null;
  actualizarValor: (valor: number) => void;
  actualizarVia: (viaAcceso: string | null) => void;
  borrarPerfil: () => void;
  pausar: () => void;
  reanudar: () => void;
}

const NotaContext = createContext<NotaContextValue | null>(null);

export function NotaProvider({ children }: { children: ReactNode }) {
  const [perfil, setPerfil] = useState<PerfilNota | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [pausada, setPausada] = useState(false);
  const [persistenciaDisponible, setPersistenciaDisponible] = useState(true);
  /** Último JSON conocido en localStorage: evita reescribir lo que llega por `storage`. */
  const ultimoJsonRef = useRef<string | null>(null);

  // Lectura inicial tras hidratar: el HTML del servidor siempre pinta sin perfil.
  useEffect(() => {
    let disponible = true;
    try {
      window.localStorage.getItem(NOTA_STORAGE_KEY);
    } catch {
      disponible = false;
    }
    const guardado = disponible ? leerPerfilNota() : null;
    const pausaGuardada = leerPausaNota();
    ultimoJsonRef.current = serializarAlmacenNota(guardado);
    // Sincronización única con localStorage tras montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPerfil(guardado);
    setPausada(pausaGuardada);
    setPersistenciaDisponible(disponible);
    setHydrated(true);
  }, []);

  // Persiste cambios locales (no los que ya vienen de otra pestaña).
  useEffect(() => {
    if (!hydrated) return;
    const json = serializarAlmacenNota(perfil);
    if (json === ultimoJsonRef.current) return;
    const ok = escribirPerfilNota(perfil);
    ultimoJsonRef.current = json;
    setPersistenciaDisponible(ok);
  }, [perfil, hydrated]);

  // Sincronización entre pestañas: `storage` solo se dispara en las demás.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      try {
        if (event.storageArea && event.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (event.key !== null && event.key !== NOTA_STORAGE_KEY) return;
      const siguiente = event.key === null ? null : parsearAlmacenNota(event.newValue);
      ultimoJsonRef.current = serializarAlmacenNota(siguiente);
      setPerfil(siguiente);
      setHydrated(true);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const guardarPerfil = useCallback((datos: DatosPerfilNota): PerfilNota | null => {
    const nuevo = crearPerfilNota(datos);
    if (!nuevo) return null;
    setPerfil(nuevo);
    setPausada(false);
    escribirPausaNota(false);
    return nuevo;
  }, []);

  const actualizarValor = useCallback((valor: number) => {
    setPerfil((prev) => {
      if (!prev) return prev;
      const normalizado = normalizarNota(valor, prev.escala);
      if (normalizado === null || normalizado === prev.valor) return prev;
      return { ...prev, valor: normalizado, actualizadoEn: new Date().toISOString() };
    });
  }, []);

  const actualizarVia = useCallback((viaAcceso: string | null) => {
    setPerfil((prev) => {
      if (!prev) return prev;
      const limpia = viaAcceso?.trim() ? viaAcceso.trim() : null;
      if (prev.viaAcceso === limpia) return prev;
      return { ...prev, viaAcceso: limpia, actualizadoEn: new Date().toISOString() };
    });
  }, []);

  const borrarPerfil = useCallback(() => {
    setPerfil(null);
    setPausada(false);
    escribirPausaNota(false);
  }, []);

  const pausar = useCallback(() => {
    setPausada(true);
    escribirPausaNota(true);
  }, []);

  const reanudar = useCallback(() => {
    setPausada(false);
    escribirPausaNota(false);
  }, []);

  const value = useMemo<NotaContextValue>(
    () => ({
      perfil,
      hydrated,
      pausada,
      persistenciaDisponible,
      guardarPerfil,
      actualizarValor,
      actualizarVia,
      borrarPerfil,
      pausar,
      reanudar,
    }),
    [
      perfil,
      hydrated,
      pausada,
      persistenciaDisponible,
      guardarPerfil,
      actualizarValor,
      actualizarVia,
      borrarPerfil,
      pausar,
      reanudar,
    ],
  );

  return <NotaContext.Provider value={value}>{children}</NotaContext.Provider>;
}

export function useNota(): NotaContextValue {
  const ctx = useContext(NotaContext);
  if (!ctx) throw new Error("useNota debe usarse dentro de NotaProvider");
  return ctx;
}
