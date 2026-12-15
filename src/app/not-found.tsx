import Link from "next/link";
import { ArrowLeft, MapPinOff } from "lucide-react";

export default function NotFound() {
  return (
    <div className="page-top shell flex min-h-[68dvh] flex-col items-center justify-center pt-28 pb-16 text-center">
      <div className="flex size-14 items-center justify-center rounded-[20px] bg-secondary text-muted-foreground">
        <MapPinOff className="size-6" />
      </div>
      <p className="mt-5 text-[12px] font-semibold text-muted-foreground">Error 404</p>
      <h1 className="display-title mt-2 text-[clamp(2.2rem,6vw,3.8rem)] text-foreground">
        Esta página no existe
      </h1>
      <p className="mt-3 max-w-[440px] text-[14.5px] leading-relaxed text-muted-foreground">
        Puede que el enlace esté mal escrito o que la comunidad ya no esté disponible. Vuelve al
        mapa para seguir explorando los últimos cortes publicados de FP.
      </p>
      <Link href="/" className="cta-button cta-primary mt-6">
        <ArrowLeft className="size-4" />
        Volver al mapa
      </Link>
    </div>
  );
}
