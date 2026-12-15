import {
  PROCESO_LABEL,
  TIPO_FASE_LABEL,
  ULTIMO_MES_CURSO_EN_CURSO,
  ZONA_HORARIA_MADRID,
  type TipoFaseCalendario,
} from "@/types/calendario-base";
import { GRADO_LABEL, MODALIDAD_LABEL } from "@/lib/constants";
import type { ComunidadId, Grado } from "@/types/fp";
import type { CursoCalendario, FaseCalendario } from "@/types/calendario";

/**
 * Utilidades puras del calendario de admisión: fechas, zona horaria de Madrid,
 * cuenta atrás, exportación .ics y enlace a Google Calendar. Sin dependencias
 * externas y sin Zod para que puedan importarse desde componentes cliente.
 */

export const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

export const MESES_LARGOS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const DIA_MS = 86_400_000;

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, "0");
}

function partesISO(fecha: string): { anio: number; mes: number; dia: number } {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return { anio, mes, dia };
}

/* ───────────────────────── Formato de fechas (sin zona horaria) ───────────────────────── */

/**
 * Formatea una fecha AAAA-MM-DD sin usar `Date` ni `Intl`: así el HTML del
 * servidor y el del cliente coinciden siempre, independientemente del ICU del
 * navegador o de la zona horaria del dispositivo.
 */
export function formatFechaCalendario(
  iso: string,
  opciones: { anio?: boolean; largo?: boolean } = {},
): string {
  const { anio, mes, dia } = partesISO(iso);
  const conAnio = opciones.anio ?? true;
  const nombreMes = opciones.largo ? MESES_LARGOS[mes - 1] : MESES_CORTOS[mes - 1];
  if (opciones.largo) {
    return `${dia} de ${nombreMes}${conAnio ? ` de ${anio}` : ""}`;
  }
  return `${dia} ${nombreMes}${conAnio ? ` ${anio}` : ""}`;
}

/** "20 jul 2026" → "20/07/2026". */
export function formatFechaNumerica(iso: string): string {
  const { anio, mes, dia } = partesISO(iso);
  return `${dosDigitos(dia)}/${dosDigitos(mes)}/${anio}`;
}

