"use client";

import * as React from "react";

import { esZoomActivo } from "@/lib/zoom";

/**
 * Marca `<html data-zoom="in">` cuando la persona amplía la página con
 * pellizco en móvil (`visualViewport.scale`). El CSS usa ese atributo para
 * liberar la navbar fija, la barra de filtros sticky y el dock del comparador,
 * que si no consumirían gran parte del viewport visible ampliado.
 *
 * No persiste nada ni envía datos: el zoom es una preferencia del navegador.
 * En escritorio el zoom cambia el viewport CSS y lo resuelven las media
 * queries de `globals.css`; aquí no se toca nada si no hay `visualViewport`.
 */
export function usePageZoom() {
  React.useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    let activo = false;
    let raf = 0;

    const aplicar = () => {
      raf = 0;
      const siguiente = esZoomActivo(vv.scale, activo);
      if (siguiente === activo) return;
      activo = siguiente;
      const root = document.documentElement;
      if (activo) root.dataset.zoom = "in";
      else delete root.dataset.zoom;
    };

    const programar = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(aplicar);
    };

    aplicar();
    vv.addEventListener("resize", programar, { passive: true });

    return () => {
      vv.removeEventListener("resize", programar);
      if (raf) window.cancelAnimationFrame(raf);
      delete document.documentElement.dataset.zoom;
    };
  }, []);
}
