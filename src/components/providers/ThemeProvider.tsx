"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  mounted: boolean;
  setTheme: (theme: Theme) => void;
  cycleTheme: () => void;
}

const STORAGE_KEY = "cortefp-theme";
const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Script que se inyecta antes de la hidratación para evitar el destello de tema. */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}")||"system";var m=window.matchMedia("(prefers-color-scheme: dark)").matches;var d=t==="dark"||(t==="system"&&m);var e=document.documentElement;e.classList.toggle("dark",d);e.setAttribute("data-theme",d?"dark":"light");e.style.colorScheme=d?"dark":"light";}catch(_){}})();`;

function temaDelSistema(): ResolvedTheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function aplicarTema(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.setAttribute("data-theme", resolved);
  root.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("light");
  const [mounted, setMounted] = useState(false);

  // Lee la preferencia guardada tras montar (el primer pintado lo resuelve el script inline).
  useEffect(() => {
    let guardado: Theme = "system";
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === "light" || raw === "dark" || raw === "system") guardado = raw;
    } catch {
      // localStorage puede no estar disponible (modo privado estricto).
    }
    const resuelto: ResolvedTheme = guardado === "system" ? temaDelSistema() : guardado;
    // El HTML del servidor no conoce localStorage: hydration-safe en una sola pasada.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setThemeState(guardado);
    setResolvedTheme(resuelto);
    setMounted(true);
    aplicarTema(resuelto);
  }, []);

  // Sigue los cambios del sistema cuando el tema es "system".
  useEffect(() => {
    if (!mounted) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (theme !== "system") return;
      const resuelto: ResolvedTheme = media.matches ? "dark" : "light";
      setResolvedTheme(resuelto);
      aplicarTema(resuelto);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [mounted, theme]);

  const setTheme = useCallback((next: Theme) => {
    const resuelto: ResolvedTheme = next === "system" ? temaDelSistema() : next;
    setThemeState(next);
    setResolvedTheme(resuelto);
    aplicarTema(resuelto);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Sin persistencia: el tema sigue funcionando durante la sesión.
    }
  }, []);

  const cycleTheme = useCallback(() => {
    const orden: Theme[] = ["light", "dark", "system"];
    const siguiente = orden[(orden.indexOf(theme) + 1) % orden.length] ?? "system";
    setTheme(siguiente);
  }, [theme, setTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, mounted, setTheme, cycleTheme }),
    [theme, resolvedTheme, mounted, setTheme, cycleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme debe usarse dentro de ThemeProvider");
  return ctx;
}