/** "2026-06" → "Junio de 2026". */
export function etiquetaMes(ym: string): string {
  const [anio, mes] = ym.split("-").map(Number);
  const nombre = MESES_LARGOS[mes - 1] ?? ym;
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} de ${anio}`;
}

export function textoHorario(fase: FaseCalendario): string | null {
  if (fase.precision !== "con_hora") return null;
  if (fase.horaInicio && fase.horaFin) {
    return `de ${fase.horaInicio} a ${fase.horaFin} (hora peninsular)`;
  }
  if (fase.horaFin) return `hasta las ${fase.horaFin} (hora peninsular)`;
  if (fase.horaInicio) return `a partir de las ${fase.horaInicio} (hora peninsular)`;
  return null;
}

function sufijoHoraCompacto(fase: FaseCalendario): string {
  if (fase.precision !== "con_hora") return "";
  if (fase.horaInicio && fase.horaFin) return ` · ${fase.horaInicio}–${fase.horaFin} (h. peninsular)`;
  if (fase.horaFin) return ` · hasta las ${fase.horaFin} (h. peninsular)`;
  if (fase.horaInicio) return ` · desde las ${fase.horaInicio} (h. peninsular)`;
  return "";
}

/** Etiqueta visual del plazo: «25 jun – 2 jul 2026 · hasta las 12:00 (h. peninsular)». */
export function formatRangoFases(fase: FaseCalendario): string {
  const hora = sufijoHoraCompacto(fase);
  if (fase.fechaFin === null) {
    return `Desde ${formatFechaCalendario(fase.fechaInicio)} · sin cierre publicado${hora}`;
  }
  if (fase.fechaInicio === fase.fechaFin) {
    return `${formatFechaCalendario(fase.fechaInicio)}${hora}`;
  }
  const inicio = partesISO(fase.fechaInicio);
  const fin = partesISO(fase.fechaFin);
  if (inicio.anio === fin.anio) {
    return `${formatFechaCalendario(fase.fechaInicio, { anio: false })} – ${formatFechaCalendario(fase.fechaFin)}${hora}`;
  }
  return `${formatFechaCalendario(fase.fechaInicio)} – ${formatFechaCalendario(fase.fechaFin)}${hora}`;
}

/** Versión larga para lectores de pantalla y descripciones de calendario. */
export function formatRangoFasesLargo(fase: FaseCalendario): string {
  const hora = textoHorario(fase);
  const cola = hora ? `, ${hora}` : "";
  if (fase.fechaFin === null) {
    return `Desde el ${formatFechaCalendario(fase.fechaInicio, { largo: true })}, sin fecha de cierre publicada${cola}`;
  }
  if (fase.fechaInicio === fase.fechaFin) {
    return `${formatFechaCalendario(fase.fechaInicio, { largo: true })}${cola}`;
  }
  return `Del ${formatFechaCalendario(fase.fechaInicio, { largo: true })} al ${formatFechaCalendario(fase.fechaFin, { largo: true })}, ambos inclusive${cola}`;
}

export function etiquetaNiveles(niveles: readonly Grado[]): string {
  if (niveles.length === 0) return "Todas las enseñanzas";
  const nombres = niveles.map((nivel) => GRADO_LABEL[nivel]);
  if (nombres.length === 1) return nombres[0]!;
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

export function etiquetaTipoFase(tipo: TipoFaseCalendario): string {
  return TIPO_FASE_LABEL[tipo];
}

/* ───────────────────────── Tiempo en Europe/Madrid ───────────────────────── */

export interface PartesMadrid {
  anio: number;
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
}

const formateadorMadrid = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONA_HORARIA_MADRID,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Descompone un instante en la fecha y hora de pared de Europe/Madrid. */
export function partesMadrid(ahora: Date): PartesMadrid {
  const partes = formateadorMadrid.formatToParts(ahora);
  const leer = (tipo: Intl.DateTimeFormatPartTypes) =>
    Number(partes.find((parte) => parte.type === tipo)?.value ?? "0");
  return {
    anio: leer("year"),
    mes: leer("month"),
    dia: leer("day"),
    hora: leer("hour") % 24,
    minuto: leer("minute"),
  };
}

/** Instante → "AAAA-MM-DDTHH:MM" en hora de Madrid. */
export function fechaHoraMadrid(ahora: Date): string {
  const p = partesMadrid(ahora);
  return `${p.anio}-${dosDigitos(p.mes)}-${dosDigitos(p.dia)}T${dosDigitos(p.hora)}:${dosDigitos(p.minuto)}`;
}

/** Instante → "AAAA-MM-DD" en hora de Madrid. */
export function fechaMadrid(ahora: Date): string {
  return fechaHoraMadrid(ahora).slice(0, 10);
}

/** Curso de admisión objetivo a partir de una fecha de Madrid (AAAA-MM-DD). */
export function cursoDeAdmisionDesdeFecha(fecha: string): string {
  const { anio, mes } = partesISO(fecha);
  const inicio = mes <= ULTIMO_MES_CURSO_EN_CURSO ? anio : anio + 1;
  return `${inicio}-${inicio + 1}`;
}

/** Curso de admisión objetivo en un instante dado (hora de Madrid). */
export function cursoDeAdmision(ahora: Date): string {
  return cursoDeAdmisionDesdeFecha(fechaMadrid(ahora));
}

/** true si `curso` es anterior al curso objetivo (fechas solo informativas). */
export function esCursoAnterior(curso: string, cursoObjetivo: string): boolean {
  return curso < cursoObjetivo;
}

/* ───────────────────────── Aritmética de fechas de calendario ───────────────────────── */

function msUTC(fecha: string): number {
  const { anio, mes, dia } = partesISO(fecha);
  return Date.UTC(anio, mes - 1, dia);
}

/** Suma días naturales a una fecha AAAA-MM-DD (sin efectos de cambio de hora). */
export function sumarDiasISO(fecha: string, dias: number): string {
  const { anio, mes, dia } = partesISO(fecha);
  const resultado = new Date(Date.UTC(anio, mes - 1, dia + dias));
  return `${resultado.getUTCFullYear()}-${dosDigitos(resultado.getUTCMonth() + 1)}-${dosDigitos(resultado.getUTCDate())}`;
}

/** Días naturales entre dos fechas AAAA-MM-DD (b − a). */
export function diasEntreFechas(desde: string, hasta: string): number {
  return Math.round((msUTC(hasta) - msUTC(desde)) / DIA_MS);
}

/* ───────────────────────── Estado temporal y próximo hito ───────────────────────── */

export interface SituacionFase {
  estado: "proximo" | "abierto" | "finalizado";
  /** El plazo abierto termina hoy (último día para presentarlo). */
  esUltimoDia: boolean;
  /** Días naturales hasta el inicio (0 si ya empezó o empieza hoy). */
  diasHastaInicio: number;
  /** Días naturales hasta el cierre (0 si cierra hoy); null si no tiene cierre. */
  diasHastaFin: number | null;
  sinCierrePublicado: boolean;
}

type FaseConFechas = Pick<
  FaseCalendario,
  "fechaInicio" | "fechaFin" | "horaInicio" | "horaFin" | "precision"
>;

/**
 * Estado de una fase respecto a la fecha y hora actuales en Europe/Madrid.
 * `fechaHoy` = AAAA-MM-DD y `horaHoy` = HH:MM, ambas en hora de Madrid.
 */
export function situarFase(fase: FaseConFechas, fechaHoy: string, horaHoy: string): SituacionFase {
  const sinCierrePublicado = fase.fechaFin === null;
  const diasHastaFin = fase.fechaFin !== null ? diasEntreFechas(fechaHoy, fase.fechaFin) : null;

  if (fechaHoy < fase.fechaInicio) {
    return {
      estado: "proximo",
      esUltimoDia: false,
      diasHastaInicio: diasEntreFechas(fechaHoy, fase.fechaInicio),
      diasHastaFin,
      sinCierrePublicado,
    };
  }

  if (
    fechaHoy === fase.fechaInicio &&
    fase.precision === "con_hora" &&
    fase.horaInicio &&
    horaHoy < fase.horaInicio
  ) {
    return {
      estado: "proximo",
      esUltimoDia: false,
      diasHastaInicio: 0,
      diasHastaFin,
      sinCierrePublicado,
    };
  }

  if (fase.fechaFin !== null && fechaHoy > fase.fechaFin) {
    return {
      estado: "finalizado",
      esUltimoDia: false,
      diasHastaInicio: 0,
      diasHastaFin,
      sinCierrePublicado: false,
    };
  }

  // En el día de cierre con hora límite, a partir de esa hora el plazo se
  // considera cerrado (criterio conservador: «antes de las 12:00» cierra a las 12:00).
  if (
    fase.fechaFin !== null &&
    fechaHoy === fase.fechaFin &&
    fase.precision === "con_hora" &&
    fase.horaFin &&
    `${fechaHoy}T${horaHoy}` >= `${fase.fechaFin}T${fase.horaFin}`
  ) {
    return {
      estado: "finalizado",
      esUltimoDia: false,
      diasHastaInicio: 0,
      diasHastaFin,
      sinCierrePublicado: false,
    };
  }

  return {
    estado: "abierto",
    esUltimoDia: fase.fechaFin !== null && fechaHoy === fase.fechaFin,
    diasHastaInicio: 0,
    diasHastaFin,
    sinCierrePublicado,
  };
}

export interface ProximoHito {
  modo: "abierto" | "proximo";
  fase: FaseCalendario;
  situacion: SituacionFase;
}

function compararCierre(a: FaseCalendario, b: FaseCalendario): number {
  if (a.fechaFin === null && b.fechaFin === null) return a.fechaInicio.localeCompare(b.fechaInicio);
  if (a.fechaFin === null) return 1;
  if (b.fechaFin === null) return -1;
  return (
    a.fechaFin.localeCompare(b.fechaFin) ||
    (a.horaFin ?? "23:59").localeCompare(b.horaFin ?? "23:59") ||
    a.fechaInicio.localeCompare(b.fechaInicio) ||
    a.titulo.localeCompare(b.titulo, "es")
  );
}

function compararInicio(a: FaseCalendario, b: FaseCalendario): number {
  return (
    a.fechaInicio.localeCompare(b.fechaInicio) ||
    (a.horaInicio ?? "00:00").localeCompare(b.horaInicio ?? "00:00") ||
    a.titulo.localeCompare(b.titulo, "es")
  );
}

/**
 * Próximo hito de un conjunto de fases: si hay plazos abiertos, el que cierra
 * antes (los abiertos sin cierre quedan al final); si no, el siguiente en empezar.
 */
export function proximoHito(
  fases: readonly FaseCalendario[],
  fechaHoy: string,
  horaHoy: string,
): ProximoHito | null {
  const evaluadas = fases
    .map((fase) => ({ fase, situacion: situarFase(fase, fechaHoy, horaHoy) }))
    .filter((item) => item.situacion.estado !== "finalizado");

  if (evaluadas.length === 0) return null;

  const abiertas = evaluadas
    .filter((item) => item.situacion.estado === "abierto")
    .sort((a, b) => compararCierre(a.fase, b.fase));
  if (abiertas.length > 0) {
    return { modo: "abierto", ...abiertas[0]! };
  }

  const proximas = [...evaluadas].sort((a, b) => compararInicio(a.fase, b.fase));
  return { modo: "proximo", ...proximas[0]! };
}

/** Solo se exportan fases verificadas, no caducadas y del curso objetivo o posterior. */
export function faseEsExportable(
  curso: Pick<CursoCalendario, "curso" | "estadoVerificacion">,
  cursoObjetivo: string,
  situacion: SituacionFase,
): boolean {
  return (
    curso.estadoVerificacion === "verificado" &&
    !esCursoAnterior(curso.curso, cursoObjetivo) &&
    situacion.estado !== "finalizado"
  );
}

/* ───────────────────────── Exportación .ics y Google Calendar ───────────────────────── */

export interface FaseExportable {
  fase: FaseCalendario;
  comunidadId: ComunidadId;
  comunidadNombre: string;
  curso: string;
  urlFuente: string;
  fechaVerificacion: string;
}

export function resumenEvento(item: FaseExportable): string {
  return `${item.fase.titulo} · ${item.comunidadNombre} (${item.curso})`;
}

export function descripcionEvento(item: FaseExportable): string {
  const { fase } = item;
  const lineas: string[] = [];
  if (fase.descripcion) lineas.push(fase.descripcion, "");
  lineas.push(`Comunidad: ${item.comunidadNombre}`);
  lineas.push(`Curso: ${item.curso}`);
  lineas.push(`Enseñanzas: ${etiquetaNiveles(fase.niveles)}`);
  if (fase.colectivo !== "General") lineas.push(`Colectivo: ${fase.colectivo}`);
  if (fase.modalidad) lineas.push(`Modalidad: ${MODALIDAD_LABEL[fase.modalidad]}`);
  if (fase.proceso !== "ordinario") lineas.push(`Proceso: ${PROCESO_LABEL[fase.proceso]}`);
  if (fase.tipo !== "otro") lineas.push(`Tipo de trámite: ${TIPO_FASE_LABEL[fase.tipo]}`);
  const horario = textoHorario(fase);
  if (horario) lineas.push(`Horario: ${horario}`);
  if (fase.precision === "aproximada" && fase.notaPrecision) {
    lineas.push(`Fecha aproximada: ${fase.notaPrecision}`);
  }
  if (fase.fechaFin === null) {
    lineas.push("Sin fecha de cierre publicada en la fuente oficial.");
  }
  lineas.push(`Fuente oficial: ${item.urlFuente}`);
  lineas.push(`Fecha de verificación: ${formatFechaNumerica(item.fechaVerificacion)}`);
  lineas.push(
    "CorteFP · Fechas comprobadas en la fuente oficial; la convocatoria oficial prevalece.",
  );
  return lineas.join("\n");
}

/** Escapa texto para propiedades TEXT de iCalendar (RFC 5545 §3.3.11). */
export function escaparTextoICS(texto: string): string {
  return texto
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Pliega una línea para que no supere 75 octetos UTF-8 (RFC 5545 §3.1). */
export function plegarLineaICS(linea: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(linea).length <= 75) return linea;
  const trozos: string[] = [];
  let actual = "";
  let bytes = 0;
  let limite = 75;
  for (const caracter of linea) {
    const coste = encoder.encode(caracter).length;
    if (bytes + coste > limite && actual.length > 0) {
      trozos.push(actual);
      actual = ` ${caracter}`;
      bytes = 1 + coste;
      limite = 75;
    } else {
      actual += caracter;
      bytes += coste;
    }
  }
  if (actual.length > 0) trozos.push(actual);
  return trozos.join("\r\n");
}

function fechaCompacta(iso: string): string {
  return iso.replace(/-/g, "");
}

function timestampUTC(ahora: Date): string {
  return ahora.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

/**
 * Genera un calendario iCalendar (RFC 5545) con eventos de día completo.
 * Todo es síncrono y local: no hay backend ni peticiones de red.
 */
export function generarICS(
  items: readonly FaseExportable[],
  opciones: { ahora: Date; nombreCalendario?: string },
): string {
  const dtstamp = timestampUTC(opciones.ahora);
  const lineas: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CorteFP//Calendario de admision FP//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escaparTextoICS(opciones.nombreCalendario ?? "CorteFP · Calendario de admisión FP")}`,
    `X-WR-TIMEZONE:${ZONA_HORARIA_MADRID}`,
  ];

  for (const item of items) {
    const { fase } = item;
    const inicio = fechaCompacta(fase.fechaInicio);
    const finExclusivo = fechaCompacta(sumarDiasISO(fase.fechaFin ?? fase.fechaInicio, 1));
    const resumen = escaparTextoICS(resumenEvento(item));
    lineas.push(
      "BEGIN:VEVENT",
      `UID:${item.comunidadId}-${fase.id}@cortefp`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${inicio}`,
      `DTEND;VALUE=DATE:${finExclusivo}`,
      `SUMMARY:${resumen}`,
      `DESCRIPTION:${escaparTextoICS(descripcionEvento(item))}`,
      `URL:${item.urlFuente}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escaparTextoICS(`Mañana empieza: ${resumenEvento(item)}`)}`,
      "TRIGGER:-P1D",
      "END:VALARM",
    );
    if (fase.fechaFin !== null && fase.fechaFin > fase.fechaInicio) {
      lineas.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escaparTextoICS(`Mañana termina el plazo: ${resumenEvento(item)}`)}`,
        "TRIGGER;RELATED=END:-P1D",
        "END:VALARM",
      );
    }
    lineas.push("END:VEVENT");
  }

  lineas.push("END:VCALENDAR");
  return `${lineas.map(plegarLineaICS).join("\r\n")}\r\n`;
}

const GOOGLE_CALENDAR_BASE = "https://calendar.google.com/calendar/render";

/**
 * Enlace para abrir el evento en Google Calendar (sin backend). El parámetro
 * `dates` usa fechas AAAA-MM-DD con final exclusivo, igual que el .ics.
 */
export function generarGoogleCalendarUrl(item: FaseExportable): string {
  const { fase } = item;
  const inicio = fechaCompacta(fase.fechaInicio);
  const fin = fechaCompacta(sumarDiasISO(fase.fechaFin ?? fase.fechaInicio, 1));
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: resumenEvento(item),
    dates: `${inicio}/${fin}`,
    details: descripcionEvento(item),
  });
  return `${GOOGLE_CALENDAR_BASE}?${params.toString()}`;
}

export function slugify(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function nombreArchivoICS(etiqueta: string): string {
  const base = slugify(etiqueta);
  return `cortefp-${base || "calendario"}.ics`;
}
