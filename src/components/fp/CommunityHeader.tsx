import Link from "next/link";
import { ChevronRight, ExternalLink } from "lucide-react";

import { CommunitySilhouette } from "@/components/map/CommunitySilhouette";
import { EscalaBadge, SampleBadge } from "@/components/fp/Badges";
import type { CcaaMetadata } from "@/data/ccaa-metadata";
import { formatFecha } from "@/lib/format";
import type { ResumenComunidad } from "@/types/fp";

export function BreadcrumbComunidad({ nombre }: { nombre: string }) {
  return (
    <nav
      aria-label="Migas de pan"
      className="flex flex-wrap items-center gap-1 text-[12.5px] text-muted-foreground"
    >
      <Link href="/" className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground">
        Inicio
      </Link>
      <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
      <Link
        href="/comunidades"
        className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
      >
        Comunidades
      </Link>
      <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
      <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
        {nombre}
      </span>
    </nav>
  );
}

export function CommunityHeader({
  meta,
  resumen,
}: {
  meta: CcaaMetadata;
  resumen: ResumenComunidad;
}) {
  return (
    <section className="shell pt-28 sm:pt-32 lg:pt-36">
      <BreadcrumbComunidad nombre={meta.nombre} />

      <div className="mt-5 grid items-center gap-7 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-12">
        <div className="min-w-0">
          <h1 className="display-title text-[clamp(3rem,8vw,5.4rem)] text-foreground">
            {meta.nombre}
          </h1>

          <p className="mt-4 max-w-[620px] text-[16px] leading-[1.6] text-muted-foreground">
            Notas de corte de Formación Profesional en {meta.nombre}. Filtra por grado, familia,
            centro o vía de acceso y compara cada corte con tu nota.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-muted-foreground">
            {resumen.isSampleData && <SampleBadge />}
            {meta.escalaHabitual !== 10 && <EscalaBadge escalaMaxima={meta.escalaHabitual} />}
            <span>
              Curso {resumen.curso ?? "—"}
              {resumen.fechaActualizacion ? ` · actualizado el ${formatFecha(resumen.fechaActualizacion)}` : ""}
            </span>
            <a
              href={meta.portalOficial.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
            >
              Portal oficial
              <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>

        {/* Silueta vectorial de la comunidad */}
        <div
          className="relative hidden aspect-[256/170] items-center justify-center overflow-hidden rounded-[24px] lg:flex"
          style={{
            background: `linear-gradient(145deg, color-mix(in srgb, ${meta.color} 11%, var(--surface-solid)) 0%, var(--surface-soft) 78%)`,
          }}
          aria-hidden="true"
        >
          <CommunitySilhouette
            meta={meta}
            className="relative w-[62%] drop-shadow-[0_14px_18px_rgba(11,19,36,0.14)]"
          />
          <span className="absolute bottom-3.5 left-4 text-[11.5px] font-medium text-[var(--ink-soft)]">
            {meta.codigoIso}
            <span className="mx-1.5 text-muted-foreground">·</span>
            {meta.capital}
          </span>
        </div>
      </div>

      {/* Nota informativa del baremo autonómico */}
      <div className="mt-8 border-y border-border py-4 sm:flex sm:items-start sm:gap-8">
        <p className="shrink-0 text-[13px] font-semibold text-foreground">
          Cómo funciona la escala
        </p>
        <p className="mt-1.5 max-w-[900px] text-[13px] leading-relaxed text-muted-foreground sm:mt-0">
          {meta.sistemaBaremo}
        </p>
      </div>
    </section>
  );
}
