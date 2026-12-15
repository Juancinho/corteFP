"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { codificarComparativa, crearUrlComparativa } from "@/lib/comparativa-compartida";
import type { CompareItem } from "@/types/fp";

export const TITULO_COMPARTIDO = "Comparativa de FP · CorteFP";

export function textoCompartido(cantidad: number): string {
  return `${cantidad} ${cantidad === 1 ? "opción" : "opciones"} de Formación Profesional para comparar en CorteFP`;
}

export interface FallbackEnlaceCompartido {
  url: string;
  motivo: "copiar" | "compartir";
}

/**
 * Acciones para compartir la comparativa actual: copiar enlace al portapapeles
 * y, si el navegador lo permite, abrir el menú nativo (`navigator.share`).
 * Si el portapapeles o el menú nativo fallan, se ofrece un campo de texto
 * seleccionable para copiar el enlace a mano.
 */
export function useCompartirComparativa(items: readonly CompareItem[]) {
  const [puedeCompartir, setPuedeCompartir] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [fallback, setFallback] = useState<FallbackEnlaceCompartido | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // navigator.share no existe en SSR: se detecta después de montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPuedeCompartir(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const construirUrl = useCallback(() => {
    const token = codificarComparativa(items.map((item) => item.registro));
    return crearUrlComparativa(token, window.location.origin);
  }, [items]);

  const marcarCopiado = useCallback(() => {
    setFallback(null);
    setCopiado(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopiado(false), 3000);
  }, []);

  const copiar = useCallback(async () => {
    const url = construirUrl();
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.clipboard?.writeText ||
        !window.isSecureContext
      ) {
        throw new Error("Portapapeles no disponible");
      }
      await navigator.clipboard.writeText(url);
      marcarCopiado();
    } catch {
      setCopiado(false);
      setFallback({ url, motivo: "copiar" });
    }
  }, [construirUrl, marcarCopiado]);

  const compartir = useCallback(async () => {
    const url = construirUrl();
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      await copiar();
      return;
    }
    try {
      await navigator.share({
        title: TITULO_COMPARTIDO,
        text: textoCompartido(items.length),
        url,
      });
    } catch (error) {
      if ((error as { name?: string } | null)?.name === "AbortError") return;
      setFallback({ url, motivo: "compartir" });
    }
  }, [construirUrl, copiar, items.length]);

  const cerrarFallback = useCallback(() => setFallback(null), []);

  return {
    puedeCompartir,
    copiado,
    fallback,
    copiar,
    compartir,
    cerrarFallback,
  };
}
