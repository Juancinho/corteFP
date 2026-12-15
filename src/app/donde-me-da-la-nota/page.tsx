import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Info } from "lucide-react";

import { UrlParamsObserver } from "@/components/fp/UrlParamsObserver";
import {
  DondeMeDaLaNota,
  type FamiliaOpcion,
} from "@/components/match/DondeMeDaLaNota";
import { CCAA_METADATA } from "@/data/ccaa-metadata";
import { FAMILIAS_META } from "@/data/familias";
import { getPayloadMatch } from "@/data/match-index";
import type { ComunidadMatchUI } from "@/types/match";

export const metadata: Metadata = {
  title: "¿Dónde me da la nota?",
  description:
    "Introduce tu nota media, tu procedencia académica, el grado, la familia profesional y las comunidades donde estudiarías. Descubre ciclos y centros donde superas el último corte, estás cerca, quedas por debajo o hubo vacantes, respetando el baremo y la vía de cada comunidad.",
  alternates: { canonical: "/donde-me-da-la-nota" },
};

export default function DondeMeDaLaNotaPage() {
  const payload = getPayloadMatch();
  const comunidades: ComunidadMatchUI[] = CCAA_METADATA.map((meta) => ({
    id: meta.id,
    nombre: meta.nombre,
    notasPublicas: meta.notasPublicas,
    motivoSinNotas: meta.motivoSinNotas,
    portalAdmision: {
      nombre: meta.portalAdmision.nombre,
      url: meta.portalAdmision.url,
    },
  }));
  const familias: FamiliaOpcion[] = FAMILIAS_META.map((f) => ({
    slug: f.id,
    nombre: f.nombre,
  }));

  return (
    <div className="shell pt-28 sm:pt-32 lg:pt-36">
      <nav
        aria-label="Migas de pan"
        className="flex items-center gap-1 text-[12px] text-muted-foreground"
      >
        <Link
          href="/"
          prefetch={false}
          className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
        >
          Inicio
        </Link>
        <ChevronRight className="size-3.5 opacity-60" aria-hidden="true" />
        <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
          ¿Dónde me da la nota?
        </span>
      </nav>

      <div className="mt-5 max-w-[780px]">
        <h1 className="display-title text-[clamp(2.5rem,6.8vw,4.6rem)] text-foreground">
          ¿Dónde me da la nota?
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          Dinos tu nota media, de dónde vienes, qué grado y familia te interesan y en qué comunidades
          estudiarías. Te enseñamos ciclos y centros ordenados por tu situación frente al último
          corte publicado, con el baremo y la vía de cada comunidad.
        </p>
        <p className="mt-3 flex items-start gap-2 text-[12px] leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            Es una orientación: las notas de corte cambian cada curso y superar el último corte no
            garantiza plaza. La información vinculante es la de las bases oficiales de tu comunidad.{" "}
            <Link
              href="/fuentes"
              prefetch={false}
              className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
            >
              Ver fuentes oficiales
            </Link>
            .
          </span>
        </p>
      </div>

      <Suspense fallback={null}>
        <UrlParamsObserver />
      </Suspense>
      <DondeMeDaLaNota payload={payload} comunidades={comunidades} familias={familias} />
    </div>
  );
}
