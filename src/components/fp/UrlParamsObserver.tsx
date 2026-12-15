"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

/**
 * Observador mínimo para páginas estáticas: avisa a los componentes cliente
 * cuando una navegación del router cambia la query string (p. ej. el buscador
 * global navegando a otra consulta dentro de la misma comunidad). Se monta
 * dentro de un Suspense con fallback nulo para no afectar al HTML estático.
 */
export function UrlParamsObserver() {
  const searchParams = useSearchParams();
  const qs = searchParams.toString();

  useEffect(() => {
    window.dispatchEvent(new CustomEvent<string>("cortefp:urlparams", { detail: qs }));
  }, [qs]);

  return null;
}
