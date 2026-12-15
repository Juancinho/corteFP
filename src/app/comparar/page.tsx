import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { CompareView } from "@/components/fp/CompareView";

export const metadata: Metadata = {
  title: "Comparar ciclos y centros",
  description:
    "Compara lado a lado hasta 4 ciclos y centros de Formación Profesional: último corte publicado, escala, curso de referencia, vía de acceso, modalidad, turno, tendencia e histórico cuando la fuente los publica, y enlace oficial.",
  alternates: { canonical: "/comparar" },
};

export default function CompararPage() {
  return (
    <div className="page-top shell pt-28 sm:pt-32 lg:pt-36">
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
          Comparador
        </span>
      </nav>

      <div className="mt-5 max-w-[720px]">
        <h1 className="display-title text-[clamp(2.4rem,6vw,4.2rem)] text-foreground">
          Comparar opciones
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          Hasta cuatro ciclos y centros lado a lado: último corte publicado en su escala original y
          con su curso de referencia, vía de acceso, modalidad, turno, tendencia e histórico cuando
          constan, y fuente oficial. Datos orientativos; se guardan solo en este dispositivo.
        </p>
      </div>

      <section className="mt-8 sm:mt-10" aria-label="Comparador de ciclos y centros">
        <CompareView />
      </section>
    </div>
  );
}
