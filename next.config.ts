import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
  // Los JSON de data/ccaa se leen en tiempo de ejecución: asegúrate de incluirlos
  // si despliegas en un entorno serverless.
  outputFileTracingIncludes: {
    "/*": [
      "./data/ccaa/**/*.json",
      "./data/calendario/**/*.json",
      "./data/baremo/**/*.json",
      "./data/historico/**/*.json",
      "./data/catalogo-ciclos.json",
      "./data/busqueda-indice.json",
      "./data/busqueda-sugerencias.json",
      "./data/centros-geo.json",
      "./data/cerca-indice.json",
      "./data/geo/*.json",
    ],
  },
};

export default nextConfig;
