"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { AMBIENTE_POR_DEFECTO, getCcaaMeta } from "@/data/ccaa-metadata";

interface AmbientContextValue {
  activeId: string | null;
  setActiveId: (id: string | null) => void;
}

const AmbientContext = createContext<AmbientContextValue | null>(null);

export function AmbientProvider({ children }: { children: ReactNode }) {
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const setActiveId = useCallback((id: string | null) => setActiveIdState(id), []);
  const value = useMemo(() => ({ activeId, setActiveId }), [activeId, setActiveId]);
  return <AmbientContext.Provider value={value}>{children}</AmbientContext.Provider>;
}

export function useAmbient(): AmbientContextValue {
  const ctx = useContext(AmbientContext);
  if (!ctx) throw new Error("useAmbient debe usarse dentro de AmbientProvider");
  return ctx;
}

/** Tiñe el fondo ambiental con la paleta de una comunidad mientras el componente esté montado. */
export function useSetAmbient(id: string | null | undefined) {
  const { setActiveId } = useAmbient();
  useEffect(() => {
    setActiveId(id ?? null);
    return () => setActiveId(null);
  }, [id, setActiveId]);
}

/**
 * Fondo ambiental global. Está marcado con `data-glisse-backdrop` para que la
 * refracción de Glisse funcione también en Safari y Firefox. La paleta cambia
 * con la comunidad seleccionada (o vuelve a la de marca).
 */
export function AmbientBackground() {
  const { activeId } = useAmbient();
  const meta = activeId ? getCcaaMeta(activeId) : undefined;
  const style = {
    "--ambient-a": meta?.color ?? AMBIENTE_POR_DEFECTO.color,
    "--ambient-b": meta?.colorSecundario ?? AMBIENTE_POR_DEFECTO.colorSecundario,
  } as CSSProperties;

  return (
    <div className="ambient" style={style} data-glisse-backdrop="" aria-hidden="true">
      <div className="ambient-blob ambient-blob-a" />
      <div className="ambient-blob ambient-blob-b" />
      <div className="ambient-blob ambient-blob-c" />
    </div>
  );
}
