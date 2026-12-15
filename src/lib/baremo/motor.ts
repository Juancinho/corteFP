import type {
  ComponenteBaremo,
  GradoBaremo,
  PasoBaremo,
  ReglaBaremo,
  ReglaGrado,
  ResultadoBaremo,
  TramoAntiguedad,
  ValoresBaremo,
  ViaBaremo,
} from "@/types/baremo-base";
import { formatNota } from "@/lib/format";

export const GRADOS_BAREMO_ORDEN: readonly GradoBaremo[] = [
  "basico",
  "medio",
  "superior",
  "especializacion",
];

export const GRADO_BAREMO_LABEL: Record<GradoBaremo, string> = {
  basico: "Grado Básico",
  medio: "Grado Medio",
  superior: "Grado Superior",
  especializacion: "Curso de Especialización",
};

export function redondear2(valor: number): number {
  // Pequeño epsilon relativo para redondeo half-up estable con binarios (p. ej. 7,25 × 1,7).
  return Math.round((valor + Math.sign(valor) * 1e-9) * 100) / 100;
}

/** Año natural de referencia de la convocatoria: «2026-2027» → 2026. */
export function anioSolicitudDeCurso(curso: string): number {
  const anio = Number(curso.slice(0, 4));
  return Number.isFinite(anio) ? anio : new Date().getFullYear();
}

function parsearNumero(raw: string): number | null {
  const limpio = raw.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(limpio)) return null;
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : null;
}

export function gradosDisponibles(regla: ReglaBaremo): GradoBaremo[] {
  return GRADOS_BAREMO_ORDEN.filter((grado) => Boolean(regla.grados[grado]));
}

export function gradoPorDefecto(regla: ReglaBaremo): GradoBaremo {
  const disponibles = gradosDisponibles(regla);
  if (disponibles.includes("superior")) return "superior";
  return disponibles[0] ?? "superior";
}

export function getReglaGrado(regla: ReglaBaremo, grado: GradoBaremo): ReglaGrado | null {
  return regla.grados[grado] ?? null;
}

export function getVia(grado: ReglaGrado, viaId: string | null | undefined): ViaBaremo | null {
  if (!viaId) return null;
  return grado.vias.find((via) => via.id === viaId) ?? null;
}

export function getComponente(
  via: ViaBaremo,
  componenteId: string,
): ComponenteBaremo | undefined {
  return via.componentes.find((componente) => componente.id === componenteId);
}

export function maximoComponente(componente: ComponenteBaremo, via: ViaBaremo): number {
  switch (componente.tipo) {
    case "nota":
      return componente.max ?? 10;
    case "opcion":
      return Math.max(...componente.opciones.map((opcion) => opcion.puntos));
    case "antiguedad":
      return Math.max(...componente.tramos.map((tramo) => tramo.puntos));
    case "multiplicador": {
      const base = getComponente(via, componente.baseId);
      const maxBase = base?.tipo === "nota" ? (base.max ?? 10) : 10;
      return redondear2(maxBase * (Math.max(...componente.opciones.map((o) => o.factor)) - 1));
    }
    case "puntos_fijos":
      return componente.puntos;
  }
}

export function maximoVia(via: ViaBaremo): number {
  return redondear2(
    via.componentes.reduce((total, componente) => total + maximoComponente(componente, via), 0),
  );
}

function buscarTramo(tramos: TramoAntiguedad[], anios: number): TramoAntiguedad | null {
  return (
    tramos.find(
      (tramo) =>
        anios >= tramo.desdeAnios &&
        (tramo.hastaAnios === null || anios <= tramo.hastaAnios),
    ) ?? null
  );
}

export function tramoParaAnio(
  componente: Extract<ComponenteBaremo, { tipo: "antiguedad" }>,
  anio: number,
  anioSolicitud: number,
): TramoAntiguedad | null {
  if (anio > anioSolicitud || anio < anioSolicitud - 80) return null;
  return buscarTramo(componente.tramos, anioSolicitud - anio);
}

