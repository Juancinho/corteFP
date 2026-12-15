import { geoConicConformal, geoMercator, geoPath } from "d3-geo";
import type { GeoProjection, GeoPath } from "d3-geo";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { feature } from "topojson-client";

import topoJson from "@/data/spain-ccaa.topo.json";
import type { ComunidadId } from "@/types/fp";

type GeometriaCCAA = Polygon | MultiPolygon;
type FeatureCCAA = Feature<GeometriaCCAA, { id: ComunidadId }>;

export interface FormaMapa {
  id: ComunidadId;
  d: string;
  /** Centroide proyectado en coordenadas del viewBox. */
  centro: [number, number];
}

export interface MapaEspana {
  width: number;
  height: number;
  mainland: FormaMapa[];
  canarias: FormaMapa;
  ceuta: FormaMapa;
  melilla: FormaMapa;
  inset: { x: number; y: number; width: number; height: number; rx: number };
  canariasLabel: { x: number; y: number };
  callouts: {
    ceuta: { chip: { x: number; y: number; width: number; height: number } };
    melilla: { chip: { x: number; y: number; width: number; height: number } };
  };
  umbrales: (maxCiclos: number) => { t2: number; t3: number; t4: number };
}

const VIEW_W = 1000;
const VIEW_H = 760;
const INSET = { x: 14, y: 584, width: 150, height: 158, rx: 24 };

function getFeatures(): FeatureCCAA[] {
  const topologia = topoJson as unknown as { objects: { ccaa: unknown } };
  const coleccion = feature(topologia as never, topologia.objects.ccaa as never) as unknown as
    | FeatureCollection<GeometriaCCAA, { id: ComunidadId }>
    | FeatureCCAA;
  return "features" in coleccion ? coleccion.features : [coleccion];
}

let cacheMapa: MapaEspana | null = null;

/**
 * Proyecta las 19 geometrías una sola vez:
 *  - Península + Baleares + Ceuta y Melilla: cónica conforme centrada en España.
 *  - Canarias: proyección propia dentro de un recuadro en la esquina inferior izquierda.
 */
export function getMapaEspana(): MapaEspana {
  if (cacheMapa) return cacheMapa;

  const features = getFeatures();
  const canarias = features.find((f) => f.properties.id === "canarias");
  const ceuta = features.find((f) => f.properties.id === "ceuta");
  const melilla = features.find((f) => f.properties.id === "melilla");
  if (!canarias || !ceuta || !melilla) {
    throw new Error("El TopoJSON de España debe incluir Canarias, Ceuta y Melilla");
  }

  const noCanarias = features.filter((f) => f.properties.id !== "canarias");
  const mainlandProjection = geoConicConformal()
    .parallels([39, 42])
    .rotate([-3.5, 0])
    .fitExtent(
      [
        [44, 18],
        [956, 684],
      ],
      { type: "FeatureCollection", features: noCanarias },
    );
  const mainlandPath = geoPath(mainlandProjection);

  const mainland: FormaMapa[] = noCanarias
    .filter((f) => f.properties.id !== "ceuta" && f.properties.id !== "melilla")
    .map((f) => {
      const d = mainlandPath(f);
      if (!d) throw new Error(`No se pudo proyectar ${f.properties.id}`);
      const [x, y] = mainlandPath.centroid(f);
      return { id: f.properties.id, d, centro: [x, y] };
    });

  const formaCeuta = mainlandPath(ceuta) ?? "";
  const formaMelilla = mainlandPath(melilla) ?? "";
  const centroCeuta = mainlandPath.centroid(ceuta) as [number, number];
  const centroMelilla = mainlandPath.centroid(melilla) as [number, number];

  const canariasProjection = geoMercator().fitExtent(
    [
      [32, 616],
      [146, 728],
    ],
    canarias,
  );
  const canariasPath = geoPath(canariasProjection);
  const canariasD = canariasPath(canarias);
  if (!canariasD) throw new Error("No se pudo proyectar Canarias");
  const [cx, cy] = canariasPath.centroid(canarias);

  cacheMapa = {
    width: VIEW_W,
    height: VIEW_H,
    mainland,
    canarias: { id: "canarias", d: canariasD, centro: [cx, cy] },
    ceuta: { id: "ceuta", d: formaCeuta, centro: centroCeuta },
    melilla: { id: "melilla", d: formaMelilla, centro: centroMelilla },
    inset: INSET,
    canariasLabel: { x: 26, y: 603 },
    callouts: {
      ceuta: { chip: { x: 186, y: 634, width: 84, height: 28 } },
      melilla: { chip: { x: centroMelilla[0] + 16, y: centroMelilla[1] - 24, width: 88, height: 28 } },
    },
    umbrales: (maxCiclos: number) => {
      if (maxCiclos <= 1) return { t2: 2, t3: 3, t4: 4 };
      const t2 = Math.max(2, Math.ceil(maxCiclos * 0.25));
      const t3 = Math.max(t2 + 1, Math.ceil(maxCiclos * 0.55));
      const t4 = Math.max(t3 + 1, t3 + Math.ceil((maxCiclos - t3 + 1) / 2));
      return { t2, t3, t4 };
    },
  };

  return cacheMapa;
}

