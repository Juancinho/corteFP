"use client";

import * as React from "react";

import { crearProyeccionLocal, getFeaturesMapa } from "@/lib/geo";
import { circuloGeoJson, formatearDistancia } from "@/lib/geo-cerca";
import type { PrecisionUbicacion } from "@/types/cerca";

export interface CentroMapa {
  codigoCentro: string;
  nombre: string;
  lat: number;
  lon: number;
  precision: PrecisionUbicacion;
  distanciaKm: number;
}

const ANCHO = 640;
const ALTO = 420;

/**
 * Mapa SVG propio de los centros encontrados: reutiliza d3-geo + TopoJSON
 * (sin teselas ni librerías de mapas nuevas) y encuadra la zona de búsqueda.
 * Es complementario: la lista ordenada por distancia es la vía principal.
 */
export function MapaCerca({
  origen,
  radioKm,
  centros,
  className,
}: {
  origen: { lat: number; lon: number; nombre: string };
  radioKm: number;
  centros: CentroMapa[];
  className?: string;
}) {
  const datos = React.useMemo(() => {
    const anillo = circuloGeoJson(origen.lat, origen.lon, radioKm);
    const puntosEncuadre: [number, number][] = [
      [origen.lon, origen.lat],
      ...anillo,
      ...centros.map((c) => [c.lon, c.lat] as [number, number]),
    ];
    const proyeccion = crearProyeccionLocal(puntosEncuadre, ANCHO, ALTO);
    const features = getFeaturesMapa();
    const dCírculo = proyeccion.path({
      type: "LineString",
      coordinates: anillo,
    });
    const origenXY = proyeccion.proyecto(origen.lon, origen.lat);
    const centrosXY = centros
      .map((c) => ({ ...c, xy: proyeccion.proyecto(c.lon, c.lat) }))
      .filter((c): c is CentroMapa & { xy: [number, number] } => c.xy !== null);
    return { proyeccion, features, dCírculo, origenXY, centrosXY };
  }, [origen.lat, origen.lon, radioKm, centros]);

  const exactos = centros.filter((c) => c.precision === "centro").length;

  return (
    <figure className={className}>
      <div className="overflow-hidden rounded-[16px] border border-border bg-[var(--surface-soft)]">
        <svg
          viewBox={`0 0 ${ANCHO} ${ALTO}`}
          className="block h-auto w-full"
          role="img"
          aria-label={`Mapa esquemático: ${centros.length} centros a menos de ${radioKm} km de ${origen.nombre}. El círculo discontinuo marca el radio de búsqueda; los puntos son centros (${exactos} con coordenadas exactas y ${centros.length - exactos} con ubicación aproximada).`}
        >
          <rect width={ANCHO} height={ALTO} fill="var(--surface-soft)" />
          <g aria-hidden="true">
            {datos.features.map((f) => {
              const d = datos.proyeccion.path(f);
              if (!d) return null;
              return (
                <path
                  key={f.properties.id}
                  d={d}
                  fill="var(--secondary)"
                  stroke="var(--border)"
                  strokeWidth={0.7}
                />
              );
            })}
            {datos.dCírculo && (
              <path
                d={datos.dCírculo}
                fill="color-mix(in srgb, var(--accent-strong) 7%, transparent)"
                stroke="var(--accent-strong)"
                strokeWidth={1.6}
                strokeDasharray="5 4"
              />
            )}
            {datos.centrosXY.map((c) => (
              <circle
                key={`${c.codigoCentro}-${c.lat}-${c.lon}`}
                cx={c.xy[0]}
                cy={c.xy[1]}
                r={4.2}
                fill={c.precision === "centro" ? "var(--accent-strong)" : "var(--warning)"}
                stroke="var(--surface-solid)"
                strokeWidth={1.2}
              >
                <title>
                  {`${c.nombre} · ${formatearDistancia(c.distanciaKm)} · ${
                    c.precision === "centro"
                      ? "coordenadas del centro"
                      : c.precision === "municipio"
                        ? "ubicación aproximada (municipio)"
                        : "ubicación aproximada (entidad de población)"
                  }`}
                </title>
              </circle>
            ))}
            {datos.origenXY && (
              <>
                <circle
                  cx={datos.origenXY[0]}
                  cy={datos.origenXY[1]}
                  r={8}
                  fill="var(--accent-strong)"
                  opacity={0.2}
                />
                <circle
                  cx={datos.origenXY[0]}
                  cy={datos.origenXY[1]}
                  r={4.8}
                  fill="var(--foreground)"
                  stroke="var(--surface-solid)"
                  strokeWidth={1.5}
                />
              </>
            )}
          </g>
        </svg>
      </div>
      <figcaption className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-foreground" aria-hidden="true" />
          Origen: {origen.nombre}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[var(--accent-strong)]" aria-hidden="true" />
          Coordenadas del centro
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[var(--warning)]" aria-hidden="true" />
          Ubicación aproximada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-0 w-4 border-t-2 border-dashed border-[var(--accent-strong)]"
            aria-hidden="true"
          />
          Radio {radioKm} km (en línea recta)
        </span>
      </figcaption>
    </figure>
  );
}
