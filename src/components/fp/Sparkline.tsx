import { formatNotaCompacta } from "@/lib/format";
import { analizarHistorico, valorParaGrafico } from "@/lib/historico";
import { cn } from "@/lib/utils";
import type { HistoricoItem } from "@/types/fp";

/**
 * Micro-gráfico SVG de evolución de la nota de corte. Sin librerías de chart:
 * un trazo por cada tramo consecutivo de la misma escala, área muy suave y
 * puntos. No conecta cursos con huecos ni escalas distintas.
 */
export function Sparkline({
  historico,
  escalaMaxima = 10,
  width = 76,
  height = 28,
  className,
}: {
  historico?: HistoricoItem[];
  /** Escala del registro actual; solo se usa si un punto antiguo no la trae. */
  escalaMaxima?: number;
  width?: number;
  height?: number;
  className?: string;
}) {
  const analisis = analizarHistorico(historico, escalaMaxima);
  const numericos = analisis.numericos;

  if (numericos.length === 0) {
    const soloEstados = analisis.puntos.length > 0;
    return (
      <span
        className={cn("tnum inline-block text-right text-[11px] text-muted-foreground", className)}
        aria-label={
          soloEstados
            ? "Cursos publicados sin nota de corte numérica"
            : "Sin serie histórica publicada"
        }
        title={soloEstados ? "Cursos publicados sin nota numérica" : "Sin serie histórica publicada"}
      >
        —
      </span>
    );
  }

  const normalizado = analisis.normalizado;
  const padX = 4;
  const padY = 5;
  const anios = numericos.map((punto) => Number.parseInt(punto.curso.slice(0, 4), 10));
  const anioMin = Math.min(...anios);
  const anioMax = Math.max(...anios);
  const rangoAnios = Math.max(1, anioMax - anioMin);

  const x = (curso: string) => {
    if (anioMax === anioMin) return width - padX - 1;
    const anio = Number.parseInt(curso.slice(0, 4), 10);
    return padX + ((anio - anioMin) * (width - padX * 2)) / rangoAnios;
  };

  const valores = numericos.map(
    (punto) => valorParaGrafico(punto, normalizado) ?? 0,
  );
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const rango = max - min;
  const y = (valor: number) =>
    rango === 0 ? height / 2 : padY + (1 - (valor - min) / rango) * (height - padY * 2);

  const coords = new Map<string, { x: number; y: number }>();
  for (const punto of numericos) {
    const valor = valorParaGrafico(punto, normalizado) ?? 0;
    coords.set(punto.curso, { x: x(punto.curso), y: y(valor) });
  }

  const descripcion = `Evolución de la nota de corte: ${numericos
    .map((punto) => {
      const escala =
        analisis.normalizado || punto.escalaMaxima !== escalaMaxima
          ? ` sobre ${punto.escalaMaxima}`
          : "";
      return `${punto.curso} ${formatNotaCompacta(punto.notaCorte)}${escala}`;
    })
    .join(", ")}${analisis.normalizado ? " (escalas distintas; trazo sin conectar entre escalas)" : ""}`;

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
      {analisis.tramos.map((tramo, indice) => {
        if (tramo.puntos.length < 2) return null;
        const puntosTramo = tramo.puntos.map((punto) => coords.get(punto.curso)!);
        const trazo = puntosTramo
          .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
          .join(" ");
        const area = `${trazo} L${puntosTramo[puntosTramo.length - 1]!.x.toFixed(1)},${height - 1} L${puntosTramo[0]!.x.toFixed(1)},${height - 1} Z`;
        return (
          <g key={`${tramo.escalaMaxima}-${indice}`}>
            <path d={area} fill="var(--accent-strong)" fillOpacity="0.1" />
            <path
              d={trazo}
              fill="none"
              stroke="var(--accent-strong)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
      {numericos.map((punto) => {
        const c = coords.get(punto.curso)!;
        const esUltimo = punto.curso === numericos[numericos.length - 1]!.curso;
        return (
          <circle
            key={punto.curso}
            cx={c.x}
            cy={c.y}
            r={esUltimo ? 2.7 : 1.5}
            fill={esUltimo ? "var(--accent-strong)" : "var(--surface-solid)"}
            stroke="var(--accent-strong)"
            strokeWidth={esUltimo ? 1.4 : 1.1}
          />
        );
      })}
    </svg>
  );
}
