import { useId } from "react";
import { LineChart } from "lucide-react";

import { formatCursoCorto, formatNota, formatNotaCompacta } from "@/lib/format";
import type { HistoricoItem } from "@/types/fp";

/**
 * Gráfico de línea limpio para la evolución histórica de una nota de corte.
 * SVG propio, responsive (viewBox) y con texto alternativo completo.
 */
export function TrendChart({
  historico,
  escalaMaxima,
  className,
}: {
  historico?: HistoricoItem[];
  escalaMaxima: number;
  className?: string;
}) {
  const gradId = useId().replace(/:/g, "");
  const puntos = (historico ?? []).filter(
    (p): p is { curso: string; notaCorte: number } => p.notaCorte !== null,
  );

  if (puntos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[20px] border border-dashed border-border bg-secondary/25 px-5 py-8 text-center">
        <span className="flex size-10 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
          <LineChart className="size-4" />
        </span>
        <p className="mt-3 text-[13px] font-semibold text-foreground">
          Sin serie histórica publicada
        </p>
        <p className="mt-1 max-w-xs text-[11.5px] leading-relaxed text-muted-foreground">
          Las fuentes cargadas no incluyen cortes de cursos anteriores para esta vía. No estimamos
          ni rellenamos la evolución.
        </p>
      </div>
    );
  }

  const width = 520;
  const height = 196;
  const margin = { top: 26, right: 18, bottom: 30, left: 38 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const valores = puntos.map((p) => p.notaCorte);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const padding = Math.max(0.35, (max - min) * 0.35);
  let yMin = Math.max(0, Math.floor((min - padding) * 10) / 10);
  let yMax = Math.min(escalaMaxima, Math.ceil((max + padding) * 10) / 10);
  if (yMax - yMin < 1) {
    yMax = Math.min(escalaMaxima, yMin + 1);
    if (yMax - yMin < 1) yMin = Math.max(0, yMax - 1);
  }

  const x = (index: number) =>
    margin.left +
    (puntos.length === 1 ? innerW / 2 : (index * innerW) / (puntos.length - 1));
  const y = (valor: number) =>
    margin.top + (1 - (valor - yMin) / (yMax - yMin)) * innerH;

  const coords = puntos.map((p, index) => ({ x: x(index), y: y(p.notaCorte), ...p }));
  const trazo = coords
    .map((c, index) => `${index === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const area = `${trazo} L${coords[coords.length - 1]!.x.toFixed(1)},${margin.top + innerH} L${coords[0]!.x.toFixed(1)},${margin.top + innerH} Z`;

  const pasos = 3;
  const lineasY = Array.from({ length: pasos + 1 }, (_, i) => yMin + ((yMax - yMin) * i) / pasos);
  const delta = valores.length >= 2 ? valores[valores.length - 1]! - valores[valores.length - 2]! : null;

  return (
    <div className={className}>
      <div className="rounded-[20px] border border-border bg-secondary/25 px-2 pt-2 pb-1 sm:px-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={`Evolución de los últimos cortes publicados: ${puntos
            .map((p) => `${p.curso}, ${formatNota(p.notaCorte)} sobre ${escalaMaxima}`)
            .join("; ")}`}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-strong)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent-strong)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {lineasY.map((valor, index) => (
            <g key={index}>
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={y(valor)}
                y2={y(valor)}
                stroke="var(--border)"
                strokeWidth="1"
                strokeDasharray={index === 0 ? undefined : "3 4"}
              />
              <text
                x={margin.left - 8}
                y={y(valor) + 3.5}
                textAnchor="end"
                style={{ fontSize: 10.5, fill: "var(--ink-faint)", fontWeight: 600 }}
              >
                {formatNotaCompacta(Math.round(valor * 10) / 10)}
              </text>
            </g>
          ))}

          <path d={area} fill={`url(#${gradId})`} />
          <path
            d={trazo}
            fill="none"
            stroke="var(--accent-strong)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {coords.map((c, index) => {
            const esUltimo = index === coords.length - 1;
            return (
              <g key={c.curso}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={esUltimo ? 5 : 3.8}
                  fill={esUltimo ? "var(--accent-strong)" : "var(--surface-solid)"}
                  stroke="var(--accent-strong)"
                  strokeWidth="2.2"
                />
                <text
                  x={c.x}
                  y={c.y - 12}
                  textAnchor="middle"
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    fill: "var(--foreground)",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {formatNota(c.notaCorte)}
                </text>
                <text
                  x={c.x}
                  y={height - 9}
                  textAnchor="middle"
                  style={{ fontSize: 10.5, fill: "var(--ink-faint)", fontWeight: 600 }}
                >
                  {formatCursoCorto(c.curso)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <p className="mt-2 px-1 text-[11px] leading-relaxed text-muted-foreground">
        {delta !== null
          ? `Del penúltimo al último curso con datos, el corte ${delta > 0 ? "subió" : delta < 0 ? "bajó" : "se mantuvo"} ${delta === 0 ? "sin cambios" : `${formatNota(Math.abs(delta))} puntos`}. El último corte publicado es orientativo, no una previsión del próximo curso.`
          : `Solo hay un curso publicado en esta serie. El último corte publicado es orientativo y puede cambiar cada curso.`}
      </p>
    </div>
  );
}
