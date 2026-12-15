import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { CompareView } from "@/components/fp/CompareView";

const descripcionComparador =
  "Compara lado a lado hasta 4 ciclos y centros de Formación Profesional: último corte publicado, escala, curso de referencia, vía de acceso, modalidad, turno, tendencia e histórico cuando la fuente los publica, y enlace oficial. Genera un enlace para compartir tu comparativa.";

export const metadata: Metadata = {
  title: "Comparar ciclos y centros",
  description: descripcionComparador,
  alternates: { canonical: "/comparar" },
  // Metadatos estáticos: los rastreadores no ejecutan JavaScript, así que la
  // vista previa al compartir es siempre la genérica de /comparar.
  openGraph: {
    title: "Comparar ciclos y centros · CorteFP",
    description: descripcionComparador,
    type: "website",
    locale: "es_ES",
    siteName: "CorteFP",
  },
  twitter: {
    card: "summary",
    title: "Comparar ciclos y centros · CorteFP",
    description: descripcionComparador,
  },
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
          constan, y fuente oficial. Datos orientativos; se guardan solo en este dispositivo y
          puedes compartirlos con un enlace.
        </p>
      </div>

      <section className="mt-8 sm:mt-10" aria-label="Comparador de ciclos y centros">
        <CompareView />
      </section>
    </div>
  );
}
