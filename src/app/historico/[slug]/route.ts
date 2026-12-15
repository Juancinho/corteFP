import { esComunidadId } from "@/data/ccaa-metadata";
import {
  getComunidadesConHistorico,
  getPayloadHistoricoComunidad,
} from "@/data/repository";

// JSON estático por comunidad: se genera en build y se sirve desde CDN.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return getComunidadesConHistorico().map((slug) => ({ slug }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  if (!esComunidadId(slug)) {
    return new Response("No encontrado", { status: 404 });
  }
  const payload = getPayloadHistoricoComunidad(slug);
  if (!payload) {
    return new Response("Sin histórico", { status: 404 });
  }
  return Response.json(payload, {
    headers: {
      "cache-control": "public, max-age=3600, s-maxage=31536000, stale-while-revalidate=604800",
    },
  });
}
