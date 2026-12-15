import { formatNotaCompacta } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { HistoricoItem } from "@/types/fp";

/**
 * Micro-gráfico SVG de evolución de la nota de corte. Sin librerías de chart:
 * un trazo, un área muy suave y el punto final. Accesible por `aria-label`.
 */
export function Sparkline({
  historico,
  escalaMaxima,
  width = 76,
  height = 28,
  className,
}: {
  historico?: HistoricoItem[];
  escalaMaxima?: number;
  width?: number;
  height?: number;
  className?: string;
}) {
  const puntos = (historico ?? []).filter(
    (p): p is { curso: string; notaCorte: number } => p.notaCorte !== null,
  );

  if (puntos.length === 0) {
    return (
      <span
        className={cn("tnum inline-block text-right text-[11px] text-muted-foreground", className)}
        aria-label="Sin serie histórica publicada"
      >
        —
      </span>
    );
  }

  const padX = 4;
  const padY = 5;
  const valores = puntos.map((p) => p.notaCorte);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const rango = max - min;

  const coords = puntos.map((punto, index) => {
    const x =
      puntos.length === 1
        ? width - padX - 1
        : padX + (index * (width - padX * 2)) / (puntos.length - 1);
    const y =
      rango === 0
        ? height / 2
        : padY + (1 - (punto.notaCorte - min) / rango) * (height - padY * 2);
    return { x, y };
  });

  const trazo = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area = `${trazo} L${coords[coords.length - 1]!.x.toFixed(1)},${height - 1} L${coords[0]!.x.toFixed(1)},${height - 1} Z`;
  const ultimo = coords[coords.length - 1]!;
  const descripcion = `Evolución de los últimos cortes publicados: ${puntos
    .map((p) => `${p.curso} ${formatNotaCompacta(p.notaCorte)}`)
    .join(", ")}${escalaMaxima ? ` (escala sobre ${escalaMaxima})` : ""}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn("overflow-visible", className)}
      role="img"
      aria-label={descripcion}
    >
      <title>{descripcion}</title>
      {coords.length > 1 && (
        <>
          <path d={area} fill="var(--accent-strong)" fillOpacity="0.1" />
          <path
            d={trazo}
            fill="none"
            stroke="var(--accent-strong)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      <circle cx={ultimo.x} cy={ultimo.y} r="2.7" fill="var(--accent-strong)" stroke="var(--surface-solid)" strokeWidth="1.4" />
    </svg>
  );
}
