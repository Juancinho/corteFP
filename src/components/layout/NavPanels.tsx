"use client";

import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  GitCompareArrows,
  GraduationCap,
  Layers,
  Map as MapIcon,
  Monitor,
  Moon,
  Sun,
} from "lucide-react";

import { PrefetchLink } from "@/components/layout/PrefetchLink";
import { CommunitySilhouette } from "@/components/map/CommunitySilhouette";
import { MAX_COMPARE } from "@/components/providers/CompareProvider";
import { useTheme, type Theme } from "@/components/providers/ThemeProvider";
import { CCAA_METADATA, type CcaaMetadata } from "@/data/ccaa-metadata";
import { FAMILIAS_BASE } from "@/data/familias-base";
import {
  agruparPorNotas,
  etiquetaContadorComparador,
  hrefComunidad,
  hrefFamilia,
  MI_LISTA_DISPONIBLE,
  RUTA_MI_LISTA,
  type SeccionNav,
} from "@/lib/nav";
import { cn } from "@/lib/utils";

const TERRITORIOS = agruparPorNotas(CCAA_METADATA);

const FOCUS_ANILLO = "outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

/* ───────────────────────── Comunidades ───────────────────────── */

function ItemComunidad({
  meta,
  activa,
  onNavigate,
}: {
  meta: CcaaMetadata;
  activa: boolean;
  onNavigate: () => void;
}) {
  return (
    <li>
      <PrefetchLink
        href={hrefComunidad(meta.id)}
        onClick={onNavigate}
        aria-current={activa ? "page" : undefined}
        className={cn(
          "group flex min-h-11 items-center gap-2 rounded-xl px-2 py-1.5 transition-colors",
          FOCUS_ANILLO,
          activa
            ? "bg-[color-mix(in_srgb,var(--accent-strong)_9%,transparent)] text-foreground"
            : "text-[var(--ink-soft)] hover:bg-[color-mix(in_srgb,var(--foreground)_4.5%,transparent)] hover:text-foreground",
        )}
      >
        <span
          className={cn(
            "flex w-9 shrink-0 items-center justify-center sm:w-10",
            meta.notasPublicas
              ? "text-foreground/55 transition-colors group-hover:text-[var(--accent-strong)]"
              : "text-muted-foreground/45 transition-colors group-hover:text-muted-foreground",
          )}
        >
          <CommunitySilhouette meta={meta} variant="mono" className="h-auto w-full" />
        </span>
        <span
          className={cn(
            "min-w-0 flex-1 text-[12px] leading-[1.2] font-medium tracking-[-0.01em] sm:text-[12.5px]",
            !meta.notasPublicas && "font-normal text-muted-foreground",
          )}
        >
          {meta.nombre}
        </span>
      </PrefetchLink>
    </li>
  );
}

