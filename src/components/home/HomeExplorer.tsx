"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ArrowUpRight, Map as MapIcon, Sparkles, X } from "lucide-react";

import { FamilyGrid } from "@/components/home/FamilyGrid";
import { GradoBadge } from "@/components/fp/Badges";
import { CommunityPanel } from "@/components/map/CommunityPanel";
import { SpainMap } from "@/components/map/SpainMap";
import { useSetAmbient } from "@/components/providers/AmbientProvider";
import { useSearch } from "@/components/search/GlobalSearch";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import { FAMILIAS_META, getFamiliaBySlug, getFamiliaMeta } from "@/data/familias";
import { etiquetaEscalaRango, formatEntero, formatNota, pluralize } from "@/lib/format";
import type {
  CicloHome,
  ComunidadId,
  ResumenCatalogo,
  ResumenComunidad,
  ResumenFamilia,
} from "@/types/fp";

const SPRING = { type: "spring" as const, stiffness: 320, damping: 30 };

export function HomeExplorer({
  resumenes,
  resumenFamilias,
  ciclos,
  catalogoPorFamilia,
  resumenCatalogo,
}: {
  resumenes: ResumenComunidad[];
  resumenFamilias: ResumenFamilia[];
  ciclos: CicloHome[];
  catalogoPorFamilia: Record<string, number>;
  resumenCatalogo: ResumenCatalogo;
}) {
  const { openSearch } = useSearch();
  const [selectedId, setSelectedId] = React.useState<ComunidadId | null>(null);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [selectedFamily, setSelectedFamily] = React.useState<string | null>(null);

  // La home es estática: el filtro ?familia= se aplica en cliente al montar y
  // cuando el router cambia la query (p. ej. desde el buscador global).
  React.useEffect(() => {
    const aplicarFamilia = (slug: string | null, desplazar: boolean) => {
      if (!slug || !getFamiliaBySlug(slug)) return;
      setSelectedFamily(slug);
      if (desplazar) {
        window.requestAnimationFrame(() => {
          document.getElementById("ciclos")?.scrollIntoView({ block: "start" });
        });
      }
    };
    aplicarFamilia(new URLSearchParams(window.location.search).get("familia"), true);
    const onParams = (event: Event) => {
      const qs = (event as CustomEvent<string>).detail ?? "";
      aplicarFamilia(new URLSearchParams(qs).get("familia"), true);
    };
    window.addEventListener("cortefp:urlparams", onParams);
    return () => window.removeEventListener("cortefp:urlparams", onParams);
  }, []);

  useSetAmbient(selectedId);

  const selectedResumen = React.useMemo(
    () => resumenes.find((r) => r.id === selectedId) ?? null,
    [resumenes, selectedId],
  );

  const familiaSeleccionada = selectedFamily ? getFamiliaBySlug(selectedFamily) : undefined;

  const ciclosVisibles = React.useMemo(() => {
    if (familiaSeleccionada) {
      return ciclos.filter((c) => c.familiaProfesional === familiaSeleccionada.nombre);
    }
    return ciclos.slice(0, 6);
  }, [ciclos, familiaSeleccionada]);

  const comunidadesConDatos = React.useMemo(
    () => resumenes.filter((r) => r.tieneDatos),
    [resumenes],
  );

  const handleSelect = React.useCallback((id: ComunidadId | null) => {
    setSelectedId(id);
    if (id && typeof window !== "undefined") {
      const esEscritorio = window.matchMedia("(min-width: 1024px)").matches;
      if (!esEscritorio) setMobileOpen(true);
    }
  }, []);

  const handleFamilySelect = React.useCallback((slug: string | null) => {
    setSelectedFamily(slug);
    if (typeof window !== "undefined") {
      const url = slug ? `/?familia=${slug}#familias` : "/#familias";
      window.history.replaceState(null, "", url);
      if (slug) {
        const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.requestAnimationFrame(() => {
          document.getElementById("ciclos")?.scrollIntoView({
            behavior: reducir ? "auto" : "smooth",
            block: "start",
          });
        });
      }
    }
  }, []);

  const familiasConDatos = resumenFamilias.filter((f) => f.ciclos > 0).length;

  return (
    <>
      {/* ───────── Explorador territorial ───────── */}
      <section id="explorador" className="shell mt-7 scroll-mt-24 sm:mt-10">
        <div className="mb-3.5 flex items-end justify-between gap-4 sm:mb-4">
          <h2 className="font-display text-[24px] leading-tight font-semibold tracking-[-0.03em] text-foreground sm:text-[30px]">
            Explora por comunidad
          </h2>
          <p className="hidden max-w-[300px] text-right text-[12.5px] leading-relaxed text-muted-foreground sm:block">
            Pasa el cursor para ver cada comunidad. Selecciona una para abrir su resumen.
          </p>
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_336px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_352px] xl:gap-6">
          <SpainMap
            resumenes={resumenes}
            selectedId={selectedId}
            onSelect={handleSelect}
            className="min-w-0"
          />

          {/* Panel lateral de escritorio */}
          <aside className="hidden lg:block">
            <AnimatePresence mode="wait" initial={false}>
              {selectedResumen ? (
                <motion.div
                  key={selectedResumen.id}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={SPRING}
                  className="panel overflow-hidden"
                >
                  <CommunityPanel
                    resumen={selectedResumen}
                    onClose={() => setSelectedId(null)}
                    className="lg:max-h-[calc(100dvh-7.25rem)]"
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="ayuda"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={SPRING}
                  className="px-1 pt-1.5"
                >
                  <h3 className="font-display text-[22px] leading-tight font-semibold tracking-[-0.03em] text-foreground">
                    Elige una comunidad
                  </h3>
                  <p className="mt-2 max-w-[310px] text-[13.5px] leading-relaxed text-muted-foreground">
                    Selecciona una región en el mapa para ver su rango de corte, los ciclos con más
                    centros y abrir la ficha completa.
                  </p>

                  <div className="mt-6 border-t border-border">
                    <p className="pt-3 text-[12px] font-medium text-[var(--ink-faint)]">
                      {comunidadesConDatos.length > 0
                        ? "Con notas cargadas ahora"
                        : "Comunidades"}
                    </p>
                    <ul className="mt-1">
                      {(comunidadesConDatos.length > 0
                        ? comunidadesConDatos.slice(0, 6)
                        : resumenes.slice(0, 6)
                      ).map((resumen) => {
                        const meta = getCcaaMeta(resumen.id);
                        return (
                          <li key={resumen.id} className="border-b border-border/70 last:border-0">
                            <button
                              type="button"
                              onClick={() => handleSelect(resumen.id)}
                              className="group flex min-h-[46px] w-full items-center justify-between gap-3 rounded-lg px-1 text-left transition-colors hover:text-[var(--accent-strong)]"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className="size-2 shrink-0 rounded-full"
                                  style={{ background: meta?.color ?? "var(--accent-strong)" }}
                                  aria-hidden="true"
                                />
                                <span className="truncate text-[14px] font-medium text-foreground transition-colors group-hover:text-[var(--accent-strong)]">
                                  {resumen.nombre}
                                </span>
                              </span>
                              <span className="tnum flex shrink-0 items-center gap-1.5 text-[12px] text-muted-foreground">
                                {resumen.tieneDatos ? pluralize(resumen.totalCiclos, "ciclo", "ciclos") : "Sin datos"}
                                <ArrowUpRight className="size-3.5 opacity-50 transition-opacity group-hover:opacity-100" />
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <p className="mt-4 text-[11.5px] leading-relaxed text-muted-foreground">
                    Notas de corte de las comunidades que publican sus adjudicaciones. Cada ficha
                    enlaza a la web oficial; donde no hay listado público, te llevamos al canal
                    oficial.{" "}
                    <Link
                      href="/fuentes"
                      prefetch={false}
                      className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
                    >
                      Ver fuentes oficiales
                    </Link>
                    .
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </aside>
        </div>
      </section>

      {/* Hoja inferior móvil con el resumen de la comunidad */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="bottom" showCloseButton={false} className="p-0 lg:hidden">
          <SheetHeader className="sr-only">
            <SheetTitle>{selectedResumen?.nombre ?? "Comunidad"}</SheetTitle>
            <SheetDescription>
              Resumen de notas de corte y acceso a la ficha completa de la comunidad.
            </SheetDescription>
          </SheetHeader>
          {selectedResumen && (
            <CommunityPanel
              resumen={selectedResumen}
              onClose={() => setMobileOpen(false)}
              onNavigate={() => setMobileOpen(false)}
              className="max-h-[84dvh]"
            />
          )}
        </SheetContent>
      </Sheet>

      {/* ───────── Familias profesionales ───────── */}
      <section id="familias" className="shell mt-16 scroll-mt-24 sm:mt-24">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div className="max-w-2xl">
            <h2 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.032em] text-foreground sm:text-[32px]">
              Explora por familia profesional
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              Las 26 familias consolidadas de TodoFP y la nueva familia de Inteligencia Artificial y
              Data. Elige una para ver los ciclos con notas publicadas.
            </p>
            <Link
              href="/ciclos"
              prefetch={false}
              className="mt-2.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
            >
              Ver los {resumenCatalogo.total} ciclos oficiales, tengan notas o no
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="flex items-center gap-2">
            {familiaSeleccionada && (
              <button
                type="button"
                onClick={() => handleFamilySelect(null)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-[var(--surface-solid)] px-3 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <X className="size-3.5" />
                Quitar filtro
              </button>
            )}
            <span className="hidden text-[12px] text-muted-foreground sm:inline">
              {familiasConDatos} de {FAMILIAS_META.length} con notas cargadas
            </span>
          </div>
        </div>

        <div className="data-sheet p-2 sm:p-3">
          <FamilyGrid
            resumenes={resumenFamilias}
            catalogoPorFamilia={catalogoPorFamilia}
            selectedSlug={selectedFamily}
            onSelect={handleFamilySelect}
          />
        </div>
      </section>

      {/* ───────── Ciclos ───────── */}
      <section id="ciclos" className="shell mt-16 scroll-mt-24 sm:mt-24">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div className="max-w-2xl">
            <h2 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.032em] text-foreground sm:text-[32px]">
              {familiaSeleccionada
                ? familiaSeleccionada.nombre
                : "Ciclos con más oferta registrada"}
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              {familiaSeleccionada
                ? `${pluralize(ciclosVisibles.length, "ciclo", "ciclos")} con datos publicados, ordenados por número de centros.`
                : "Ordenados por número de centros con notas publicadas. Mide oferta publicada, no demanda."}
            </p>
          </div>
          {familiaSeleccionada && (
            <button
              type="button"
              onClick={() => handleFamilySelect(null)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-[var(--surface-solid)] px-3 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <X className="size-3.5" />
              Ver todos los ciclos
            </button>
          )}
        </div>

        {ciclosVisibles.length === 0 ? (
          <div className="panel flex flex-col items-center px-5 py-12 text-center sm:px-8">
            <div className="flex size-11 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
              <MapIcon className="size-5" />
            </div>
            <h3 className="mt-4 text-[19px] font-semibold tracking-[-0.02em] text-foreground">
              {familiaSeleccionada
                ? `Aún no hay ciclos cargados de ${familiaSeleccionada.nombre}`
                : "Aún no hay ciclos cargados"}
            </h3>
            <p className="mt-1.5 max-w-md text-[13.5px] leading-relaxed text-muted-foreground">
              No inventamos oferta ni notas. Busca en los datos disponibles o consulta las fuentes
              oficiales mientras se añaden archivos de esta familia.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {familiaSeleccionada && (catalogoPorFamilia[familiaSeleccionada.nombre] ?? 0) > 0 && (
                <Link
                  href={`/ciclos?q=${encodeURIComponent(familiaSeleccionada.nombre)}#catalogo`}
                  prefetch={false}
                  className="cta-button cta-primary"
                >
                  Ver {catalogoPorFamilia[familiaSeleccionada.nombre]} ciclos oficiales
                  <ArrowRight className="size-4" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => openSearch(familiaSeleccionada ? familiaSeleccionada.nombre : "")}
                className={
                  familiaSeleccionada && (catalogoPorFamilia[familiaSeleccionada.nombre] ?? 0) > 0
                    ? "cta-button cta-ghost"
                    : "cta-button cta-primary"
                }
              >
                Abrir el buscador
                <Sparkles className="size-4" />
              </button>
              <Link href="/comunidades" className="cta-button cta-ghost">
                Ver comunidades
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="data-sheet">
            <ul className="divide-y divide-border">
              {ciclosVisibles.map((ciclo, index) => {
                const familia = getFamiliaMeta(ciclo.familiaProfesional);
                const IconoFamilia = familia.icono;
                const rango = ciclo.rango;
                const href = `/comunidades/${ciclo.comunidadPrincipal}?q=${encodeURIComponent(ciclo.codigoCiclo)}`;
                const escalaTexto = rango ? etiquetaEscalaRango(rango) : null;
                return (
                  <li key={`${ciclo.grado}|${ciclo.codigoCiclo}`}>
                    <Link
                      href={href}
                      prefetch={false}
                      className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-4 transition-colors hover:bg-secondary/45 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-5 sm:px-6 sm:py-5"
                    >
                      <span className="tnum hidden w-6 text-[13px] font-medium text-[var(--ink-faint)] sm:block">
                        {String(index + 1).padStart(2, "0")}
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <GradoBadge grado={ciclo.grado} />
                          <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
                            <IconoFamilia
                              className="size-3.5 shrink-0"
                              style={{ color: familia.color }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{ciclo.familiaProfesional}</span>
                          </span>
                        </div>
                        <p className="mt-1.5 font-display text-[17px] leading-snug font-semibold tracking-[-0.025em] text-foreground transition-colors group-hover:text-[var(--accent-strong)] sm:text-[19px]">
                          {ciclo.nombre}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-relaxed text-muted-foreground">
                          <span>
                            {pluralize(ciclo.centros, "centro", "centros")} ·{" "}
                            {pluralize(ciclo.comunidades, "comunidad", "comunidades")}
                          </span>
                          {rango && escalaTexto && (
                            <span className="tnum inline-flex items-center gap-1 rounded-md bg-[color-mix(in_srgb,var(--accent-strong)_8%,transparent)] px-1.5 py-0.5 text-[11px] font-semibold text-foreground sm:hidden">
                              Corte {formatNota(rango.min)}–{formatNota(rango.max)}
                              <span className="font-normal text-muted-foreground">
                                {escalaTexto}
                              </span>
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="hidden text-right sm:block">
                        <p className="tnum text-[17px] leading-none font-semibold tracking-[-0.02em] text-foreground">
                          {rango ? `${formatNota(rango.min)}–${formatNota(rango.max)}` : "—"}
                        </p>
                        <p className="mt-1.5 text-[11px] text-muted-foreground">
                          {escalaTexto ?? "sin nota de corte"}
                        </p>
                      </div>

                      <span className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors group-hover:bg-[color-mix(in_srgb,var(--accent-strong)_10%,transparent)] group-hover:text-[var(--accent-strong)]">
                        <ArrowUpRight className="size-4" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
          {familiasConDatos > 0 && !familiaSeleccionada ? (
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Mostrando los 6 ciclos con más centros entre {formatEntero(ciclos.length)} ciclos con
              datos. Elige una familia para ver el resto.
            </p>
          ) : (
            <span />
          )}
          <Link
            href="/ciclos"
            prefetch={false}
            className="inline-flex shrink-0 items-center gap-1.5 text-[12.5px] font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
          >
            Catálogo oficial completo: {resumenCatalogo.total} ciclos
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </section>
    </>
  );
}
