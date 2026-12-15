"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowUpRight,
  Crosshair,
  ExternalLink,
  Info,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  X,
} from "lucide-react";

import { LocalidadCombobox, etiquetaLocalidad } from "@/components/cerca/LocalidadCombobox";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  ESTADO_LABEL,
  GRADO_CORTO,
  GRADO_LABEL,
  MODALIDAD_LABEL,
  TURNO_LABEL,
} from "@/lib/constants";
import { formatEntero, formatNotaCompacta, pluralize } from "@/lib/format";
import { parseRadioKm, redondearCoordenada } from "@/lib/geo-cerca";
import { cn } from "@/lib/utils";
import {
  RADIOS_KM,
  RADIO_POR_DEFECTO,
  type CentroCerca,
  type LocalidadCerca,
  type OfertaCerca,
  type RadioKm,
  type RespuestaCerca,
  type RespuestaLocalidades,
} from "@/types/cerca";
import { FAMILIAS_PROFESIONALES, GRADOS } from "@/types/fp-base";
import type { Grado } from "@/types/fp";

const MapaCerca = dynamic(
  () => import("@/components/cerca/MapaCerca").then((mod) => mod.MapaCerca),
  { ssr: false },
);

const CLAVE_ULTIMA = "cortefp:cerca-ultima-localidad";

const ESTADO_CORTO: Record<OfertaCerca["estado"], string> = {
  con_corte: "Con corte",
  sin_corte_vacantes: "Vacantes",
  por_prioridad: "Por prioridad",
  sin_datos_publicados: "Sin datos",
};

function leerUltimaLocalidad(): LocalidadCerca | null {
  try {
    const raw = window.localStorage.getItem(CLAVE_ULTIMA);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<LocalidadCerca>;
    if (
      typeof data.id === "string" &&
      typeof data.nombre === "string" &&
      typeof data.lat === "number" &&
      typeof data.lon === "number" &&
      (data.tipo === "municipio" || data.tipo === "cp" || data.tipo === "entidad")
    ) {
      return {
        id: data.id,
        tipo: data.tipo,
        nombre: data.nombre,
        provincia: typeof data.provincia === "string" ? data.provincia : "",
        comunidadId: (data.comunidadId as LocalidadCerca["comunidadId"]) ?? null,
        lat: data.lat,
        lon: data.lon,
      };
    }
  } catch {
    // localStorage no disponible o dato corrupto: se ignora.
  }
  return null;
}

function claveCentro(c: Pick<CentroCerca, "comunidadId" | "codigoCentro">): string {
  return `${c.comunidadId}|${c.codigoCentro}`;
}

function textoCorte(oferta: OfertaCerca): { principal: string; escala: string | null; esEstado: boolean } {
  if (oferta.notaMin === null || oferta.notaMax === null) {
    return { principal: ESTADO_CORTO[oferta.estado], escala: null, esEstado: true };
  }
  const principal =
    oferta.notaMin === oferta.notaMax
      ? formatNotaCompacta(oferta.notaMin)
      : `${formatNotaCompacta(oferta.notaMin)}–${formatNotaCompacta(oferta.notaMax)}`;
  return {
    principal,
    escala: oferta.escalaMaxima !== 10 ? `/${oferta.escalaMaxima}` : null,
    esEstado: false,
  };
}

function subtituloLugar(localidad: string, provincia: string, comunidad: string): string {
  const partes: string[] = [];
  if (localidad.trim()) partes.push(localidad);
  if (provincia.trim() && provincia.trim().toLowerCase() !== localidad.trim().toLowerCase()) {
    partes.push(provincia);
  }
  if (
    comunidad.trim() &&
    comunidad.trim().toLowerCase() !== provincia.trim().toLowerCase() &&
    comunidad.trim().toLowerCase() !== localidad.trim().toLowerCase()
  ) {
    partes.push(comunidad);
  }
  return partes.join(", ");
}

