import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight, ExternalLink } from "lucide-react";

import {
  COMUNIDADES_BAREMO_PENDIENTES,
  getComunidadesConBaremo,
  getCursoBaremoPorDefecto,
} from "@/data/baremo-repository";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import { GRADO_BAREMO_LABEL, gradosDisponibles } from "@/lib/baremo/motor";
import { GRADO_ORDEN } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Calculadora de baremo de FP",
  description:
    "Calcula tu puntuación de admisión en Formación Profesional según el baremo oficial de tu comunidad: Madrid, Cataluña, Castilla y León, Castilla-La Mancha, La Rioja, Ceuta y Melilla. Con explicación paso a paso y aviso de que es orientativo.",
  alternates: { canonical: "/calculadora" },
  openGraph: {
    title: "Calculadora de baremo de FP · CorteFP",
    description:
      "Completa tus datos y obtén tu puntuación de admisión con el baremo verificado de tu comunidad, paso a paso.",
    type: "website",
    locale: "es_ES",
  },
};

const PASOS = [
  {
    numero: "01",
    titulo: "Elige comunidad y grado",
    texto:
      "Solo se muestran las comunidades con baremo verificado para el curso 2026-2027. El resto se irá incorporando cuando su normativa esté comprobada.",
  },
  {
    numero: "02",
    titulo: "Completa tu vía y tus datos",
    texto:
      "Las preguntas cambian según la comunidad: año de titulación, idioma en ciclos bilingües, familia numerosa, centro de origen o afinidad con el ciclo.",
  },
  {
    numero: "03",
    titulo: "Consulta el desglose",
    texto:
      "Ves cada concepto con sus puntos y la operación completa. Puedes llevar el resultado al explorador como «Mi nota» para compararlo con las notas de corte.",
  },
] as const;

export default function CalculadoraPage() {
  const curso = getCursoBaremoPorDefecto();
  const comunidades = getComunidadesConBaremo(curso);
  const idsDisponibles = new Set(comunidades.map((comunidad) => comunidad.id));
  const pendientes = Object.entries(COMUNIDADES_BAREMO_PENDIENTES).filter(
    ([id]) => !idsDisponibles.has(id),
  );

  return (
    <div className="shell pt-28 sm:pt-32 lg:pt-36">
      <nav aria-label="Migas de pan" className="flex items-center gap-1 text-[12px] text-muted-foreground">
        <Link
          href="/"
          prefetch={false}
          className="rounded-md px-1 py-0.5 transition-colors hover:text-foreground"
        >
          Inicio
        </Link>
        <ChevronRight className="size-3.5 opacity-60" aria-hidden="true" />
        <span className="px-1 py-0.5 font-medium text-foreground" aria-current="page">
          Calculadora
        </span>
      </nav>

      <div className="mt-5 max-w-[760px]">
        <h1 className="display-title text-[clamp(2.4rem,7vw,4.4rem)] text-foreground">
          Calculadora de baremo
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          Calcula tu puntuación de admisión en Formación Profesional según la normativa de tu
          comunidad y mira exactamente cómo se obtiene. Resultado orientativo: la información
          vinculante es la del portal oficial de tu comunidad.
        </p>
      </div>

      <section aria-label="Cómo funciona" className="mt-8 grid gap-6 border-y border-border py-6 sm:grid-cols-3 sm:gap-8">
        {PASOS.map((paso) => (
          <div key={paso.numero}>
            <p className="tnum text-[11px] font-medium text-[var(--ink-faint)]">{paso.numero}</p>
            <h2 className="mt-1 text-[15px] font-semibold tracking-[-0.015em] text-foreground">
              {paso.titulo}
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{paso.texto}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="titulo-disponibles" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="titulo-disponibles" className="text-[20px] font-semibold tracking-[-0.025em] text-foreground sm:text-[24px]">
            Comunidades con baremo verificado
          </h2>
          <p className="tnum text-[12px] text-muted-foreground">Curso {curso}</p>
        </div>

        {comunidades.length === 0 ? (
          <p className="mt-4 rounded-xl border border-border bg-[var(--surface-solid)] p-5 text-[13.5px] text-muted-foreground">
            Todavía no hay reglas de baremo publicadas. Consulta el portal oficial de tu comunidad.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {comunidades.map(({ id, nombre, regla }) => {
              const grados = gradosDisponibles(regla).sort(
                (a, b) => GRADO_ORDEN.indexOf(a) - GRADO_ORDEN.indexOf(b),
              );
              return (
                <li key={id}>
                  <Link
                    href={`/calculadora/${id}`}
                    prefetch={false}
                    className="group flex flex-col gap-2 py-4 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
                  >
                    <div className="min-w-0">
                      <p className="text-[16px] font-semibold tracking-[-0.015em] text-foreground group-hover:text-[var(--accent-strong)]">
                        {nombre}
                      </p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                        {grados.map((grado) => GRADO_BAREMO_LABEL[grado]).join(" · ")}
                        <span className="mx-1.5 text-border">|</span>
                        Verificado el {regla.fechaVerificacion}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-foreground">
                      Calcular
                      <ArrowRight
                        className="size-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {pendientes.length > 0 ? (
        <section aria-labelledby="titulo-pendientes" className="mt-12">
          <h2 id="titulo-pendientes" className="text-[20px] font-semibold tracking-[-0.025em] text-foreground sm:text-[24px]">
            Aún sin calculadora
          </h2>
          <p className="mt-2 max-w-[720px] text-[13.5px] leading-relaxed text-muted-foreground">
            No publicamos reglas que no hayamos podido verificar. Estas comunidades quedan
            pendientes de contrastar su convocatoria 2026-2027 y, en varios casos, de modelar sus
            cupos y prioridades, que no funcionan como un baremo de puntos.
          </p>
          <ul className="mt-4 grid gap-x-8 gap-y-3 border-t border-border pt-4 sm:grid-cols-2">
            {pendientes.map(([id, motivo]) => {
              const meta = getCcaaMeta(id);
              if (!meta) return null;
              return (
                <li key={id}>
                  <p className="text-[13.5px] font-medium text-foreground">{meta.nombre}</p>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                    {motivo}{" "}
                    <a
                      href={meta.portalAdmision.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
                    >
                      Portal oficial
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <p className="mt-10 max-w-[760px] border-t border-border pt-5 text-[12px] leading-relaxed text-muted-foreground">
        CorteFP es un proyecto independiente sin afiliación con ninguna administración pública. Los
        baremos cambian cada curso y algunas comunidades aplican tablas por ciclo, cupos o
        preferencias. Comprueba siempre tu caso en la convocatoria oficial antes de tomar decisiones.
      </p>
    </div>
  );
}
