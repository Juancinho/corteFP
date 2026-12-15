import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CercaExplorer } from "@/components/cerca/CercaExplorer";
import { UrlParamsObserver } from "@/components/fp/UrlParamsObserver";

export const metadata: Metadata = {
  title: "Centros cerca de mí · FP por localidad o código postal",
  description:
    "Encuentra centros de Formación Profesional con notas de corte cerca de tu localidad o código postal: elige un radio de 10, 25, 50 o 100 km y consulta ciclos, cortes y distancias en línea recta.",
  alternates: { canonical: "/cerca" },
  openGraph: {
    title: "Centros cerca de mí · CorteFP",
    description:
      "Centros de FP con notas de corte por distancia a tu localidad, también en comunidades vecinas.",
    type: "website",
    locale: "es_ES",
  },
};

export default function CercaPage() {
  return (
    <>
      <div className="shell pt-28 sm:pt-32 lg:pt-36">
        <nav aria-label="Migas de pan" className="text-[12px] text-muted-foreground">
          <Link
            href="/"
            prefetch={false}
            className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            Inicio
          </Link>
          <span className="mx-1.5" aria-hidden="true">
            /
          </span>
          <span className="text-foreground">Centros cerca de mí</span>
        </nav>
        <h1 className="display-title mt-3 text-[clamp(2.1rem,8vw,3.9rem)] text-foreground">
          Centros cerca de mí
        </h1>
        <p className="mt-3 max-w-[680px] text-[15px] leading-[1.55] text-muted-foreground sm:mt-4 sm:text-[16.5px]">
          Introduce tu localidad o código postal y elige un radio de 10, 25, 50 o 100 km. Verás los
          centros de FP con notas de corte más próximos, sus ciclos y la distancia en línea recta,
          aunque estén en otra comunidad autónoma.
        </p>
      </div>

      <Suspense fallback={null}>
        <UrlParamsObserver />
      </Suspense>

      <section className="shell mt-6 sm:mt-8" aria-label="Buscador de centros cerca de mí">
        <CercaExplorer />
      </section>
    </>
  );
}
