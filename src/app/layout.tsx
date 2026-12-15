import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Inter } from "next/font/google";

import "glisse/styles.css";
import "./globals.css";

import { Footer } from "@/components/layout/Footer";
import { FloatingNavbar } from "@/components/layout/FloatingNavbar";
import { AppProviders } from "@/components/providers/AppProviders";
import { themeInitScript } from "@/components/providers/ThemeProvider";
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
    default: "CorteFP · Notas de corte de FP en España",
    template: "%s · CorteFP",
  },
  description:
    "Consulta, explora y compara notas de corte de Formación Profesional en España: Grado Básico, Grado Medio, Grado Superior y Cursos de Especialización. Mapa interactivo por comunidad autónoma, filtros por familia, vía de acceso y comparador.",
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
    title: "CorteFP · Notas de corte de FP en España",
    description:
      "Mapa interactivo, filtros combinables y comparador de notas de corte de FP. Sin carreras universitarias y sin cifras inventadas.",
    type: "website",
    locale: "es_ES",
    siteName: "CorteFP",
  },
  twitter: {
    card: "summary",
    title: "CorteFP · Notas de corte de FP en España",
    description:
      "Explora y compara notas de corte de FP por comunidad, familia profesional, centro y vía de acceso.",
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
          <FloatingNavbar />
          <main id="contenido" className="relative min-h-[68dvh]">
            {children}
          </main>
          <Footer />
        </AppProviders>
      </body>
    </html>
  );
}
