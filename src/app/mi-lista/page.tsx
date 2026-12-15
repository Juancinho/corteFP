import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { ListaView } from "@/components/lista/ListaView";

export const metadata: Metadata = {
  title: "Mi lista de preferencias",
  description:
    "Guarda centros y ciclos de FP, ordénalos por preferencia, consulta tu margen frente al último corte, expórtalos a PDF y compártelos. Sin registro y solo en tu dispositivo.",
  alternates: { canonical: "/mi-lista" },
  robots: { index: false, follow: true },
};

const AYUDA_IMPRESION =
  "La lista se guarda en este dispositivo, sin registro. Ordena tus opciones, comprueba tu margen respecto al último corte publicado y expórtala en PDF o compártela con un enlace.";

export default function MiListaPage() {
  return (
    <div className="shell pt-28 sm:pt-32 lg:pt-36">
      <nav
        aria-label="Migas de pan"
        data-print="ocultar"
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
          Mi lista de preferencias
        </span>
      </nav>

      <div className="mt-5 max-w-[760px]" data-print="ocultar">
        <h1 className="display-title text-[clamp(2.4rem,6vw,4.2rem)] text-foreground">
          Mi lista de preferencias
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          {AYUDA_IMPRESION}
        </p>
      </div>

      <section className="mt-8 sm:mt-10" aria-label="Mi lista de preferencias">
        <ListaView />
      </section>

      <noscript>
        <p className="panel mt-6 p-5 text-[13px] text-muted-foreground">
          Activa JavaScript para usar tu lista de preferencias: se guarda en este dispositivo y se
          ordena, comparte e imprime desde el navegador.
        </p>
      </noscript>
    </div>
  );
}
