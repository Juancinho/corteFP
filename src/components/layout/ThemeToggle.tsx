"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { Button as GlassButton } from "glisse";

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
    <GlassButton
      icon={<Icono />}
      aria-label={`Tema ${ETIQUETA[theme]}. Cambiar a tema ${ETIQUETA[SIGUIENTE[theme]]}`}
      title={`Tema ${ETIQUETA[theme]} · pulsar para cambiar`}
      onClick={cycleTheme}
      size="lg"
    />
  );
}
