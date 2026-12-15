"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  Bookmark,
  ChevronDown,
  Compass,
  GitCompareArrows,
  GraduationCap,
  Map as MapIcon,
  MapPinned,
  Search,
} from "lucide-react";
import { Button as GlassButton, Glass } from "glisse";

import { BrandMark, BrandWordmark } from "@/components/layout/Brand";
import {
  PanelCiclos,
  PanelComunidades,
  PanelExplorar,
} from "@/components/layout/NavPanels";
import { PrefetchLink } from "@/components/layout/PrefetchLink";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { MAX_COMPARE, useCompare } from "@/components/providers/CompareProvider";
import { useSearch } from "@/components/search/GlobalSearch";
import {
  etiquetaContadorComparador,
  getComunidadActiva,
  getSeccionActiva,
  MI_LISTA_DISPONIBLE,
  NAV_PRINCIPAL,
  RUTA_MI_LISTA,
  type SeccionNav,
} from "@/lib/nav";
import { cn } from "@/lib/utils";

type PanelId = "comunidades" | "ciclos" | "explorar";

const ICONOS_NAV: Record<SeccionNav, LucideIcon> = {
  mapa: MapIcon,
  comunidades: MapPinned,
  ciclos: GraduationCap,
  comparar: GitCompareArrows,
};

interface EstadoPildora {
  x: number;
  w: number;
  visible: boolean;
  ready: boolean;
}

const PILDORA_INICIAL: EstadoPildora = { x: 0, w: 0, visible: false, ready: false };

/** Foco visible coherente en todos los controles de la barra y sus paneles. */
const FOCO_ANILLO = "outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const CLASES_MI_LISTA =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-strong)] text-[13px] font-semibold text-white shadow-[0_8px_18px_-12px_color-mix(in_srgb,var(--accent-strong)_80%,transparent)] transition-[transform,background-color,opacity] hover:bg-[color-mix(in_srgb,var(--accent-strong)_88%,#000)] focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.97] sm:w-auto sm:px-3 dark:text-neutral-950 dark:hover:bg-[color-mix(in_srgb,var(--accent-strong)_88%,#fff)]";

/**
 * Botón azul «Mi lista». La ruta /mi-lista aún no existe en este worktree
 * (la implementa la mejora de lista personal): mientras `MI_LISTA_DISPONIBLE`
 * sea false se muestra deshabilitado y nunca provoca un 404.
 */
function BotonMiLista({ onNavigate }: { onNavigate: () => void }) {
  const contenido = (
    <>
      <Bookmark className="size-4" strokeWidth={1.75} aria-hidden="true" />
      <span className="hidden sm:inline">Mi lista</span>
    </>
  );

  if (!MI_LISTA_DISPONIBLE) {
    return (
      <span title="Mi lista · próximamente" className="inline-flex shrink-0">
        <button
          type="button"
          disabled
          aria-label="Mi lista (próximamente)"
          className={cn(CLASES_MI_LISTA, "cursor-not-allowed opacity-50 active:scale-100")}
        >
          {contenido}
        </button>
      </span>
    );
  }

  return (
    <PrefetchLink
      href={RUTA_MI_LISTA}
      onClick={onNavigate}
      aria-label="Mi lista"
      className={cn(CLASES_MI_LISTA, FOCO_ANILLO)}
    >
      {contenido}
    </PrefetchLink>
  );
}

function PanelFlotante({
  id,
  etiqueta,
  className,
  onKeyDown,
  children,
}: {
  id: string;
  etiqueta: string;
  className?: string;
  onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  children: React.ReactNode;
}) {
  return (
    <div
      id={id}
      role="region"
      aria-label={etiqueta}
      onKeyDown={onKeyDown}
      className={cn(
        "pointer-events-auto absolute inset-x-0 top-[calc(100%+0.5rem)] z-50 origin-top animate-in fade-in-0 slide-in-from-top-1 duration-150",
        className,
      )}
    >
      <Glass
        variant="regular"
        className="overflow-hidden rounded-[26px] p-0"
        style={{ borderRadius: 26 }}
      >
        {children}
      </Glass>
    </div>
  );
}

