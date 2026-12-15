import Link from "next/link";
import { ArrowUpRight, Coffee } from "lucide-react";

import { BrandMark, BrandWordmark } from "@/components/layout/Brand";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-border/70 pb-28 sm:mt-28 sm:pb-24">
      <div className="shell flex flex-col gap-9 py-10 md:flex-row md:justify-between md:gap-12">
        <div className="max-w-[380px]">
          <Link prefetch={false} href="/" className="inline-flex items-center gap-2" aria-label="CorteFP · Inicio">
            <BrandMark className="size-8" />
            <BrandWordmark />
          </Link>
          <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
            Últimos cortes publicados de Formación Profesional en España, comunidad a comunidad.
            Datos con su curso de referencia, escala original y enlace a la web oficial en cada
            registro.
          </p>
          <a
            href="https://ko-fi.com/juancinh0"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Invítame a un café en Ko-fi (se abre en una pestaña nueva)"
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-[var(--surface-solid)] px-3.5 py-2 text-[12.5px] font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <Coffee className="size-4 text-[var(--accent-strong)]" aria-hidden="true" />
            Invítame a un café
            <ArrowUpRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
          </a>
        </div>

        <div className="flex gap-12 sm:gap-20">
          <div>
            <p className="text-[12.5px] font-semibold text-foreground">Explorar</p>
            <ul className="mt-3 space-y-2 text-[13px]">
              <li>
                <Link prefetch={false} href="/" className="text-muted-foreground transition-colors hover:text-foreground">
                  Mapa de comunidades
                </Link>
              </li>
              <li>
                <Link prefetch={false} href="/comunidades"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Todas las comunidades
                </Link>
              </li>
              <li>
                <Link prefetch={false} href="/cerca"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Centros cerca de mí
                </Link>
              </li>
              <li>
                <Link prefetch={false} href="/ciclos"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Catálogo oficial de ciclos
                </Link>
              </li>
              <li>
                <Link
                  prefetch={false}
                  href="/calendario"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Calendario de admisión
                </Link>
              </li>
              <li>
                <Link prefetch={false} href="/donde-me-da-la-nota"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  ¿Dónde me da la nota?
                </Link>
              </li>
              <li>
                <Link prefetch={false} href="/comparar"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Mi comparador
                </Link>
              </li>
              <li>
                <Link prefetch={false} href="/mi-lista"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Mi lista de preferencias
                </Link>
              </li>
              <li>
                <Link
                  prefetch={false}
                  href="/recientes"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Consultas recientes
                </Link>
              </li>
              <li>
                <Link prefetch={false} href="/calculadora"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Calculadora de baremo
                </Link>
              </li>
              <li>
                <Link prefetch={false} href="/#familias"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Familias profesionales
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[12.5px] font-semibold text-foreground">Fuentes</p>
            <ul className="mt-3 space-y-2 text-[13px]">
              <li>
                <Link prefetch={false} href="/fuentes"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Fuentes oficiales y metodología
                </Link>
              </li>
              <li>
                <a
                  href="https://www.todofp.es/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  TodoFP · Ministerio de Educación
                  <ArrowUpRight className="size-3.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.todofp.es/sobre-fp/webs-fp-ccaa.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  Webs oficiales de FP por CC. AA.
                  <ArrowUpRight className="size-3.5" />
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="shell flex flex-col gap-1.5 border-t border-border/60 py-5 text-[11.5px] leading-relaxed text-muted-foreground sm:flex-row sm:justify-between sm:gap-6">
        <p>
          Los últimos cortes publicados son orientativos, corresponden al curso de referencia de
          cada registro y cambian cada curso; no garantizan plaza. La información vinculante es la
          de la convocatoria oficial de la administración educativa competente.
        </p>
        <p className="shrink-0">CorteFP no está afiliado a ningún organismo público.</p>
      </div>
    </footer>
  );
}

