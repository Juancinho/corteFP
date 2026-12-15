import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ChevronRight, Info, Map as MapIcon } from "lucide-react";

import { CalendarioExplorer } from "@/components/calendario/CalendarioExplorer";
import { UrlParamsObserver } from "@/components/fp/UrlParamsObserver";
import {
  getCalendariosComunidades,
  getResumenCalendario,
} from "@/data/calendario";
import { formatFechaCalendario } from "@/lib/calendario";
import { formatEntero } from "@/lib/format";

export const metadata: Metadata = {
  title: "Calendario de admisión de FP por comunidad",
  description:
    "Calendario de admisión de Formación Profesional por comunidad autónoma: plazos de solicitud, listas provisionales, adjudicaciones y matrícula, con fuente oficial y fecha de verificación. Cuenta atrás y exportación a tu calendario.",
  alternates: { canonical: "/calendario" },
  openGraph: {
    title: "Calendario de admisión de FP por comunidad · CorteFP",
    description:
      "Plazos de admisión de FP verificados en fuentes oficiales, comunidad por comunidad. Sin fechas inventadas: lo pendiente se muestra como pendiente.",
    type: "website",
    locale: "es_ES",
  },
};

export default function CalendarioPage() {
  const calendarios = getCalendariosComunidades();
  const resumen = getResumenCalendario();

  const cifras = [
    { label: "Con calendario verificado", value: formatEntero(resumen.conCalendario) },
    { label: "Fases verificadas", value: formatEntero(resumen.fasesVerificadas) },
    {
      label: "Pendientes de publicación oficial",
      value: formatEntero(resumen.conPendiente),
    },
    {
      label: "Última verificación",
      value: resumen.ultimaVerificacion
        ? formatFechaCalendario(resumen.ultimaVerificacion)
        : "—",
    },
  ];

  return (
    <div className="shell pt-28 sm:pt-32 lg:pt-36">
      <nav
        aria-label="Migas de pan"
        className="flex items-center gap-1 text-[12.5px] text-muted-foreground"
      >
        <Link
          href="/"
          prefetch={false}
          className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
        >
          Inicio
        </Link>
        <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
        <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
          Calendario de admisión
        </span>
      </nav>

      <div className="mt-5 max-w-[800px]">
        <h1 className="display-title text-[clamp(2.8rem,7.4vw,5rem)] text-foreground">
          Calendario de admisión
        </h1>
        <p className="mt-4 text-[16px] leading-[1.6] text-muted-foreground">
          Plazos de solicitud, listas provisionales, adjudicaciones y matrícula de Formación
          Profesional, comunidad por comunidad. Solo publicamos fechas comprobadas en la web
          oficial de cada administración, con su fuente y la fecha de verificación.
        </p>
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 border-y border-border py-5 sm:grid-cols-4">
        {cifras.map((item) => (
          <div key={item.label}>
            <dd className="tnum text-[24px] leading-none font-semibold tracking-[-0.035em] text-foreground sm:text-[28px]">
              {item.value}
            </dd>
            <dt className="mt-1.5 text-[12.5px] text-muted-foreground">{item.label}</dt>
          </div>
        ))}
      </dl>

      <section className="mt-8 sm:mt-10" aria-label="Calendario de admisión por comunidad">
        <Suspense fallback={null}>
          <UrlParamsObserver />
        </Suspense>
        <CalendarioExplorer comunidades={calendarios} />
      </section>

      <section className="mt-12 sm:mt-16" aria-labelledby="como-verificamos">
        <h2
          id="como-verificamos"
          className="font-display text-[22px] font-semibold tracking-[-0.03em] text-foreground"
        >
          Cómo verificamos las fechas
        </h2>
        <div className="mt-5 grid gap-6 border-t border-border pt-5 md:grid-cols-3 md:gap-8">
          <div>
            <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              Solo fuentes oficiales
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
              Cada fase enlaza al portal o documento oficial de la consejería o ministerio
              competente y guarda la fecha en que se comprobó. No usamos agregadores, prensa ni
              fechas deducidas de cursos anteriores.
            </p>
          </div>
          <div>
            <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              Lo pendiente se muestra pendiente
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
              Si una comunidad aún no ha publicado el calendario de un curso, lo indicamos sin
              fechas estimadas. Las fechas de un curso anterior solo se muestran marcadas como
              informativas y nunca se pueden añadir al calendario como plazos vigentes.
            </p>
          </div>
          <div>
            <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              La convocatoria oficial prevalece
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
              Las administraciones pueden modificar plazos (ampliaciones, suspensiones o
              correcciones). Comprueba siempre el enlace oficial de cada fase antes de presentar
              una solicitud o formalizar una matrícula.
            </p>
          </div>
        </div>

        <div className="mt-7 flex items-start gap-3 rounded-[14px] border border-border bg-[var(--surface-soft)] px-4 py-3.5 text-[12px] leading-relaxed text-muted-foreground sm:px-5">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p>
            <strong className="font-semibold text-foreground">Aviso.</strong> CorteFP es un
            proyecto independiente sin afiliación con ninguna administración pública. Los
            calendarios son orientativos y la información vinculante es la que publica tu
            comunidad autónoma. Horas expresadas en hora peninsular (Europe/Madrid).
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link href="/" className="cta-button cta-primary">
            <MapIcon className="size-4" aria-hidden="true" />
            Volver al mapa
          </Link>
          <Link href="/fuentes" prefetch={false} className="cta-button cta-ghost">
            Fuentes oficiales y metodología
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