export function CercaExplorer() {
  const [origen, setOrigen] = React.useState<LocalidadCerca | null>(null);
  const [radio, setRadio] = React.useState<RadioKm>(RADIO_POR_DEFECTO);
  const [grado, setGrado] = React.useState<Grado | null>(null);
  const [familia, setFamilia] = React.useState<string | null>(null);
  const [texto, setTexto] = React.useState("");
  const [qAplicada, setQAplicada] = React.useState("");
  const [resultado, setResultado] = React.useState<RespuestaCerca | null>(null);
  const [acumulados, setAcumulados] = React.useState<CentroCerca[]>([]);
  const [cargando, setCargando] = React.useState(false);
  const [cargandoMas, setCargandoMas] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [urlLista, setUrlLista] = React.useState(false);
  const [ubicando, setUbicando] = React.useState(false);
  const [geoMensaje, setGeoMensaje] = React.useState<string | null>(null);
  const [ultima, setUltima] = React.useState<LocalidadCerca | null>(null);
  const [mostrarMapa, setMostrarMapa] = React.useState(false);

  const abortRef = React.useRef<AbortController | null>(null);
  const cacheLocalidadesRef = React.useRef(new Map<string, LocalidadCerca>());

  const resolverLocalidadPorId = React.useCallback(async (id: string): Promise<LocalidadCerca | null> => {
    const cache = cacheLocalidadesRef.current;
    if (cache.has(id)) return cache.get(id) ?? null;
    try {
      const res = await fetch(`/api/localidades?id=${encodeURIComponent(id)}`, {
        headers: { accept: "application/json" },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as RespuestaLocalidades;
      const loc = data.items?.[0] ?? null;
      if (loc) cache.set(id, loc);
      return loc;
    } catch {
      return null;
    }
  }, []);

  const ejecutarCarga = React.useCallback(
    async (
      loc: LocalidadCerca,
      opciones: {
        radio: RadioKm;
        grado: Grado | null;
        familia: string | null;
        q: string;
        pagina: number;
        acumular: boolean;
      },
    ) => {
      if (!opciones.acumular) {
        abortRef.current?.abort();
      }
      const controller = new AbortController();
      if (!opciones.acumular) abortRef.current = controller;

      if (opciones.acumular) setCargandoMas(true);
      else setCargando(true);
      setError(null);

      const params = new URLSearchParams({
        loc: loc.id,
        radio: String(opciones.radio),
        pagina: String(opciones.pagina),
      });
      if (opciones.grado) params.set("grado", opciones.grado);
      if (opciones.familia) params.set("familia", opciones.familia);
      if (opciones.q) params.set("q", opciones.q);

      try {
        const res = await fetch(`/api/cerca?${params.toString()}`, {
          signal: controller.signal,
          headers: { accept: "application/json" },
        });
        const data = (await res.json()) as RespuestaCerca & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "No se pudo completar la búsqueda.");
        }
        setResultado(data);
        setAcumulados((prev) => {
          if (!opciones.acumular) return data.centros;
          const vistos = new Set(prev.map(claveCentro));
          return [...prev, ...data.centros.filter((c) => !vistos.has(claveCentro(c)))];
        });
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError(
          (err as Error).message ||
            "No se pudo completar la búsqueda. Comprueba tu conexión e inténtalo de nuevo.",
        );
        if (!opciones.acumular) {
          setResultado(null);
          setAcumulados([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          if (opciones.acumular) setCargandoMas(false);
          else setCargando(false);
        }
      }
    },
    [],
  );

  // Debounce del texto libre para no lanzar una petición por tecla.
  React.useEffect(() => {
    const timer = window.setTimeout(() => setQAplicada(texto.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [texto]);

  // Carga inicial: estado desde la URL y última localidad guardada (nunca GPS).
  React.useEffect(() => {
    let vivo = true;
    const params = new URLSearchParams(window.location.search);
    const radioIni = parseRadioKm(params.get("radio"));
    const gradoRaw = params.get("grado");
    const gradoIni = gradoRaw && (GRADOS as readonly string[]).includes(gradoRaw) ? (gradoRaw as Grado) : null;
    const familiaRaw = params.get("familia");
    const familiaIni =
      familiaRaw && (FAMILIAS_PROFESIONALES as readonly string[]).includes(familiaRaw)
        ? familiaRaw
        : null;
    const qIni = params.get("q") ?? "";
    const locId = params.get("loc");
    const guardada = leerUltimaLocalidad();

    /* eslint-disable react-hooks/set-state-in-effect */
    setRadio(radioIni);
    setGrado(gradoIni);
    setFamilia(familiaIni);
    setTexto(qIni);
    setQAplicada(qIni.trim());
    if (guardada) setUltima(guardada);
    setUrlLista(true);
    /* eslint-enable react-hooks/set-state-in-effect */

    if (locId) {
      void resolverLocalidadPorId(locId).then((loc) => {
        if (!vivo) return;
        if (loc) {
          setOrigen(loc);
        } else {
          setError("No encontramos esa localidad en nuestra tabla. Busca de nuevo por nombre o código postal.");
        }
      });
    }

    const onParams = (event: Event) => {
      const qs = (event as CustomEvent<string>).detail ?? "";
      const nuevos = new URLSearchParams(qs);
      const id = nuevos.get("loc");
      setRadio(parseRadioKm(nuevos.get("radio")));
      const g = nuevos.get("grado");
      setGrado(g && (GRADOS as readonly string[]).includes(g) ? (g as Grado) : null);
      const f = nuevos.get("familia");
      setFamilia(f && (FAMILIAS_PROFESIONALES as readonly string[]).includes(f) ? f : null);
      const q = nuevos.get("q") ?? "";
      setTexto(q);
      setQAplicada(q.trim());
      if (!id) {
        setOrigen(null);
        setResultado(null);
        setAcumulados([]);
      } else {
        void resolverLocalidadPorId(id).then((loc) => {
          if (loc) setOrigen(loc);
        });
      }
    };
    window.addEventListener("cortefp:urlparams", onParams);
    return () => {
      vivo = false;
      window.removeEventListener("cortefp:urlparams", onParams);
    };
  }, [resolverLocalidadPorId]);

  // Cada cambio de origen, radio o filtros recarga desde la página 1. Se difiere
  // al siguiente tick para no encadenar setState síncrono dentro del efecto.
  React.useEffect(() => {
    if (!origen) return;
    const timer = window.setTimeout(() => {
      void ejecutarCarga(origen, {
        radio,
        grado,
        familia,
        q: qAplicada,
        pagina: 1,
        acumular: false,
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [origen, radio, grado, familia, qAplicada, ejecutarCarga]);

  // La URL es el estado compartible: localidad (id), radio y filtros.
  React.useEffect(() => {
    if (!urlLista || typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (origen) params.set("loc", origen.id);
    if (radio !== RADIO_POR_DEFECTO) params.set("radio", String(radio));
    if (grado) params.set("grado", grado);
    if (familia) params.set("familia", familia);
    if (qAplicada) params.set("q", qAplicada);
    const qs = params.toString();
    window.history.replaceState(null, "", `/cerca${qs ? `?${qs}` : ""}`);
  }, [urlLista, origen, radio, grado, familia, qAplicada]);

  const seleccionarLocalidad = React.useCallback((loc: LocalidadCerca) => {
    setOrigen(loc);
    setError(null);
    setGeoMensaje(null);
    setMostrarMapa(false);
    setUltima(loc);
    try {
      window.localStorage.setItem(CLAVE_ULTIMA, JSON.stringify(loc));
    } catch {
      // Sin almacenamiento persistente: la búsqueda funciona igual.
    }
  }, []);

  const olvidarUltima = React.useCallback(() => {
    try {
      window.localStorage.removeItem(CLAVE_ULTIMA);
    } catch {
      // nada que borrar
    }
    setUltima(null);
  }, []);

  const cambiarLocalidad = React.useCallback(() => {
    abortRef.current?.abort();
    setOrigen(null);
    setResultado(null);
    setAcumulados([]);
    setError(null);
    setGeoMensaje(null);
    setMostrarMapa(false);
  }, []);

  const restablecerFiltros = React.useCallback(() => {
    setGrado(null);
    setFamilia(null);
    setTexto("");
    setQAplicada("");
  }, []);

  const usarMiUbicacion = React.useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoMensaje("Tu navegador no permite geolocalización. Busca por localidad o código postal.");
      return;
    }
    setUbicando(true);
    setGeoMensaje(null);
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        // Redondeo a 3 decimales (~100 m) antes de salir del navegador. La URL y
        // el almacenamiento local solo guardan el municipio resuelto, no el GPS.
        const lat = redondearCoordenada(posicion.coords.latitude, 3);
        const lon = redondearCoordenada(posicion.coords.longitude, 3);
        void (async () => {
          try {
            const res = await fetch(`/api/localidades?lat=${lat}&lon=${lon}`, {
              headers: { accept: "application/json" },
            });
            const data = (await res.json()) as RespuestaLocalidades & { error?: string };
            const cercano = data.items?.[0];
            if (!res.ok || !cercano) {
              setGeoMensaje(
                "No hemos podido situar tu municipio. Busca por localidad o código postal.",
              );
              return;
            }
            seleccionarLocalidad(cercano);
            setGeoMensaje(
              `Ubicación aproximada: ${cercano.nombre} (${cercano.provincia}). Usamos el centro del municipio; tu posición no se guarda.`,
            );
          } catch {
            setGeoMensaje("No se pudo resolver tu ubicación. Busca por localidad o código postal.");
          } finally {
            setUbicando(false);
          }
        })();
      },
      (fallo) => {
        setUbicando(false);
        setGeoMensaje(
          fallo.code === 1
            ? "No diste permiso de ubicación. Puedes buscar por localidad o código postal."
            : "No se pudo obtener tu ubicación. Busca por localidad o código postal.",
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }, [seleccionarLocalidad]);

  const verMas = React.useCallback(() => {
    if (!origen || !resultado || cargandoMas) return;
    void ejecutarCarga(origen, {
      radio,
      grado,
      familia,
      q: qAplicada,
      pagina: resultado.totales.pagina + 1,
      acumular: true,
    });
  }, [origen, resultado, cargandoMas, ejecutarCarga, radio, grado, familia, qAplicada]);

  const filtrosActivos = Boolean(grado || familia || qAplicada);
  const totales = resultado?.totales;
  const restantes = totales ? Math.max(0, totales.centrosEnRadio - acumulados.length) : 0;

  return (
    <div>
      {/* Panel de búsqueda */}
      <section
        aria-label="Buscar centros por localidad y radio"
        className="rounded-[18px] border border-border bg-card p-4 sm:p-5"
      >
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div className="min-w-0">
            <LocalidadCombobox
              onSelect={seleccionarLocalidad}
              onClear={cambiarLocalidad}
              selectedLabel={origen ? etiquetaLocalidad(origen) : null}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={usarMiUbicacion}
              disabled={ubicando}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-[var(--surface-soft)] px-4 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70"
            >
              {ubicando ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Crosshair className="size-4 text-[var(--accent-strong)]" aria-hidden="true" />
              )}
              {ubicando ? "Obteniendo ubicación…" : "Usar mi ubicación"}
            </button>
            <p className="max-w-[260px] text-[10.5px] leading-snug text-muted-foreground">
              Opcional. Solo para encontrar tu municipio; no guardamos tu posición.
            </p>
          </div>
        </div>

        <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted-foreground" aria-live="polite">
          {geoMensaje ??
            "Escribe un municipio o código postal, o pulsa «Usar mi ubicación». No hace falta cuenta ni permiso de ubicación."}
        </p>

        {origen && (
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl bg-[color-mix(in_srgb,var(--accent-strong)_6%,transparent)] px-3.5 py-2.5 text-[12.5px]">
            <MapPin className="size-4 shrink-0 text-[var(--accent-strong)]" aria-hidden="true" />
            <span className="min-w-0">
              <span className="font-medium text-foreground">Buscando cerca de {origen.nombre}</span>
              {origen.provincia ? (
                <span className="text-muted-foreground"> · {origen.provincia}</span>
              ) : null}
            </span>
            <button
              type="button"
              onClick={cambiarLocalidad}
              className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[var(--accent-strong)] transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Cambiar
            </button>
          </div>
        )}

        {!origen && ultima && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-secondary/60 px-3.5 py-2.5 text-[12.5px]">
            <span className="text-muted-foreground">Última búsqueda:</span>
            <button
              type="button"
              onClick={() => seleccionarLocalidad(ultima)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-[var(--surface-solid)] px-3 text-[12.5px] font-medium text-foreground transition-colors hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Continuar con {ultima.nombre}
            </button>
            <button
              type="button"
              onClick={olvidarUltima}
              className="inline-flex min-h-8 items-center gap-1 rounded-full px-2 text-[11.5px] text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <X className="size-3.5" aria-hidden="true" />
              Olvidar
            </button>
          </div>
        )}

        <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p id="cerca-radio-label" className="mb-1.5 text-[11.5px] font-medium text-[var(--ink-soft)]">
              Radio (en línea recta)
            </p>
            <ToggleGroup
              type="single"
              value={String(radio)}
              aria-labelledby="cerca-radio-label"
              onValueChange={(valor) => {
                if (valor) setRadio(parseRadioKm(valor));
              }}
              className="flex flex-wrap justify-start gap-1"
            >
              {RADIOS_KM.map((km) => (
                <ToggleGroupItem
                  key={km}
                  value={String(km)}
                  aria-label={`Radio de ${km} kilómetros`}
                  className="h-9 min-w-[58px] flex-1 rounded-full border border-border px-3 text-[12.5px] font-medium data-[state=on]:bg-foreground data-[state=on]:text-background sm:flex-none"
                >
                  {km} km
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="lg:col-span-2">
            <p id="cerca-grado-label" className="mb-1.5 text-[11.5px] font-medium text-[var(--ink-soft)]">
              Nivel
            </p>
            <ToggleGroup
              type="single"
              value={grado ?? "todos"}
              aria-labelledby="cerca-grado-label"
              onValueChange={(valor) => {
                setGrado(!valor || valor === "todos" ? null : (valor as Grado));
              }}
              className="flex flex-wrap justify-start gap-1"
            >
              <ToggleGroupItem
                value="todos"
                aria-label="Todos los niveles"
                className="h-9 rounded-full border border-border px-3 text-[12.5px] font-medium data-[state=on]:bg-foreground data-[state=on]:text-background"
              >
                Todos
              </ToggleGroupItem>
              {GRADOS.map((g) => (
                <ToggleGroupItem
                  key={g}
                  value={g}
                  aria-label={GRADO_LABEL[g]}
                  className="h-9 rounded-full border border-border px-3 text-[12.5px] font-medium data-[state=on]:bg-foreground data-[state=on]:text-background"
                >
                  {GRADO_CORTO[g]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="cerca-familia"
              className="mb-1.5 block text-[11.5px] font-medium text-[var(--ink-soft)]"
            >
              Familia profesional
            </label>
            <select
              id="cerca-familia"
              value={familia ?? ""}
              onChange={(event) => setFamilia(event.target.value || null)}
              className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[16px] text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 sm:text-[13px]"
            >
              <option value="">Todas las familias</option>
              {FAMILIAS_PROFESIONALES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="relative min-w-0 flex-1 sm:max-w-[420px]">
            <label
              htmlFor="cerca-texto"
              className="mb-1.5 block text-[11.5px] font-medium text-[var(--ink-soft)]"
            >
              Centro o ciclo (opcional)
            </label>
            <Search
              className="pointer-events-none absolute bottom-3.5 left-3.5 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="cerca-texto"
              type="text"
              value={texto}
              onChange={(event) => setTexto(event.target.value)}
              placeholder="Ej.: IES, enfermería, soldadura…"
              autoComplete="off"
              spellCheck={false}
              className="h-11 w-full rounded-xl border border-input bg-card pr-3 pl-10 text-[16px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 sm:text-[13.5px]"
            />
          </div>
          {filtrosActivos && (
            <button
              type="button"
              onClick={restablecerFiltros}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 self-start rounded-full border border-border px-3.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none sm:self-auto"
            >
              <X className="size-3.5" aria-hidden="true" />
              Quitar filtros
            </button>
          )}
        </div>
      </section>

      {/* Estado inicial sin localidad */}
      {!origen && !error && (
        <section className="mt-6 rounded-[18px] border border-dashed border-border bg-[var(--surface-soft)] p-6 text-center sm:p-10">
          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-card text-[var(--accent-strong)]">
            <MapPin className="size-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-[22px] leading-tight font-semibold tracking-[-0.025em] text-foreground sm:text-[26px]">
            ¿Qué centros de FP tienes cerca?
          </h2>
          <p className="mx-auto mt-2 max-w-[560px] text-[13.5px] leading-relaxed text-muted-foreground">
            Elige una localidad o un código postal y un radio de 10, 25, 50 o 100 km. Buscamos en
            todas las comunidades autónomas, porque cerca de una frontera puedes tener un centro
            más próximo en la comunidad vecina.
          </p>
          <p className="mx-auto mt-2 max-w-[560px] text-[12px] leading-relaxed text-muted-foreground">
            Las distancias son en línea recta desde el centro de tu localidad. Cuando un centro no
            publica sus coordenadas exactas, usamos la ubicación aproximada de su municipio o
            entidad de población y lo indicamos en cada resultado.
          </p>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-[16px] border border-[var(--warning-border)] bg-[var(--warning-bg)] px-4 py-3.5 text-[13px] leading-relaxed text-[var(--warning)]"
        >
          <strong className="font-semibold">No hemos podido completar la búsqueda.</strong> {error}
        </div>
      )}

      {/* Resultados */}
      {origen && (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_372px]">
          <section aria-label="Resultados" aria-busy={cargando} className="min-w-0">
            <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-[22px] leading-tight font-semibold tracking-[-0.025em] text-foreground sm:text-[26px]">
                  Centros a menos de {radio} km
                </h2>
                <p
                  role="status"
                  aria-live="polite"
                  className="tnum mt-1 text-[12.5px] leading-relaxed text-muted-foreground"
                >
                  {cargando && !resultado
                    ? "Buscando centros con notas cargadas…"
                    : resultado
                      ? totales && totales.centrosEnRadio > 0
                        ? `${pluralize(totales.centrosEnRadio, "centro", "centros")} con ofertas a menos de ${radio} km de ${origen.nombre}. ${acumulados.length < totales.centrosEnRadio ? `Mostrando ${formatEntero(acumulados.length)}.` : "Los ves todos."}`
                        : `Ningún centro con ofertas cumple estos criterios a menos de ${radio} km de ${origen.nombre}.`
                      : null}
                </p>
              </div>
              {cargando && resultado && (
                <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  Actualizando…
                </span>
              )}
            </div>

            {cargando && !resultado && (
              <ul className="space-y-3" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="rounded-[16px] border border-border bg-card p-5">
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="mt-2 h-3.5 w-1/3" />
                    <Skeleton className="mt-4 h-4 w-full" />
                    <Skeleton className="mt-2 h-4 w-5/6" />
                  </li>
                ))}
              </ul>
            )}

            {resultado && !error && resultado.totales.centrosEnRadio === 0 && (
              <div className="rounded-[16px] border border-dashed border-border bg-[var(--surface-soft)] p-6 text-center sm:p-8">
                <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
                  Sin resultados en {radio} km
                </h3>
                <p className="mx-auto mt-1.5 max-w-[460px] text-[13px] leading-relaxed text-muted-foreground">
                  {filtrosActivos
                    ? "Prueba a quitar algún filtro o a ampliar el radio de búsqueda."
                    : "No hay centros con notas cargadas en ese radio. Puedes ampliar el radio; recuerda que algunos centros aún no tienen coordenadas publicadas y no entran en el cálculo."}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {radio < 100 && (
                    <button
                      type="button"
                      onClick={() => {
                        const siguiente = RADIOS_KM.find((km) => km > radio) ?? 100;
                        setRadio(siguiente);
                      }}
                      className="cta-button cta-primary"
                    >
                      Ampliar a {RADIOS_KM.find((km) => km > radio) ?? 100} km
                    </button>
                  )}
                  {filtrosActivos && (
                    <button type="button" onClick={restablecerFiltros} className="cta-button cta-ghost">
                      Quitar filtros
                    </button>
                  )}
                </div>
              </div>
            )}

            {acumulados.length > 0 && (
              <ul className="space-y-3">
                {acumulados.map((centro) => {
                  const enlaceFichaBase = `/comunidades/${centro.comunidadId}`;
                  const urlOSM = `https://www.openstreetmap.org/?mlat=${centro.lat}&mlon=${centro.lon}#map=16/${centro.lat}/${centro.lon}`;
                  const urlRuta = `https://www.google.com/maps/dir/?api=1&origin=${origen.lat},${origen.lon}&destination=${centro.lat},${centro.lon}`;
                  const lugar = subtituloLugar(
                    centro.localidad,
                    centro.provincia,
                    centro.comunidadNombre,
                  );
                  return (
                    <li key={claveCentro(centro)}>
                      <article className="rounded-[16px] border border-border bg-card p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display text-[16.5px] leading-snug font-semibold tracking-[-0.02em] text-foreground sm:text-[18px]">
                              {centro.nombre}
                            </h3>
                            <p className="mt-0.5 flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
                              <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                {lugar}
                                {centro.codigoCentro && !centro.codigoCentro.startsWith("EDU-") ? (
                                  <span className="tnum"> · Cód. {centro.codigoCentro}</span>
                                ) : null}
                              </span>
                            </p>
                          </div>
                          <span className="tnum inline-flex shrink-0 items-center rounded-full bg-secondary px-2.5 py-1 text-[12px] font-semibold text-foreground">
                            {parseFloat(centro.distanciaKm.toFixed(1)).toLocaleString("es-ES", {
                              minimumFractionDigits: 1,
                              maximumFractionDigits: 1,
                            })}{" "}
                            km
                          </span>
                        </div>

                        {centro.precision !== "centro" && (
                          <p className="mt-2 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[var(--warning)]">
                            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              Ubicación aproximada
                              {centro.precision === "municipio"
                                ? " (centro del municipio)"
                                : " (entidad de población)"}
                              : la distancia es orientativa y no corresponde a la dirección exacta
                              del centro.
                            </span>
                          </p>
                        )}

                        <ul className="mt-3 divide-y divide-border border-t border-border">
                          {centro.ofertas.map((oferta) => {
                            const corte = textoCorte(oferta);
                            return (
                              <li
                                key={`${oferta.registroId}-${oferta.ciclo}-${oferta.modalidad}-${oferta.turno}`}
                                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 py-2.5"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] leading-snug text-muted-foreground">
                                    <span className="font-medium text-[var(--ink-soft)]">
                                      {GRADO_CORTO[oferta.grado]}
                                    </span>{" "}
                                    · {oferta.familiaProfesional}
                                  </p>
                                  <p className="mt-0.5 text-[13.5px] leading-snug font-medium text-foreground">
                                    {oferta.ciclo}
                                  </p>
                                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                                    {MODALIDAD_LABEL[oferta.modalidad]} · {TURNO_LABEL[oferta.turno]} ·{" "}
                                    {oferta.curso}
                                    {oferta.vias > 1
                                      ? ` · ${pluralize(oferta.vias, "vía/cupo", "vías/cupos")}`
                                      : ""}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-3">
                                  <span className="text-right">
                                    <span
                                      className={cn(
                                        "tnum block leading-none",
                                        corte.esEstado
                                          ? "text-[11.5px] font-medium text-muted-foreground"
                                          : "text-[17px] font-semibold tracking-[-0.02em] text-foreground",
                                      )}
                                      title={
                                        corte.esEstado
                                          ? ESTADO_LABEL[oferta.estado]
                                          : `Nota de corte${
                                              oferta.vias > 1
                                                ? ` entre las ${oferta.vias} vías/cupos agrupados`
                                                : ""
                                            }`
                                      }
                                    >
                                      {corte.principal}
                                      {corte.escala && (
                                        <span className="ml-0.5 text-[10.5px] font-medium text-muted-foreground">
                                          {corte.escala}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                  <Link
                                    href={`${enlaceFichaBase}?registro=${encodeURIComponent(oferta.registroId)}`}
                                    prefetch={false}
                                    className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border px-3 text-[12px] font-medium text-[var(--accent-strong)] transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                                    aria-label={`Ver ficha de ${oferta.ciclo} en ${centro.nombre}`}
                                  >
                                    Ver ficha
                                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                                  </Link>
                                </div>
                              </li>
                            );
                          })}
                        </ul>

                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] font-medium">
                          <a
                            href={urlOSM}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-8 items-center gap-1.5 text-[var(--accent-strong)] underline-offset-4 hover:underline"
                            aria-label={`Abrir la ubicación de ${centro.nombre} en OpenStreetMap`}
                          >
                            <MapPin className="size-3.5" aria-hidden="true" />
                            Ver en OpenStreetMap
                            <ExternalLink className="size-3.5" aria-hidden="true" />
                          </a>
                          <a
                            href={urlRuta}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-8 items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                            aria-label={`Cómo llegar desde ${origen.nombre} a ${centro.nombre} en Google Maps`}
                          >
                            <Navigation className="size-3.5" aria-hidden="true" />
                            Cómo llegar
                          </a>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
            )}

            {resultado && totales && totales.hayMas && (
              <div className="mt-4 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={verMas}
                  disabled={cargandoMas}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-card px-5 text-[13px] font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70"
                >
                  {cargandoMas && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                  {cargandoMas
                    ? "Cargando más centros…"
                    : `Ver más centros (quedan ${formatEntero(restantes)})`}
                </button>
                <p className="text-[11.5px] text-muted-foreground">
                  Página {totales.pagina} de {totales.paginas} · ordenados por distancia en línea
                  recta
                </p>
              </div>
            )}

            <p className="mt-4 text-[11.5px] leading-relaxed text-muted-foreground">
              Distancias calculadas en línea recta (fórmula de haversine) desde el centro de la
              localidad de origen. No tienen en cuenta carreteras, transporte público, mar ni
              fronteras. Las notas de corte de comunidades distintas pueden usar escalas o baremos
              distintos: se muestra siempre la escala original de cada registro.
            </p>
          </section>

          {/* Panel lateral: mapa y transparencia */}
          <aside className="space-y-4 lg:sticky lg:top-[calc(5rem+env(safe-area-inset-top))]">
            {resultado && acumulados.length > 0 && (
              <div className="rounded-[16px] border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-foreground">
                    Mapa de la zona
                  </h2>
                  <button
                    type="button"
                    onClick={() => setMostrarMapa((v) => !v)}
                    aria-expanded={mostrarMapa}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <MapIcon className="size-3.5" aria-hidden="true" />
                    {mostrarMapa ? "Ocultar mapa" : "Ver mapa"}
                  </button>
                </div>
                {mostrarMapa ? (
                  <div className="mt-3">
                    <MapaCerca
                      origen={{ lat: origen.lat, lon: origen.lon, nombre: origen.nombre }}
                      radioKm={radio}
                      centros={acumulados.map((c) => ({
                        codigoCentro: c.codigoCentro,
                        nombre: c.nombre,
                        lat: c.lat,
                        lon: c.lon,
                        precision: c.precision,
                        distanciaKm: c.distanciaKm,
                      }))}
                    />
                    <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                      El mapa muestra {pluralize(acumulados.length, "centro", "centros")} de{" "}
                      {formatEntero(totales?.centrosEnRadio ?? acumulados.length)}. Pulsa «Ver más
                      centros» para añadir el resto a la lista y al mapa. Situación esquemática: no
                      es un mapa de navegación.
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
                    Sitúa los centros y el radio de búsqueda sobre el mapa esquemático de España.
                    Se carga solo al pulsar «Ver mapa».
                  </p>
                )}
              </div>
            )}

            {resultado && (
              <details className="rounded-[16px] border border-border bg-card p-4 open:pb-4" open>
                <summary className="cursor-pointer text-[13px] font-semibold tracking-[-0.01em] text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none">
                  Cobertura y cómo calculamos las distancias
                </summary>
                <div className="mt-2.5 space-y-2.5 text-[12px] leading-relaxed text-muted-foreground">
                  <p>
                    <strong className="font-medium text-foreground">
                      {formatEntero(resultado.cobertura.conUbicacion)} de{" "}
                      {formatEntero(resultado.cobertura.centros)} centros
                    </strong>{" "}
                    tienen ubicación: {formatEntero(resultado.cobertura.exactos)} con coordenadas
                    publicadas del centro y{" "}
                    {formatEntero(resultado.cobertura.municipio + resultado.cobertura.entidad)} con
                    ubicación aproximada (centro del municipio o entidad de población).{" "}
                    {resultado.cobertura.sinUbicacion > 0
                      ? `${pluralize(resultado.cobertura.sinUbicacion, "centro", "centros")} sin coordenadas no aparecen en el filtro por distancia.`
                      : "Todos los centros tienen alguna ubicación."}
                  </p>
                  <p>
                    La distancia es ortodrómica (haversine) en línea recta. Un centro a 12 km en
                    línea recta puede estar bastante más lejos por carretera. En Canarias, Baleares,
                    Ceuta y Melilla el radio puede incluir puntos separados por mar.
                  </p>
                  <p>
                    Fuentes: municipios y códigos postales del INE (Callejero del Censo Electoral);
                    coordenadas aproximadas de municipios y entidades de GeoNames (CC BY 4.0) y del
                    geolocalizador del SCNE; coordenadas exactas de centros publicadas por la Xunta
                    de Galicia.{" "}
                    <Link
                      href="/fuentes"
                      prefetch={false}
                      className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-[var(--accent-strong)]"
                    >
                      Ver fuentes oficiales
                    </Link>
                    .
                  </p>
                </div>
              </details>
            )}

            {!resultado && (
              <div className="rounded-[16px] border border-border bg-[var(--surface-soft)] p-4 text-[12px] leading-relaxed text-muted-foreground">
                <p className="flex items-start gap-2">
                  <Info className="mt-0.5 size-4 shrink-0 text-[var(--accent-strong)]" aria-hidden="true" />
                  <span>
                    Buscamos en las 16 comunidades con notas de corte cargadas. Asturias,
                    Extremadura y País Vasco no publican listados abiertos de notas, así que no
                    tienen centros que mostrar aquí.
                  </span>
                </p>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