function ListaComunidades({
  comunidadActiva,
  onNavigate,
}: {
  comunidadActiva: string | null;
  onNavigate: () => void;
}) {
  const { conNotas, sinNotas } = TERRITORIOS;
  return (
    <div className="px-2 pb-2.5 sm:px-2.5">
      <p className="px-1.5 pt-1.5 pb-1 text-[11px] font-medium text-[var(--ink-faint)]">
        Con notas cargadas
      </p>
      <ul className="grid grid-cols-2 gap-0.5 sm:grid-cols-3">
        {conNotas.map((meta) => (
          <ItemComunidad
            key={meta.id}
            meta={meta}
            activa={comunidadActiva === meta.id}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
      {sinNotas.length > 0 && (
        <>
          <p className="mt-2 px-1.5 pt-1.5 pb-1 text-[11px] font-medium text-[var(--ink-faint)]">
            Aún sin listado público de notas
          </p>
          <ul className="grid grid-cols-2 gap-0.5 sm:grid-cols-3">
            {sinNotas.map((meta) => (
              <ItemComunidad
                key={meta.id}
                meta={meta}
                activa={comunidadActiva === meta.id}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function PanelComunidades({
  comunidadActiva,
  onNavigate,
}: {
  comunidadActiva: string | null;
  onNavigate: () => void;
}) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3 border-b border-border/70 px-3.5 pt-3.5 pb-2.5 sm:px-4">
        <div className="min-w-0">
          <p className="font-display text-[15.5px] leading-tight font-semibold tracking-[-0.02em] text-foreground">
            Comunidades
          </p>
          <p className="mt-1 text-[11.5px] leading-snug text-muted-foreground">
            {TERRITORIOS.conNotas.length} con notas cargadas · {TERRITORIOS.sinNotas.length} sin
            listado público
          </p>
        </div>
        <PrefetchLink
          href="/comunidades"
          onClick={onNavigate}
          className={cn(
            "inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-medium text-[var(--accent-strong)] transition-colors hover:bg-[color-mix(in_srgb,var(--accent-strong)_9%,transparent)]",
            FOCUS_ANILLO,
          )}
        >
          Ver todas
          <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        </PrefetchLink>
      </div>
      <ListaComunidades comunidadActiva={comunidadActiva} onNavigate={onNavigate} />
    </div>
  );
}

/* ───────────────────────── Familias y ciclos ───────────────────────── */

function ListaFamilias({ onNavigate }: { onNavigate: () => void }) {
  return (
    <ul className="grid grid-cols-2 gap-0.5 px-1.5 lg:grid-cols-3">
      {FAMILIAS_BASE.map((familia) => (
        <li key={familia.id}>
          <PrefetchLink
            href={hrefFamilia(familia.nombre)}
            onClick={onNavigate}
            className={cn(
              "flex min-h-9 items-center gap-2 rounded-lg px-2 py-1.5 text-[11.5px] leading-tight text-[var(--ink-soft)] transition-colors hover:bg-[color-mix(in_srgb,var(--foreground)_4.5%,transparent)] hover:text-foreground sm:text-[12.5px]",
              FOCUS_ANILLO,
            )}
          >
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ background: familia.color }}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">{familia.nombre}</span>
          </PrefetchLink>
        </li>
      ))}
    </ul>
  );
}

function TarjetaCiclos({
  href,
  icono: Icono,
  titulo,
  detalle,
  onNavigate,
}: {
  href: string;
  icono: LucideIcon;
  titulo: string;
  detalle: string;
  onNavigate: () => void;
}) {
  return (
    <PrefetchLink
      href={href}
      onClick={onNavigate}
      className={cn(
        "flex min-h-[52px] items-center gap-2.5 rounded-2xl border border-border/75 bg-[color-mix(in_srgb,var(--surface-solid)_70%,transparent)] px-3 py-2 transition-colors hover:border-[color-mix(in_srgb,var(--accent-strong)_28%,var(--border))] hover:bg-[color-mix(in_srgb,var(--accent-strong)_7%,transparent)]",
        FOCUS_ANILLO,
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[color-mix(in_srgb,var(--accent-strong)_11%,transparent)] text-[var(--accent-strong)]">
        <Icono className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] leading-tight font-semibold text-foreground">
          {titulo}
        </span>
        <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">
          {detalle}
        </span>
      </span>
    </PrefetchLink>
  );
}

export function PanelCiclos({
  onNavigate,
  catalogoTotal,
}: {
  onNavigate: () => void;
  catalogoTotal?: number;
}) {
  return (
    <div>
      <div className="border-b border-border/70 px-3.5 pt-3.5 pb-3 sm:px-4">
        <p className="font-display text-[15.5px] leading-tight font-semibold tracking-[-0.02em] text-foreground">
          Ciclos
        </p>
        <p className="mt-1 text-[11.5px] leading-snug text-muted-foreground">
          Catálogo oficial de TodoFP y familias profesionales
        </p>
        <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
          <TarjetaCiclos
            href="/ciclos"
            icono={GraduationCap}
            titulo="Catálogo oficial completo"
            detalle={
              catalogoTotal
                ? `${catalogoTotal} ciclos · 4 niveles formativos`
                : "Todos los niveles formativos"
            }
            onNavigate={onNavigate}
          />
          <TarjetaCiclos
            href="/#familias"
            icono={Layers}
            titulo="Familias en la portada"
            detalle="Explora los ciclos por familia profesional"
            onNavigate={onNavigate}
          />
        </div>
      </div>
      <div className="px-1.5 pt-2 pb-2.5 sm:px-2">
        <div className="flex items-baseline justify-between gap-2 px-1.5 pb-1">
          <p className="text-[11px] font-medium text-[var(--ink-faint)]">Familias profesionales</p>
          <span className="tnum text-[11px] text-muted-foreground">{FAMILIAS_BASE.length}</span>
        </div>
        <ListaFamilias onNavigate={onNavigate} />
      </div>
    </div>
  );
}

/* ───────────────────────── Explorar (móvil / tablet) ───────────────────────── */

function FilaAcceso({
  href,
  icono: Icono,
  label,
  sub,
  activo,
  contador,
  ariaLabel,
  onNavigate,
}: {
  href: string;
  icono: LucideIcon;
  label: string;
  sub?: string;
  activo: boolean;
  contador?: number;
  ariaLabel?: string;
  onNavigate: () => void;
}) {
  return (
    <PrefetchLink
      href={href}
      onClick={onNavigate}
      aria-current={activo ? "page" : undefined}
      aria-label={ariaLabel}
      className={cn(
        "flex min-h-[52px] items-center gap-2.5 rounded-2xl border px-3 py-2 transition-colors",
        FOCUS_ANILLO,
        activo
          ? "border-[color-mix(in_srgb,var(--accent-strong)_26%,transparent)] bg-[color-mix(in_srgb,var(--accent-strong)_9%,transparent)] text-foreground"
          : "border-transparent text-foreground hover:bg-[color-mix(in_srgb,var(--foreground)_4.5%,transparent)]",
      )}
    >
      <Icono
        className={cn(
          "size-4 shrink-0",
          activo ? "text-[var(--accent-strong)]" : "text-muted-foreground",
        )}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[13px] leading-tight font-semibold">
          {label}
          {contador !== undefined && contador > 0 && (
            <span
              aria-hidden="true"
              className="tnum inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--accent-strong)] px-1 text-[10px] leading-none font-bold text-white dark:text-neutral-950"
            >
              {contador}
            </span>
          )}
        </span>
        {sub && (
          <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{sub}</span>
        )}
      </span>
    </PrefetchLink>
  );
}

const OPCIONES_TEMA: { value: Theme; label: string; icono: LucideIcon }[] = [
  { value: "light", label: "Claro", icono: Sun },
  { value: "dark", label: "Oscuro", icono: Moon },
  { value: "system", label: "Automático", icono: Monitor },
];

function SelectorTema() {
  const { theme, setTheme } = useTheme();
  return (
    <div
      role="group"
      aria-label="Tema de la interfaz"
      className="grid grid-cols-3 gap-0.5 rounded-full border border-border/75 bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-0.5"
    >
      {OPCIONES_TEMA.map(({ value, label, icono: Icono }) => {
        const activo = theme === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={activo}
            onClick={() => setTheme(value)}
            className={cn(
              "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full px-2 text-[11.5px] font-medium transition-colors",
              FOCUS_ANILLO,
              activo
                ? "border border-border bg-[var(--surface-solid)] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                : "border border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Icono
              className={cn("size-3.5", activo && "text-[var(--accent-strong)]")}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function PanelExplorar({
  seccionActiva,
  comunidadActiva,
  compararCantidad,
  compararHidratado,
  catalogoTotal,
  onNavigate,
}: {
  seccionActiva: SeccionNav | null;
  comunidadActiva: string | null;
  compararCantidad: number;
  compararHidratado: boolean;
  catalogoTotal?: number;
  onNavigate: () => void;
}) {
  const cantidadVisible = compararHidratado ? compararCantidad : 0;
  return (
    <div className="thin-scrollbar max-h-[calc(100dvh-6.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain p-2 sm:p-2.5">
      <ul className="grid grid-cols-2 gap-1">
        <li>
          <FilaAcceso
            href="/"
            icono={MapIcon}
            label="Mapa"
            sub="Comunidades y notas"
            activo={seccionActiva === "mapa"}
            onNavigate={onNavigate}
          />
        </li>
        <li>
          <FilaAcceso
            href="/ciclos"
            icono={GraduationCap}
            label="Ciclos"
            sub={catalogoTotal ? `Catálogo · ${catalogoTotal} ciclos` : "Catálogo y familias"}
            activo={seccionActiva === "ciclos"}
            onNavigate={onNavigate}
          />
        </li>
        <li>
          <FilaAcceso
            href="/comparar"
            icono={GitCompareArrows}
            label="Comparar"
            sub={`Hasta ${MAX_COMPARE} opciones`}
            activo={seccionActiva === "comparar"}
            contador={cantidadVisible}
            ariaLabel={
              cantidadVisible > 0
                ? etiquetaContadorComparador(cantidadVisible, MAX_COMPARE)
                : undefined
            }
            onNavigate={onNavigate}
          />
        </li>
        <li>
          {MI_LISTA_DISPONIBLE ? (
            <FilaAcceso
              href={RUTA_MI_LISTA}
              icono={Bookmark}
              label="Mi lista"
              sub="Tus ciclos guardados"
              activo={false}
              onNavigate={onNavigate}
            />
          ) : (
            <div
              aria-disabled="true"
              title="Mi lista · próximamente"
              className="flex min-h-[52px] items-center gap-2.5 rounded-2xl border border-transparent px-3 py-2 opacity-55"
            >
              <Bookmark
                className="size-4 shrink-0 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] leading-tight font-semibold text-foreground">
                  Mi lista
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                  Próximamente
                </span>
              </span>
            </div>
          )}
        </li>
      </ul>

      <section aria-labelledby="explorar-comunidades" className="mt-3 border-t border-border/70 pt-1">
        <div className="flex items-center justify-between gap-2 px-2 pt-2 pb-1">
          <h3
            id="explorar-comunidades"
            className="font-display text-[13px] font-semibold tracking-[-0.01em] text-foreground"
          >
            Comunidades
          </h3>
          <PrefetchLink
            href="/comunidades"
            onClick={onNavigate}
            className={cn(
              "inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[var(--accent-strong)] transition-colors hover:bg-[color-mix(in_srgb,var(--accent-strong)_9%,transparent)]",
              FOCUS_ANILLO,
            )}
          >
            Ver todas
            <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </PrefetchLink>
        </div>
        <ListaComunidades comunidadActiva={comunidadActiva} onNavigate={onNavigate} />
      </section>

      <details className="group border-t border-border/70">
        <summary
          className={cn(
            "flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-2.5 text-[12.5px] font-semibold text-foreground [&::-webkit-details-marker]:hidden",
            FOCUS_ANILLO,
          )}
        >
          <span className="flex items-center gap-2">
            <Layers
              className="size-4 text-muted-foreground"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Familias profesionales
            <span className="tnum font-normal text-muted-foreground">· {FAMILIAS_BASE.length}</span>
          </span>
          <ChevronDown
            className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </summary>
        <div className="pb-1.5">
          <ListaFamilias onNavigate={onNavigate} />
        </div>
      </details>

      <div className="mt-1 flex flex-col gap-2.5 border-t border-border/70 px-1.5 pt-3 pb-1">
        <PrefetchLink
          href="/fuentes"
          onClick={onNavigate}
          className={cn(
            "inline-flex min-h-9 items-center self-start rounded-lg px-1.5 text-[12px] font-medium text-[var(--ink-soft)] underline decoration-border underline-offset-4 transition-colors hover:text-foreground",
            FOCUS_ANILLO,
          )}
        >
          Fuentes oficiales y metodología
        </PrefetchLink>
        <SelectorTema />
      </div>
    </div>
  );
}
