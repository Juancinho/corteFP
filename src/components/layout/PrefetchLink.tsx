"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

/**
 * Enlace que no precarga todas las fichas visibles de golpe (evita descargar
 * 19 payloads al entrar en /comunidades) y lanza el prefetch al pasar el
 * puntero, al enfocar o al tocar. Así la navegación es instantánea en escritorio
 * y rápida en móvil sin penalizar la carga inicial de la lista.
 */
export function PrefetchLink({
  href,
  onMouseEnter,
  onFocus,
  onTouchStart,
  ...props
}: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const router = useRouter();

  const precargar = () => {
    if (typeof href === "string") router.prefetch(href);
  };

  return (
    <Link
      href={href}
      prefetch={false}
      onMouseEnter={(event) => {
        precargar();
        onMouseEnter?.(event);
      }}
      onFocus={(event) => {
        precargar();
        onFocus?.(event);
      }}
      onTouchStart={(event) => {
        precargar();
        onTouchStart?.(event);
      }}
      {...props}
    />
  );
}
