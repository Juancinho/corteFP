import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Inter } from "next/font/google";

import "glisse/styles.css";
import "./globals.css";

import { Footer } from "@/components/layout/Footer";
import { FloatingNavbar } from "@/components/layout/FloatingNavbar";
import { AppProviders } from "@/components/providers/AppProviders";
import { themeInitScript } from "@/components/providers/ThemeProvider";
import { getResumenCatalogo } from "@/data/repository";
import { VIEWPORT_POLICY } from "@/lib/viewport";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  fallback: [
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "Roboto",
    "Helvetica Neue",
    "Arial",
    "sans-serif",
  ],
});

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  fallback: ["-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
});

export const metadata: Metadata = {
  title: {
    default: "CorteFP · Notas de corte de FP en España (orientativas)",
    template: "%s · CorteFP",
  },
  description:
    "Consulta y compara el último corte publicado de Formación Profesional en España por comunidad, grado, familia y escala. Datos orientativos con curso de referencia y enlace a la fuente oficial.",
  applicationName: "CorteFP",
  keywords: [
    "notas de corte FP",
    "Formación Profesional",
    "Grado Superior",
    "Grado Medio",
    "Grado Básico",
    "Cursos de Especialización",
    "España",
    "comunidades autónomas",
  ],
  authors: [{ name: "CorteFP" }],
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "CorteFP · Últimos cortes publicados de FP en España",
    description:
      "Mapa interactivo, filtros y comparador de los últimos cortes publicados de FP. Datos orientativos, con curso y escala, y enlace a la fuente oficial. Sin cifras inventadas.",
    type: "website",
    locale: "es_ES",
    siteName: "CorteFP",
  },
  twitter: {
    card: "summary",
    title: "CorteFP · Últimos cortes publicados de FP en España",
    description:
      "Explora y compara el último corte publicado de FP por comunidad, familia, centro y vía de acceso. Datos orientativos con enlace a la fuente oficial.",
  },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false, date: false, email: false, address: false },
  appleWebApp: {
    capable: true,
    title: "CorteFP",
    statusBarStyle: "default",
  },
};

// Zoom permitido (WCAG 1.4.4): no se declara maximumScale ni userScalable=false.
// La sensación nativa se mantiene con touch-action: manipulation (sin bloquear
// pinch-zoom), campos a 16 px y barras/hojas adaptadas a viewports cortos.
export const viewport: Viewport = {
  ...VIEWPORT_POLICY,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // El total de ciclos oficiales (224) se calcula una vez en servidor y viaja
  // como un único número al panel «Ciclos» de la navbar; no arrastra datos al cliente.
  const catalogoTotal = getResumenCatalogo().total;

  return (
    <html
      lang="es"
      className={`${inter.variable} ${instrumentSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        <AppProviders>
          <a
            href="#contenido"
            className="skip-link"
          >
            Saltar al contenido principal
          </a>
          <FloatingNavbar catalogoTotal={catalogoTotal} />
          <main id="contenido" className="relative min-h-[68dvh]">
            {children}
          </main>
          <Footer />
        </AppProviders>
      </body>
    </html>
  );
}