/** Opciones del selector de año: los últimos 8 cursos, con la última agrupada. */
export function opcionesAnio(anioSolicitud: number, visible = 7): { valor: string; etiqueta: string }[] {
  const opciones: { valor: string; etiqueta: string }[] = [];
  for (let offset = 0; offset < visible; offset += 1) {
    const anio = anioSolicitud - offset;
    opciones.push({
      valor: String(anio),
      etiqueta: offset === 0 ? `${anio} (mismo año de la solicitud)` : String(anio),
    });
  }
  const limite = anioSolicitud - visible;
  opciones.push({ valor: String(limite), etiqueta: `${limite} o antes` });
  return opciones;
}

export function validarValorComponente(
  componente: ComponenteBaremo,
  valorRaw: string | undefined,
  anioSolicitud: number,
): { valor: number | string | null; error: string | null } {
  const raw = (valorRaw ?? "").trim();
  if (!raw) return { valor: null, error: null };

  switch (componente.tipo) {
    case "nota": {
      const numero = parsearNumero(raw);
      const min = componente.min ?? 0;
      const max = componente.max ?? 10;
      if (numero === null) {
        return { valor: null, error: `Introduce una nota válida entre ${min} y ${max}.` };
      }
      if (numero < min || numero > max) {
        return { valor: null, error: `La nota debe estar entre ${min} y ${max}.` };
      }
      const decimales = componente.decimales ?? 2;
      const factor = 10 ** decimales;
      return {
        valor: Math.round((numero + Math.sign(numero) * 1e-9) * factor) / factor,
        error: null,
      };
    }
    case "opcion": {
      const opcion = componente.opciones.find((item) => item.valor === raw);
      return opcion ? { valor: raw, error: null } : { valor: null, error: null };
    }
    case "antiguedad": {
      if (!/^\d{4}$/.test(raw)) return { valor: null, error: "Elige un año válido." };
      const anio = Number(raw);
      if (anio > anioSolicitud) {
        return { valor: null, error: `El año no puede ser posterior a ${anioSolicitud}.` };
      }
      if (!tramoParaAnio(componente, anio, anioSolicitud)) {
        return { valor: null, error: "Ese año no está contemplado en la convocatoria." };
      }
      return { valor: anio, error: null };
    }
    case "multiplicador": {
      const opcion = componente.opciones.find((item) => item.valor === raw);
      return opcion ? { valor: raw, error: null } : { valor: null, error: null };
    }
    case "puntos_fijos":
      return { valor: null, error: null };
  }
}

/**
 * Evalúa una regla de baremo de forma pura y determinista.
 * No conoce React, DOM ni almacenamiento: recibe la regla y los valores y
 * devuelve la puntuación con el desglose paso a paso.
 */
