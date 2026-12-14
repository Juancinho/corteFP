"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";

import { CompareDock } from "@/components/fp/CompareDock";
import { AmbientBackground, AmbientProvider } from "@/components/providers/AmbientProvider";
import { CompareProvider } from "@/components/providers/CompareProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { GlobalSearchProvider } from "@/components/search/GlobalSearch";
import { TooltipProvider } from "@/components/ui/tooltip";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 30 };

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user" transition={SPRING}>
        <AmbientProvider>
          <AmbientBackground />
          <GlobalSearchProvider>
            <CompareProvider>
              <TooltipProvider>
                {children}
                <aside aria-label="Comparador de ciclos y centros">
                  <CompareDock />
                </aside>
              </TooltipProvider>
            </CompareProvider>
          </GlobalSearchProvider>
        </AmbientProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}
