"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";

import { AmbientBackground, AmbientProvider } from "@/components/providers/AmbientProvider";
import { CompareProvider, useCompare } from "@/components/providers/CompareProvider";
import { ListaProvider } from "@/components/providers/ListaProvider";
import { NotaProvider } from "@/components/providers/NotaProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { GlobalSearchProvider } from "@/components/search/GlobalSearch";
import { TooltipProvider } from "@/components/ui/tooltip";
import { usePageZoom } from "@/hooks/use-page-zoom";

function CompareDockHost() {
  const { hydrated, items, notice } = useCompare();
  const debeMostrarse =
    hydrated && (items.length > 0 || notice?.tipo === "cleared");
  const [Dock, setDock] = useState<ComponentType | null>(null);

  // El dock se importa solo cuando hay algo que mostrar en el comparador; así
  // las páginas sin comparación no descargan su chunk (Glass + Motion) al entrar.
  useEffect(() => {
    if (!debeMostrarse || Dock) return;
    let vigente = true;
    void import("@/components/fp/CompareDock").then((mod) => {
      if (vigente) setDock(() => mod.CompareDock);
    });
    return () => {
      vigente = false;
    };
  }, [debeMostrarse, Dock]);

  if (!debeMostrarse || !Dock) return null;
  return <Dock />;
}

export function AppProviders({ children }: { children: ReactNode }) {
  usePageZoom();
  return (
    <ThemeProvider>
      <AmbientProvider>
        <AmbientBackground />
        <GlobalSearchProvider>
          <CompareProvider>
            <NotaProvider>
              <ListaProvider>
                <TooltipProvider>
                  {children}
                  <aside aria-label="Comparador de ciclos y centros">
                    <CompareDockHost />
                  </aside>
                </TooltipProvider>
              </ListaProvider>
            </NotaProvider>
          </CompareProvider>
        </GlobalSearchProvider>
      </AmbientProvider>
    </ThemeProvider>
  );
}