export function evaluarBaremo(
  regla: ReglaBaremo,
  grado: GradoBaremo | null,
  viaId: string | null,
  valores: ValoresBaremo,
  anioSolicitud: number = anioSolicitudDeCurso(regla.curso),
): ResultadoBaremo {
  const base: ResultadoBaremo = {
    estado: "no_aplicable",
    reglaId: regla.id,
    comunidadId: regla.comunidadId,
    curso: regla.curso,
    grado,
    viaId,
    total: 0,
    escalaMaxima: 0,
    maximoVia: 0,
    pasos: [],
    faltan: [],
    errores: {},
    avisos: [...(regla.avisos ?? [])],
  };

  const reglaGrado = grado ? getReglaGrado(regla, grado) : null;
  const via = reglaGrado && viaId ? getVia(reglaGrado, viaId) : null;
  if (!reglaGrado || !via) return base;

  const avisos = [...base.avisos, ...(reglaGrado.avisos ?? [])];
  const pasos: PasoBaremo[] = [];
  const faltan: string[] = [];
  const errores: Record<string, string> = {};
  const puntosPorComponente = new Map<string, number>();
  const etiquetas = new Map<string, string>();

  const anotarFalta = (componente: ComponenteBaremo) => {
    if (!faltan.includes(componente.id)) faltan.push(componente.id);
  };

  for (const componente of via.componentes) {
    etiquetas.set(componente.id, componente.etiqueta);
    if (componente.tipo === "puntos_fijos") {
      const puntos = redondear2(componente.puntos);
      puntosPorComponente.set(componente.id, puntos);
      pasos.push({
        componenteId: componente.id,
        etiqueta: componente.etiqueta,
        detalle: componente.ayuda ?? "Puntuación fija de tu vía de acceso",
        puntos,
      });
      continue;
    }

    const resultado = validarValorComponente(componente, valores[componente.id], anioSolicitud);
    if (resultado.error) {
      errores[componente.id] = resultado.error;
      continue;
    }
    if (resultado.valor === null) {
      anotarFalta(componente);
      continue;
    }

    switch (componente.tipo) {
      case "nota": {
        const puntos = redondear2(resultado.valor as number);
        puntosPorComponente.set(componente.id, puntos);
        pasos.push({
          componenteId: componente.id,
          etiqueta: componente.etiqueta,
          detalle: componente.etiqueta,
          puntos,
        });
        break;
      }
      case "opcion": {
        const opcion = componente.opciones.find((item) => item.valor === resultado.valor)!;
        const puntos = redondear2(opcion.puntos);
        puntosPorComponente.set(componente.id, puntos);
        pasos.push({
          componenteId: componente.id,
          etiqueta: componente.etiqueta,
          detalle: opcion.etiqueta,
          puntos,
        });
        break;
      }
      case "antiguedad": {
        const anio = resultado.valor as number;
        const tramo = tramoParaAnio(componente, anio, anioSolicitud)!;
        const puntos = redondear2(tramo.puntos);
        puntosPorComponente.set(componente.id, puntos);
        pasos.push({
          componenteId: componente.id,
          etiqueta: componente.etiqueta,
          detalle: `Año ${anio}: ${tramo.etiqueta}`,
          puntos,
        });
        break;
      }
      case "multiplicador": {
        const opcion = componente.opciones.find((item) => item.valor === resultado.valor)!;
        const basePuntos = puntosPorComponente.get(componente.baseId);
        if (basePuntos === undefined) {
          // La nota base no es válida o está vacía: no se puede aplicar el factor.
          if (!errores[componente.baseId] && !faltan.includes(componente.baseId)) {
            const baseComp = getComponente(via, componente.baseId);
            if (baseComp) anotarFalta(baseComp);
          }
          anotarFalta(componente);
          break;
        }
        const extra = redondear2(basePuntos * (opcion.factor - 1));
        const resultante = redondear2(basePuntos * opcion.factor);
        puntosPorComponente.set(componente.id, extra);
        pasos.push({
          componenteId: componente.id,
          etiqueta: componente.etiqueta,
          detalle: `${opcion.etiqueta}: ${formatNota(basePuntos)} × ${String(opcion.factor).replace(".", ",")} = ${formatNota(resultante)}`,
          puntos: extra,
        });
        break;
      }
    }
  }

  const suma = redondear2(pasos.reduce((total, paso) => total + paso.puntos, 0));
  let total = suma;
  if (suma > reglaGrado.escalaMaxima + 0.001) {
    total = reglaGrado.escalaMaxima;
    avisos.push("La suma de conceptos supera el máximo de la escala; se aplica el máximo.");
  }

  const maxVia = maximoVia(via);
  if (maxVia < reglaGrado.escalaMaxima) {
    avisos.push(
      `Con tu vía de acceso, el máximo alcanzable es ${formatNota(maxVia)} puntos; la escala general de esta comunidad es sobre ${reglaGrado.escalaMaxima}.`,
    );
  }

  const estado = Object.keys(errores).length > 0 ? "incompleto" : faltan.length > 0 ? "incompleto" : "ok";
  return {
    ...base,
    estado,
    total,
    escalaMaxima: reglaGrado.escalaMaxima,
    maximoVia: maxVia,
    pasos,
    faltan,
    errores,
    avisos,
  };
}

/** Nota normalizada a base 10 solo para resúmenes; no usar para comparar comunidades. */
export function notaEquivalente10(resultado: ResultadoBaremo): number | null {
  if (resultado.estado !== "ok" || resultado.escalaMaxima <= 0) return null;
  return redondear2((resultado.total * 10) / resultado.escalaMaxima);
}

export function etiquetaFaltante(via: ViaBaremo, componenteId: string): string {
  return getComponente(via, componenteId)?.etiqueta ?? componenteId;
}