export function FloatingNavbar({ catalogoTotal }: { catalogoTotal?: number }) {
  const pathname = usePathname();
  const { openSearch, prefetchSearch } = useSearch();
  const { items: compareItems, hydrated } = useCompare();

  const seccionActiva = getSeccionActiva(pathname);
  const comunidadActiva = getComunidadActiva(pathname);
  const compararCantidad = hydrated ? compareItems.length : 0;

  const [panel, setPanel] = React.useState<PanelId | null>(null);
  const [pildora, setPildora] = React.useState<EstadoPildora>(PILDORA_INICIAL);

  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const navRef = React.useRef<HTMLUListElement>(null);
  const enlacesRef = React.useRef<Map<SeccionNav, HTMLLIElement>>(new Map());
  const focoPendienteRef = React.useRef<PanelId | null>(null);

  const cerrarPanel = React.useCallback(() => setPanel(null), []);

  const registrarEnlace = (id: SeccionNav) => (elemento: HTMLLIElement | null) => {
    if (elemento) enlacesRef.current.set(id, elemento);
    else enlacesRef.current.delete(id);
  };

  const enfocarPrimerEnlace = React.useCallback((id: PanelId) => {
    const contenedor = document.getElementById(`nav-panel-${id}`);
    const primero = contenedor?.querySelector<HTMLElement>(
      'a[href], button:not([disabled]), summary',
    );
    primero?.focus();
  }, []);

  const alternarPanel = React.useCallback((id: PanelId) => {
    focoPendienteRef.current = null;
    setPanel((actual) => (actual === id ? null : id));
  }, []);

  const abrirConFoco = React.useCallback(
    (id: PanelId) => {
      if (panel === id) {
        enfocarPrimerEnlace(id);
        return;
      }
      focoPendienteRef.current = id;
      setPanel(id);
    },
    [panel, enfocarPrimerEnlace],
  );

  /* Cápsula activa: mide el enlace de la sección actual y se desliza con CSS. */
  React.useEffect(() => {
    const medir = () => {
      const nav = navRef.current;
      const activo = seccionActiva ? enlacesRef.current.get(seccionActiva) : null;
      if (!nav || !activo || activo.offsetWidth === 0) {
        setPildora((anterior) => (anterior.visible ? { ...anterior, visible: false } : anterior));
        return;
      }
      const x = activo.offsetLeft;
      const w = activo.offsetWidth;
      setPildora((anterior) =>
        anterior.x === x && anterior.w === w && anterior.visible
          ? anterior
          : { ...anterior, x, w, visible: true },
      );
    };

    medir();
    // El primer cálculo no debe animarse: se pinta en su sitio y luego se
    // habilitan las transiciones para que los cambios de sección sí se deslicen.
    const raf = requestAnimationFrame(() => {
      setPildora((anterior) => (anterior.ready ? anterior : { ...anterior, ready: true }));
    });

    const nav = navRef.current;
    const activo = seccionActiva ? enlacesRef.current.get(seccionActiva) : null;
    let observador: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observador = new ResizeObserver(medir);
      if (nav) observador.observe(nav);
      if (activo) observador.observe(activo);
    }
    window.addEventListener("resize", medir);

    let vigente = true;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (vigente) medir();
      });
    }

    return () => {
      vigente = false;
      cancelAnimationFrame(raf);
      observador?.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, [seccionActiva, compararCantidad, hydrated]);

  /* Cierra el panel al cambiar de ruta (incluida la navegación atrás/adelante). */
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPanel(null);
  }, [pathname]);

  /* Cierra el panel al cruzar el breakpoint escritorio/móvil. */
  React.useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const alCambiar = () => setPanel(null);
    media.addEventListener("change", alCambiar);
    return () => media.removeEventListener("change", alCambiar);
  }, []);

  /* Escape cierra el panel abierto y devuelve el foco a su botón. */
  React.useEffect(() => {
    if (!panel) return;
    const alPulsar = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPanel(null);
      document.getElementById(`nav-trigger-${panel}`)?.focus();
    };
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [panel]);

  /* Clic o toque fuera de la barra y sus paneles. */
  React.useEffect(() => {
    if (!panel) return;
    const alPulsarFuera = (event: PointerEvent) => {
      const wrapper = wrapperRef.current;
      if (wrapper && event.target instanceof Node && !wrapper.contains(event.target)) {
        setPanel(null);
      }
    };
    document.addEventListener("pointerdown", alPulsarFuera, true);
    return () => document.removeEventListener("pointerdown", alPulsarFuera, true);
  }, [panel]);

  /* Al abrir con flecha abajo, el foco entra en el primer control del panel. */
  React.useEffect(() => {
    if (!panel || focoPendienteRef.current !== panel) return;
    focoPendienteRef.current = null;
    enfocarPrimerEnlace(panel);
  }, [panel, enfocarPrimerEnlace]);

  const alPerderFoco = (event: React.FocusEvent<HTMLDivElement>) => {
    if (!panel) return;
    const siguiente = event.relatedTarget as Node | null;
    if (siguiente && !event.currentTarget.contains(siguiente)) setPanel(null);
  };

  const alPulsarEnPanel = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const elementos = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), summary',
      ),
    ).filter((elemento) => elemento.offsetParent !== null);
    if (elementos.length === 0) return;
    const indice = elementos.indexOf(document.activeElement as HTMLElement);
    let siguiente = indice;
    if (event.key === "ArrowDown") siguiente = indice < 0 ? 0 : (indice + 1) % elementos.length;
    else if (event.key === "ArrowUp") siguiente = indice <= 0 ? elementos.length - 1 : indice - 1;
    else if (event.key === "Home") siguiente = 0;
    else if (event.key === "End") siguiente = elementos.length - 1;
    event.preventDefault();
    elementos[siguiente]?.focus();
  };

  return (
    <header className="site-navbar pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 sm:pt-4">
      <div
        ref={wrapperRef}
        onBlur={alPerderFoco}
        className="pointer-events-none relative w-full max-w-[1060px]"
      >
        <Glass
          variant="regular"
          className="pointer-events-auto flex w-full items-center gap-1 rounded-full p-1.5 pr-1.5 pl-1.5 sm:gap-2 sm:p-2"
          style={{ borderRadius: 999 }}
        >
          <PrefetchLink
            href="/"
            aria-label="CorteFP · Inicio"
            onClick={cerrarPanel}
            className="flex shrink-0 items-center gap-1.5 rounded-full p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:gap-2 sm:p-1"
          >
            <BrandMark className="size-8" />
            <BrandWordmark className="hidden text-[16.5px] sm:inline" />
          </PrefetchLink>

          <nav
            aria-label="Navegación principal"
            className="mx-auto hidden min-w-0 items-center lg:flex"
          >
            <ul ref={navRef} className="relative flex items-center gap-0.5 sm:gap-1">
              <li
                aria-hidden="true"
                data-ready={pildora.ready ? "true" : "false"}
                className="nav-pill pointer-events-none absolute top-0 bottom-0 left-0 z-0 rounded-full border border-border bg-[color-mix(in_srgb,var(--surface-solid)_64%,transparent)] shadow-[0_1px_2px_rgba(11,19,36,0.06)] dark:border-white/10"
                style={{
                  width: `${pildora.w}px`,
                  transform: `translate3d(${pildora.x}px, 0, 0)`,
                  opacity: pildora.visible ? 1 : 0,
                }}
              />

              {NAV_PRINCIPAL.map((enlace) => {
                const activo = seccionActiva === enlace.id;
                const Icono = ICONOS_NAV[enlace.id];

                if (enlace.desplegable) {
                  const idPanel: PanelId = enlace.id === "comunidades" ? "comunidades" : "ciclos";
                  const abierto = panel === idPanel;
                  return (
                    <li
                      key={enlace.id}
                      ref={registrarEnlace(enlace.id)}
                      className="relative z-10"
                    >
                      <button
                        id={`nav-trigger-${idPanel}`}
                        type="button"
                        aria-expanded={abierto}
                        aria-controls={`nav-panel-${idPanel}`}
                        aria-current={activo ? "page" : undefined}
                        onClick={() => alternarPanel(idPanel)}
                        onKeyDown={(event) => {
                          if (event.key === "ArrowDown") {
                            event.preventDefault();
                            abrirConFoco(idPanel);
                          }
                        }}
                        className={cn(
                          "relative flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] leading-5 font-medium tracking-[-0.01em] whitespace-nowrap transition-colors",
                          FOCO_ANILLO,
                          activo
                            ? "text-foreground"
                            : "text-muted-foreground hover:text-foreground",
                          abierto && !activo && "text-foreground",
                        )}
                      >
                        <Icono className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        <span>{enlace.label}</span>
                        <ChevronDown
                          className={cn(
                            "size-3.5 transition-transform duration-200",
                            abierto && "rotate-180",
                          )}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                }

                return (
                  <li key={enlace.id} ref={registrarEnlace(enlace.id)} className="relative z-10">
                    <PrefetchLink
                      href={enlace.href}
                      onClick={cerrarPanel}
                      aria-current={activo ? "page" : undefined}
                      aria-label={
                        enlace.id === "comparar"
                          ? etiquetaContadorComparador(compararCantidad, MAX_COMPARE)
                          : undefined
                      }
                      className={cn(
                        "relative flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] leading-5 font-medium tracking-[-0.01em] whitespace-nowrap transition-colors",
                        FOCO_ANILLO,
                        activo ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icono className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>{enlace.label}</span>
                      {enlace.id === "comparar" && compararCantidad > 0 && (
                        <span
                          aria-hidden="true"
                          className="tnum inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--accent-strong)] px-1 text-[10px] leading-none font-bold text-white dark:text-neutral-950"
                        >
                          {compararCantidad}
                        </span>
                      )}
                    </PrefetchLink>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 lg:ml-0">
            <button
              id="nav-trigger-explorar"
              type="button"
              aria-expanded={panel === "explorar"}
              aria-controls="nav-panel-explorar"
              onClick={() => alternarPanel("explorar")}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  abrirConFoco("explorar");
                }
              }}
              className={cn(
                "relative inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium tracking-[-0.01em] whitespace-nowrap transition-colors sm:px-3 lg:hidden",
                FOCO_ANILLO,
                panel === "explorar" || seccionActiva
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Compass
                className={cn("size-4", seccionActiva && "text-[var(--accent-strong)]")}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Explorar</span>
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform duration-200",
                  panel === "explorar" && "rotate-180",
                )}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>

            <BotonMiLista onNavigate={cerrarPanel} />

            <GlassButton
              icon={<Search />}
              size="lg"
              aria-label="Abrir búsqueda global (Cmd o Ctrl + K)"
              aria-keyshortcuts="Control+K Meta+K"
              title="Buscar · ⌘K / Ctrl K"
              onClick={() => {
                cerrarPanel();
                openSearch();
              }}
              onPointerEnter={prefetchSearch}
              onPointerDown={prefetchSearch}
            />

            <span className="hidden sm:block">
              <ThemeToggle />
            </span>
          </div>
        </Glass>

        {panel === "comunidades" && (
          <PanelFlotante
            id="nav-panel-comunidades"
            etiqueta="Comunidades"
            className="mx-auto w-full max-w-[760px]"
            onKeyDown={alPulsarEnPanel}
          >
            <PanelComunidades comunidadActiva={comunidadActiva} onNavigate={cerrarPanel} />
          </PanelFlotante>
        )}

        {panel === "ciclos" && (
          <PanelFlotante
            id="nav-panel-ciclos"
            etiqueta="Ciclos"
            className="mx-auto w-full max-w-[760px]"
            onKeyDown={alPulsarEnPanel}
          >
            <PanelCiclos onNavigate={cerrarPanel} catalogoTotal={catalogoTotal} />
          </PanelFlotante>
        )}

        {panel === "explorar" && (
          <PanelFlotante
            id="nav-panel-explorar"
            etiqueta="Explorar navegación"
            className="w-full lg:hidden"
            onKeyDown={alPulsarEnPanel}
          >
            <PanelExplorar
              seccionActiva={seccionActiva}
              comunidadActiva={comunidadActiva}
              compararCantidad={compararCantidad}
              compararHidratado={hydrated}
              catalogoTotal={catalogoTotal}
              onNavigate={cerrarPanel}
            />
          </PanelFlotante>
        )}
      </div>
    </header>
  );
}