/** Geometrías de las 19 comunidades (península, Baleares, Canarias, Ceuta y Melilla). */
export function getFeaturesMapa(): FeatureCCAA[] {
  return getFeatures();
}

export interface ProyeccionLocal {
  ancho: number;
  alto: number;
  path: GeoPath;
  proyecto: (lon: number, lat: number) => [number, number] | null;
}

/**
 * Proyección propia para un encuadre local (mapa de «Centros cerca de mí»):
 * encaja los puntos dados en el viewBox. Usa mercator si el ámbito es solo
 * Canarias o mezcla Canarias con península, y cónica conforme en el resto.
 * No añade dependencias: reutiliza d3-geo del mapa principal.
 */
export function crearProyeccionLocal(
  puntos: [number, number][],
  ancho = 640,
  alto = 420,
  padding = 26,
): ProyeccionLocal {
  const validos = puntos.filter(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat));
  const hayCanarias = validos.some(([, lat]) => lat < 30.5);
  const hayPeninsula = validos.some(([, lat]) => lat >= 30.5);

  let proyeccion: GeoProjection;
  if (validos.length === 0) {
    proyeccion = geoMercator()
      .center([-3.5, 40])
      .scale(700)
      .translate([ancho / 2, alto / 2]);
  } else {
    const coleccion: FeatureCollection = {
      type: "FeatureCollection",
      features: validos.map(([lon, lat]) => ({
        type: "Feature",
        properties: {},
        geometry: { type: "Point", coordinates: [lon, lat] },
      })),
    };
    const extent: [[number, number], [number, number]] = [
      [padding, padding],
      [ancho - padding, alto - padding],
    ];
    proyeccion =
      hayCanarias && hayPeninsula
        ? geoMercator().fitExtent(extent, coleccion)
        : hayCanarias
          ? geoMercator().fitExtent(extent, coleccion)
          : geoConicConformal().parallels([39, 42]).rotate([-3.5, 0]).fitExtent(extent, coleccion);
  }

  const path = geoPath(proyeccion);
  return {
    ancho,
    alto,
    path,
    proyecto: (lon, lat) => proyeccion([lon, lat]) ?? null,
  };
}

/** Nivel visual 0–4 de una comunidad según su número de ciclos en la métrica activa. */
export function getNivelMapa(
  ciclos: number,
  tieneDatos: boolean,
  umbrales: { t2: number; t3: number; t4: number },
): 0 | 1 | 2 | 3 | 4 {
  if (!tieneDatos || ciclos <= 0) return 0;
  if (ciclos < umbrales.t2) return 1;
  if (ciclos < umbrales.t3) return 2;
  if (ciclos < umbrales.t4) return 3;
  return 4;
}

/** Etiquetas de la leyenda para los niveles con datos del conjunto actual. */
export function getLeyendaNiveles(
  maxCiclos: number,
): { nivel: 1 | 2 | 3 | 4; label: string }[] {
  if (maxCiclos <= 0) return [];
  const { t2, t3, t4 } = getMapaEspana().umbrales(maxCiclos);
  const niveles: { nivel: 1 | 2 | 3 | 4; label: string }[] = [];
  niveles.push({ nivel: 1, label: t2 - 1 <= 1 ? "1" : `1–${t2 - 1}` });
  if (maxCiclos >= t2) niveles.push({ nivel: 2, label: t3 - 1 <= t2 ? `${t2}` : `${t2}–${t3 - 1}` });
  if (maxCiclos >= t3) niveles.push({ nivel: 3, label: t4 - 1 <= t3 ? `${t3}` : `${t3}–${t4 - 1}` });
  if (maxCiclos >= t4) niveles.push({ nivel: 4, label: `${t4}+` });
  return niveles;
}
