"use client";

import { Monitor, Moon, Sun } from "lucide-react";

import { useTheme, type Theme } from "@/components/providers/ThemeProvider";

const ETIQUETA: Record<Theme, string> = {
  light: "claro",
  dark: "oscuro",
  system: "automático",
};

const SIGUIENTE: Record<Theme, Theme> = {
  light: "dark",
  dark: "system",
  system: "light",
};

export function ThemeToggle() {
  const { theme, cycleTheme, mounted } = useTheme();
  const Icono = !mounted ? Monitor : theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;

  return (
    <button
      type="button"
      aria-label={`Tema ${ETIQUETA[theme]}. Cambiar a tema ${ETIQUETA[SIGUIENTE[theme]]}`}
      title={`Tema ${ETIQUETA[theme]} · pulsar para cambiar`}
      onClick={cycleTheme}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors outline-none hover:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95"
    >
      <Icono className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
    </button>
  );
}
