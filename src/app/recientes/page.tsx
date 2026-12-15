import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { RecentHistoryManager } from "@/components/history/RecentHistoryManager";

export const metadata: Metadata = {
  title: "Consultas recientes",
  description:
    "Recupera los últimos ciclos, centros y búsquedas que has abierto en CorteFP. Se guardan solo en este dispositivo.",
  alternates: { canonical: "/recientes" },
  robots: { index: false, follow: true },
};

export default function RecientesPage() {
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
          Consultas recientes
        </span>
      </nav>

      <div className="mt-5 max-w-[760px]">
        <h1 className="display-title text-[clamp(2.4rem,6vw,4.2rem)] text-foreground">
          Consultas recientes
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          Recupera los últimos ciclos, centros y búsquedas que has abierto. Se guardan solo en
          este navegador y no se envían a nuestros servidores; si compartes el dispositivo,
          cualquiera que use este navegador podrá verlos. Puedes borrarlos cuando quieras.
        </p>
      </div>

      <section className="mt-8 sm:mt-10" aria-label="Historial reciente de consultas">
        <RecentHistoryManager />
      </section>
    </div>
  );
}
