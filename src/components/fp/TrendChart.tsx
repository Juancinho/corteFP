import { useId } from "react";
import { LineChart } from "lucide-react";

import { formatCursoCorto, formatNota, formatNotaCompacta } from "@/lib/format";
import {
  analizarHistorico,
  ESTADO_PUNTO_LABEL,
  textoVariacion,
  valorParaGrafico,
} from "@/lib/historico";
import type { HistoricoItem } from "@/types/fp";

/**
 * Gráfico de evolución de una nota de corte. SVG propio y accesible:
 * - 0 puntos numéricos: estado vacío honesto;
 * - 1 punto: valor puntual, sin línea ni variación;
 * - 2+ puntos: traza solo tramos de cursos consecutivos en la misma escala;
 *   si las escalas cambian, dibuja en base 10 normalizada y lo advierte.
 */
export function TrendChart({
  historico,
  escalaMaxima,
  className,
}: {
  historico?: HistoricoItem[];
  /** Escala del registro actual; solo se usa si un punto antiguo no trae la suya. */
  escalaMaxima: number;
  className?: string;
}) {
  const gradId = useId().replace(/:/g, "");
  const analisis = analizarHistorico(historico, escalaMaxima);
  const numericos = analisis.numericos;

  if (numericos.length === 0) {
    const soloEstados = analisis.puntos.length > 0;
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-[20px] border border-dashed border-border bg-secondary/25 px-5 py-8 text-center ${className ?? ""}`}
      >
        <span className="flex size-10 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
          <LineChart className="size-4" />
        </span>
        <p className="mt-3 text-[13px] font-semibold text-foreground">
          {soloEstados
            ? "Cursos publicados sin nota numérica"
            : "Sin serie histórica publicada"}
        </p>
        <p className="mt-1 max-w-xs text-[11.5px] leading-relaxed text-muted-foreground">
          {soloEstados
            ? `La fuente oficial publicó estos cursos sin una nota de corte numérica: ${analisis.puntos
                .map((punto) => `${punto.curso} (${ESTADO_PUNTO_LABEL[punto.estado]})`)
                .join(", ")}. No estimamos ni rellenamos la evolución.`
            : "La fuente oficial de esta convocatoria no incluye cursos anteriores para esta vía. No estimamos ni rellenamos la evolución."}
        </p>
      </div>
    );
  }

  if (numericos.length === 1) {
    const unico = numericos[0]!;
    return (
      <div className={className}>
        <div className="rounded-[20px] border border-border bg-secondary/25 px-4 py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[12px] font-medium text-muted-foreground">
              Único curso publicado · {unico.curso}
            </p>
            <p className="tnum text-[26px] leading-none font-semibold tracking-[-0.03em] text-foreground">
              {formatNota(unico.notaCorte)}
              <span className="ml-1 text-[12px] font-medium text-muted-foreground">
                / {unico.escalaMaxima}
              </span>
            </p>
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
            Solo hay un curso con nota numérica en la serie publicada. Hacen falta al menos dos
            cursos consecutivos en la misma escala para dibujar una línea o calcular una variación.
            No estimamos ni rellenamos la evolución.
          </p>
        </div>
      </div>
    );
  }

  const width = 520;
  const height = 196;
  const margin = { top: 26, right: 18, bottom: 30, left: 40 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const normalizado = analisis.normalizado;
  const valores = numericos.map((punto) => valorParaGrafico(punto, normalizado) ?? 0);
  const maxEscala = Math.max(...numericos.map((punto) => punto.escalaMaxima));
  const topeY = normalizado ? 10 : (analisis.escalaUnica ?? maxEscala);

  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const padding = Math.max(0.35, (max - min) * 0.35);
  let yMin = Math.max(0, Math.floor((min - padding) * 10) / 10);
  let yMax = Math.min(topeY, Math.ceil((max + padding) * 10) / 10);
  if (yMax - yMin < 1) {
    yMax = Math.min(topeY, yMin + 1);
    if (yMax - yMin < 1) yMin = Math.max(0, yMax - 1);
  }

  const anio = (curso: string) => Number.parseInt(curso.slice(0, 4), 10);
  const anios = numericos.map((punto) => anio(punto.curso));
  const anioMin = Math.min(...anios);
  const anioMax = Math.max(...anios);
  const rangoAnios = Math.max(1, anioMax - anioMin);

  const x = (curso: string) => {
    if (anioMax === anioMin) return margin.left + innerW / 2;
    return margin.left + ((anio(curso) - anioMin) * innerW) / rangoAnios;
  };
  const y = (valor: number) =>
    margin.top + (1 - (valor - yMin) / (yMax - yMin)) * innerH;

  const coords = new Map<string, { x: number; y: number; valor: number }>();
  for (const punto of numericos) {
    const valor = valorParaGrafico(punto, normalizado) ?? 0;
    coords.set(punto.curso, { x: x(punto.curso), y: y(valor), valor });
  }

  const pasos = 3;
  const lineasY = Array.from({ length: pasos + 1 }, (_, i) => yMin + ((yMax - yMin) * i) / pasos);
  const mostrarTodasEtiquetas = numericos.length <= 6;
  const noNumericos = analisis.puntos.filter((punto) => !punto.esNumerico);

  const textoPie = (() => {
    const variacion = textoVariacion(analisis.variacion);
    if (!variacion) {
      const motivo =
        analisis.huecos.length > 0
          ? "No hay dos cursos consecutivos en la misma escala para calcular una variación."
          : "Los cursos publicados no son consecutivos o cambian de escala, así que no se calcula una variación.";
      return `${motivo} Las notas de corte son orientativas y cambian cada curso.`;
    }
    if (analisis.tendencia) {
      return `Tendencia en los últimos ${analisis.tendencia.cursos} cursos consecutivos (misma escala): ${variacion.charAt(0).toLowerCase()}${variacion.slice(1)} Las notas de corte son orientativas y cambian cada curso.`;
    }
    return `Variación entre los dos últimos cursos consecutivos (misma escala): ${variacion.charAt(0).toLowerCase()}${variacion.slice(1)} Las notas de corte son orientativas y cambian cada curso.`;
  })();

  return (
    <div className={className}>
      <div className="rounded-[20px] border border-border bg-secondary/25 px-2 pt-2 pb-1 sm:px-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={`Evolución de la nota de corte: ${numericos
            .map(
              (punto) =>
                `${punto.curso}, ${formatNota(punto.notaCorte)} sobre ${punto.escalaMaxima}`,
            )
            .join("; ")}${normalizado ? ". Las escalas cambian entre cursos: el gráfico usa base 10 normalizada solo para dibujar" : ""}`}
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

          {analisis.tramos.map((tramo, indice) => {
            if (tramo.puntos.length < 2) return null;
            const puntosTramo = tramo.puntos.map((punto) => coords.get(punto.curso)!);
            const trazo = puntosTramo
              .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
              .join(" ");
            const area = `${trazo} L${puntosTramo[puntosTramo.length - 1]!.x.toFixed(1)},${margin.top + innerH} L${puntosTramo[0]!.x.toFixed(1)},${margin.top + innerH} Z`;
            return (
              <g key={`${tramo.escalaMaxima}-${indice}`}>
                <path d={area} fill={`url(#${gradId})`} />
                <path
                  d={trazo}
                  fill="none"
                  stroke="var(--accent-strong)"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

          {numericos.map((punto, index) => {
            const c = coords.get(punto.curso)!;
            const esUltimo = index === numericos.length - 1;
            const mostrarEtiqueta = mostrarTodasEtiquetas || esUltimo;
            return (
              <g key={punto.curso}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={esUltimo ? 5 : 3.8}
                  fill={esUltimo ? "var(--accent-strong)" : "var(--surface-solid)"}
                  stroke="var(--accent-strong)"
                  strokeWidth="2.2"
                />
                {mostrarEtiqueta && (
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
                    {formatNota(punto.notaCorte)}
                  </text>
                )}
                <text
                  x={c.x}
                  y={height - 9}
                  textAnchor="middle"
                  style={{ fontSize: 10.5, fill: "var(--ink-faint)", fontWeight: 600 }}
                >
                  {formatCursoCorto(punto.curso)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {normalizado && (
        <p className="mt-2 px-1 text-[11px] leading-relaxed text-muted-foreground">
          Las escalas cambian entre cursos. El eje y el trazo usan base 10 normalizada solo para
          poder dibujarlos; los valores oficiales y su escala están en la tabla de cursos.
          Tampoco se conectan puntos de escalas distintas.
        </p>
      )}

      {noNumericos.length > 0 && (
        <p className="mt-1 px-1 text-[11px] leading-relaxed text-muted-foreground">
          Cursos sin nota numérica:{" "}
          {noNumericos
            .map((punto) => `${punto.curso} (${ESTADO_PUNTO_LABEL[punto.estado]})`)
            .join(", ")}
          .
        </p>
      )}

      <p className="mt-2 px-1 text-[11px] leading-relaxed text-muted-foreground">{textoPie}</p>
    </div>
  );
}
