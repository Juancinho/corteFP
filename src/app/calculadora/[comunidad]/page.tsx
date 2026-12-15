import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { CalculadoraBaremo } from "@/components/calculadora/CalculadoraBaremo";
import {
  getComunidadesConBaremo,
  getReglaBaremo,
} from "@/data/baremo-repository";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import { GRADO_BAREMO_LABEL, gradosDisponibles } from "@/lib/baremo/motor";
import { GRADO_ORDEN } from "@/lib/constants";

interface CalculadoraComunidadPageProps {
  params: Promise<{ comunidad: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return getComunidadesConBaremo().map(({ id }) => ({ comunidad: id }));
}

export async function generateMetadata({
  params,
}: CalculadoraComunidadPageProps): Promise<Metadata> {
  const { comunidad } = await params;
  const regla = getReglaBaremo(comunidad);
  const meta = getCcaaMeta(comunidad);
  if (!regla || !meta) return { title: "Calculadora de baremo no encontrada" };

  const grados = gradosDisponibles(regla)
    .sort((a, b) => GRADO_ORDEN.indexOf(a) - GRADO_ORDEN.indexOf(b))
    .map((grado) => GRADO_BAREMO_LABEL[grado])
    .join(", ");

  const title = `Calculadora de baremo de FP en ${meta.nombre} · Curso ${regla.curso}`;
  const description = `Calcula tu puntuación de admisión en Formación Profesional en ${meta.nombre} según el baremo oficial del curso ${regla.curso}: ${grados}. Explicación paso a paso y resultado orientativo.`;

  return {
    title,
    description,
    alternates: { canonical: `/calculadora/${meta.id}` },
    openGraph: {
      title,
      description,
      type: "website",
      locale: "es_ES",
    },
  };
}

/** La mejora hermana puede añadir la ruta /donde-me-da-la-nota; si existe, se enlaza. */
function existeRutaDondeMeDaLaNota(): boolean {
  const base = path.join(process.cwd(), "src", "app");
  return (
    fs.existsSync(path.join(base, "donde-me-da-la-nota")) ||
    fs.existsSync(path.join(base, "donde-me-da-la-nota", "page.tsx"))
  );
}

export default async function CalculadoraComunidadPage({
  params,
}: CalculadoraComunidadPageProps) {
  const { comunidad } = await params;
  const regla = getReglaBaremo(comunidad);
  const meta = getCcaaMeta(comunidad);
  if (!regla || !meta) notFound();

  const comunidades = getComunidadesConBaremo(regla.curso).map((item) => ({
    id: item.id,
    nombre: item.nombre,
  }));

  return (
    <div className="shell pt-28 sm:pt-32 lg:pt-36">
      <nav aria-label="Migas de pan" className="flex flex-wrap items-center gap-1 text-[12px] text-muted-foreground">
        <Link
          href="/"
          prefetch={false}
          className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
        >
          Inicio
        </Link>
        <ChevronRight className="size-3.5 opacity-60" aria-hidden="true" />
        <Link
          href="/calculadora"
          prefetch={false}
          className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
        >
          Calculadora
        </Link>
        <ChevronRight className="size-3.5 opacity-60" aria-hidden="true" />
        <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
          {meta.nombre}
        </span>
      </nav>

      <div className="mt-5 max-w-[760px]">
        <h1 className="display-title text-[clamp(2.3rem,7vw,4.4rem)] text-foreground">
          Tu baremo en {meta.nombre}
        </h1>
        <p className="mt-3.5 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          Completa tus datos y obtén tu puntuación de admisión según la convocatoria{" "}
          <span className="tnum font-medium text-foreground">{regla.curso}</span>, con cada concepto
          explicado paso a paso.
        </p>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
          ¿No ves tu comunidad?{" "}
          <Link
            href="/calculadora"
            prefetch={false}
            className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
          >
            Consulta las calculadoras disponibles
          </Link>
          .
        </p>
      </div>

      <section className="mt-7 sm:mt-9" aria-label={`Calculadora de baremo de ${meta.nombre}`}>
        <CalculadoraBaremo
          regla={regla}
          meta={{
            id: meta.id,
            nombre: meta.nombre,
            urlPortal: meta.portalOficial.url,
            urlAdmision: meta.portalAdmision.url,
            nombrePortalAdmision: meta.portalAdmision.nombre,
          }}
          comunidades={comunidades}
          dondeMeDaLaNotaDisponible={existeRutaDondeMeDaLaNota()}
        />
      </section>

      <p className="mt-8 max-w-[760px] text-[12px] leading-relaxed text-muted-foreground">
        Esta calculadora aplica los coeficientes publicados en la normativa oficial citada en cada
        regla. No guarda los datos personales que introduces: el formulario se refleja en la
        dirección web para que puedas recargar o compartir el cálculo, y solo si pulsas «Guardar
        como mi nota» se almacena el resultado en este dispositivo. Consulta también las{" "}
        <Link
          href="/fuentes"
          prefetch={false}
          className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
        >
          fuentes oficiales y la metodología
        </Link>
        .
      </p>
    </div>
  );
}
