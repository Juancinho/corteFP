import Link from "next/link";
import { ArrowRight, ChevronRight, ExternalLink, X } from "lucide-react";

import { SampleBadge } from "@/components/fp/Badges";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import { GRADO_CORTO, GRADO_ORDEN } from "@/lib/constants";
import { etiquetaEscalaRango, formatEntero, formatNota } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ResumenComunidad } from "@/types/fp";

export function CommunityPanel({
  resumen,
  onClose,
  onNavigate,
  className,
}: {
  resumen: ResumenComunidad;
  onClose?: () => void;
  onNavigate?: () => void;
  className?: string;
}) {
  const meta = getCcaaMeta(resumen.id);
  if (!meta) return null;

  const maxCiclosGrado = Math.max(1, ...GRADO_ORDEN.map((g) => resumen.porGrado[g].ciclos));
  const rango = resumen.rangoGeneral;
  const urlAdmision = meta.portalAdmision.url;

  return (
    <div className={cn("relative flex h-full flex-col overflow-hidden", className)}>
      {/* Cabecera limpia: sin degradados ni adornos tras el cierre */}
      <div className="shrink-0 px-4 pt-4 pb-3 sm:px-6 sm:pt-5">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 flex-1 truncate pt-1.5 text-[11.5px] font-medium text-muted-foreground">
            {meta.nombreOficial}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {resumen.isSampleData && <SampleBadge />}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar panel de comunidad"
                title="Cerrar"
                className="inline-flex size-9 items-center justify-center rounded-full border border-black/[0.06] bg-[var(--surface-soft)] text-[var(--ink-soft)] transition-[background-color,color,transform] outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 dark:border-white/[0.06]"
              >
                <X className="size-4" strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <h2 className="mt-1 font-display text-[26px] leading-[1.04] font-semibold tracking-[-0.035em] text-foreground sm:text-[28px]">
          {resumen.nombre}
        </h2>
      </div>

      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6">
        {!resumen.tieneDatos ? (
          <div className="space-y-3.5 pt-1 pb-5">
            <p className="text-[14px] leading-relaxed text-foreground">
              Todavía no hay notas de corte públicas cargadas de {resumen.nombre}.
            </p>
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              {meta.motivoSinNotas ??
                "No rellenamos este territorio con cifras inventadas. Consulta la oferta y las notas de corte en los canales oficiales."}
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <a
                href={urlAdmision}
                target="_blank"
                rel="noopener noreferrer"
                className="cta-button cta-primary w-full"
              >
                Admisión y notas en la web oficial
                <ExternalLink className="size-4" />
              </a>
              <a
                href={resumen.urlPortal}
                target="_blank"
                rel="noopener noreferrer"
                className="cta-button cta-ghost w-full"
              >
                Portal oficial de FP
                <ExternalLink className="size-4" />
              </a>
            </div>
            <Link
              href={`/comunidades/${resumen.id}`}
              onClick={onNavigate}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline"
            >
              Abrir ficha de {resumen.nombre}
              <ArrowRight className="size-4" />
            </Link>
          </div>
        ) : (
          <div className="pb-4">
            {/* Cifras principales */}
            <dl className="grid grid-cols-3 divide-x divide-border border-y border-border">
              {[
                { label: "Ciclos", value: resumen.totalCiclos },
                { label: "Centros", value: resumen.totalCentros },
                { label: "Registros", value: resumen.totalRegistros },
              ].map((item, index) => (
                <div key={item.label} className={cn("py-3", index === 0 ? "pr-2.5" : "px-2.5")}>
                  <dd className="tnum text-[21px] leading-none font-semibold tracking-[-0.03em] text-foreground">
                    {formatEntero(item.value)}
                  </dd>
                  <dt className="mt-1 text-[11.5px] text-muted-foreground">{item.label}</dt>
                </div>
              ))}
            </dl>

            {/* Rango y niveles */}
            <div className="py-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[11.5px] font-medium text-muted-foreground">
                  Rango de notas de corte
                </p>
                {rango && (
                  <span className="tnum text-[11px] font-medium text-muted-foreground">
                    {etiquetaEscalaRango(rango)}
                  </span>
                )}
              </div>
              {rango ? (
                <p className="tnum mt-1 text-[26px] leading-none font-semibold tracking-[-0.035em] text-foreground">
                  {formatNota(rango.min)}
                  <span className="mx-1.5 font-light text-muted-foreground">–</span>
                  {formatNota(rango.max)}
                </p>
              ) : (
                <p className="mt-1.5 text-[14px] text-muted-foreground">
                  Sin notas numéricas publicadas.
                </p>
              )}
            </div>

            {/* Por nivel */}
            <div className="border-t border-border pt-3.5">
              <ul className="space-y-2.5">
                {GRADO_ORDEN.map((grado) => {
                  const datos = resumen.porGrado[grado];
                  if (datos.registros === 0) return null;
                  const ancho = Math.max(6, Math.round((datos.ciclos / maxCiclosGrado) * 100));
                  return (
                    <li key={grado}>
                      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span className="font-medium text-foreground">{GRADO_CORTO[grado]}</span>
                        <span className="tnum text-muted-foreground">
                          {datos.ciclos} {datos.ciclos === 1 ? "ciclo" : "ciclos"}
                          {datos.rango
                            ? ` · ${formatNota(datos.rango.min)}–${formatNota(datos.rango.max)}`
                            : " · sin corte"}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent-strong)]"
                          style={{ width: `${ancho}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Ciclos con más oferta */}
            {resumen.destacados.length > 0 && (
              <div className="mt-4 border-t border-border pt-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[12px] font-semibold text-foreground">
                    Ciclos con más centros
                  </p>
                  <span className="text-[11px] text-muted-foreground">oferta publicada</span>
                </div>
                <ul className="mt-1 -mx-1.5">
                  {resumen.destacados.map((ciclo) => (
                    <li key={`${ciclo.grado}-${ciclo.codigoCiclo}`}>
                      <Link
                        href={`/comunidades/${resumen.id}?grado=${ciclo.grado}&q=${encodeURIComponent(ciclo.codigoCiclo)}`}
                        onClick={onNavigate}
                        className="group flex items-center gap-2.5 rounded-lg px-1.5 py-2 transition-colors hover:bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-[12.5px] leading-snug font-semibold tracking-[-0.01em] text-foreground transition-colors group-hover:text-[var(--accent-strong)]">
                            {ciclo.nombre}
                          </p>
                          <p className="tnum mt-0.5 text-[11px] text-muted-foreground">
                            {GRADO_CORTO[ciclo.grado]} · {ciclo.centros}{" "}
                            {ciclo.centros === 1 ? "centro" : "centros"}
                          </p>
                        </div>
                        <ChevronRight
                          className="size-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-[var(--accent-strong)]"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {resumen.isSampleData && (
              <p className="mt-4 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--warning)]">
                <strong>Datos de ejemplo</strong> para probar la interfaz. No son notas oficiales ni
                sirven para decidir una matrícula.
              </p>
            )}
          </div>
        )}
      </div>

      {resumen.tieneDatos && (
        <div className="shrink-0 border-t border-border bg-[var(--surface-soft)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3.5">
          <Link
            href={`/comunidades/${resumen.id}`}
            onClick={onNavigate}
            className="cta-button cta-primary w-full"
          >
            Ver todos los ciclos y filtrar
            <ArrowRight className="size-4" />
          </Link>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12px]">
            <a
              href={resumen.urlPortal}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-8 items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Portal oficial
              <ExternalLink className="size-3" />
            </a>
            <a
              href={urlAdmision}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-8 items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Admisión y notas oficiales
              <ExternalLink className="size-3" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
