"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Controles ligeros para la barra de filtros. Sustituyen a los controles de
 * Glisse en las páginas de comunidad: mismo aspecto y accesibilidad, sin
 * inicializar WebGL ni lentes de refracción en cada navegación.
 */
export function Switch({
  checked = false,
  onCheckedChange,
  disabled = false,
  className,
  ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange?.(!checked)}
      className={cn(
        "relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-45",
        checked
          ? "border-transparent bg-[var(--accent-strong)]"
          : "border-border bg-[color-mix(in_srgb,var(--foreground)_13%,transparent)]",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none block size-[16px] rounded-full bg-white shadow-[0_1px_3px_rgba(11,19,36,0.28)] transition-transform duration-150",
          checked ? "translate-x-[18px]" : "translate-x-[3px]",
        )}
      />
    </button>
  );
}

export function Slider({
  value,
  min,
  max,
  step,
  disabled = false,
  onValueChange,
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number;
  min: number;
  max: number;
  step: number;
  onValueChange?: (value: number) => void;
}) {
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(event) => onValueChange?.(Number(event.target.value))}
      className={cn("light-range", className)}
      {...props}
    />
  );
}
