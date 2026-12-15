"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  Download,
  ExternalLink,
  Info,
  RotateCcw,
} from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  cursoDeAdmisionDesdeFecha,
  esCursoAnterior,
  etiquetaMes,
  etiquetaNiveles,
  faseEsExportable,
  fechaHoraMadrid,
  formatFechaCalendario,
  formatRangoFases,
  formatRangoFasesLargo,
  generarGoogleCalendarUrl,
  generarICS,
  nombreArchivoICS,
  proximoHito,
  situarFase,
  textoHorario,
  type FaseExportable,
  type SituacionFase,
} from "@/lib/calendario";
import { GRADO_LABEL, GRADO_ORDEN, MODALIDAD_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  PROCESO_LABEL,
  TIPO_FASE_LABEL,
  TIPOS_FASE_CALENDARIO,
  type TipoFaseCalendario,
} from "@/types/calendario-base";
import type { CalendarioComunidad, CursoCalendario, FaseCalendario } from "@/types/calendario";
import type { Grado } from "@/types/fp";

type FiltroNivel = "todos" | Grado;
type FiltroTipo = "todos" | TipoFaseCalendario;

interface FaseVisible {
  comunidad: CalendarioComunidad;
  curso: CursoCalendario;
  fase: FaseCalendario;
  /** null en el HTML estático y durante la hidratación: se calcula tras montar. */
  situacion: SituacionFase | null;
  cursoAnterior: boolean;
  exportable: boolean;
}

interface EntradaSinCalendario {
  comunidad: CalendarioComunidad;
  tipo: "pendiente" | "sin_verificar" | "sin_curso";
}

/* ───────────────────────── Reloj de Madrid (hidratación segura) ───────────────────────── */

// Snapshot en formato "AAAA-MM-DDTHH:MM" (hora de Madrid). El valor solo cambia
// cuando cambia el minuto, así useSyncExternalStore no provoca renderizados extra.
let ultimoSnapshot = "";
function snapshotAhoraMadrid(): string {
  const actual = fechaHoraMadrid(new Date());
  if (actual !== ultimoSnapshot) ultimoSnapshot = actual;
  return actual;
}

function suscribirReloj(notificar: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const intervalo = window.setInterval(notificar, 30_000);
  const alCambiarVisibilidad = () => {
    if (document.visibilityState === "visible") notificar();
  };
  const alEnfocar = () => notificar();
  document.addEventListener("visibilitychange", alCambiarVisibilidad);
  window.addEventListener("focus", alEnfocar);
  return () => {
    window.clearInterval(intervalo);
    document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    window.removeEventListener("focus", alEnfocar);
  };
}

/**
 * Devuelve la fecha y hora actuales en Europe/Madrid, o null en servidor y
 * durante la hidratación. Así el HTML estático nunca contiene cuentas atrás ni
 * etiquetas de estado que caduquen o difieran entre servidor y cliente.
 */
function useAhoraMadrid(): string | null {
  return React.useSyncExternalStore(suscribirReloj, snapshotAhoraMadrid, () => null);
}

/* ───────────────────────── Utilidades de exportación ───────────────────────── */

function descargarArchivo(nombre: string, contenido: string, tipo: string): void {
  const blob = new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.rel = "noopener";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function aFaseExportable(item: FaseVisible): FaseExportable {
  const fuente = item.fase.fuente ?? item.curso.fuente;
  return {
    fase: item.fase,
    comunidadId: item.comunidad.id,
    comunidadNombre: item.comunidad.nombre,
    curso: item.curso.curso,
    urlFuente: fuente.url,
    fechaVerificacion: fuente.fechaVerificacion,
  };
}

/* ───────────────────────── Subcomponentes ───────────────────────── */

function FiltroSelect({
  etiqueta,
  valor,
  onChange,
  children,
}: {
  etiqueta: string;
  valor: string;
  onChange: (valor: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[11.5px] font-medium text-muted-foreground">{etiqueta}</span>
      <Select value={valor} onValueChange={onChange}>
        <SelectTrigger aria-label={etiqueta} className="min-h-10 bg-[var(--surface-solid)]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </label>
  );
}

function EtiquetaEstado({ item }: { item: FaseVisible }) {
  if (item.cursoAnterior) {
    return (
      <span className="inline-flex items-center rounded-full border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--warning)]">
        Solo informativo
      </span>
    );
  }
  if (!item.situacion) return null;
  const { estado, esUltimoDia, diasHastaInicio } = item.situacion;
  if (estado === "finalizado") {
    return (
      <span className="inline-flex items-center rounded-full border border-border bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        Finalizado
      </span>
    );
  }
  if (estado === "abierto" && esUltimoDia) {
    return (
      <span className="inline-flex items-center rounded-full border border-[color-mix(in_srgb,var(--accent-strong)_30%,transparent)] bg-[color-mix(in_srgb,var(--accent-strong)_10%,transparent)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-strong)]">
        Último día
      </span>
    );
  }
  if (estado === "abierto") {
    return (
      <span className="inline-flex items-center rounded-full border border-[var(--success-border)] bg-[var(--success-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--success)]">
        Abierto
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-[var(--surface-solid)] px-2 py-0.5 text-[11px] font-medium text-foreground">
      {diasHastaInicio === 0 ? "Hoy" : "Próximo"}
    </span>
  );
}

function TarjetaSinCalendario({ entrada, curso }: { entrada: EntradaSinCalendario; curso: string }) {
  const { comunidad, tipo } = entrada;
  const titulo =
    tipo === "pendiente"
      ? `${comunidad.nombre} · Pendiente de publicación oficial`
      : tipo === "sin_curso"
        ? `${comunidad.nombre} · Sin calendario de ${curso}`
        : `${comunidad.nombre} · Calendario aún no verificado`;
  const texto =
    tipo === "pendiente"
      ? `La administración todavía no ha publicado el calendario de admisión de ${curso}. No mostramos fechas estimadas ni copiamos las del curso anterior como si fueran actuales.`
      : tipo === "sin_curso"
        ? `Todavía no tenemos fechas verificadas de ${curso} para esta comunidad. Consulta el calendario vigente en su portal oficial.`
        : "Todavía no hemos recopilado y verificado las fechas de esta comunidad. Mientras tanto, puedes consultar su portal oficial.";
  return (
    <li className="px-4 py-3.5 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ background: comunidad.color }}
          aria-hidden="true"
        />
        <h3 className="font-display text-[15px] leading-snug font-semibold tracking-[-0.02em] text-foreground">
          {titulo}
        </h3>
      </div>
      <p className="mt-1.5 max-w-[720px] text-[12.5px] leading-relaxed text-muted-foreground">
        {texto}
      </p>
      <a
        href={comunidad.portalAdmision.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-[12.5px] font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
      >
        {comunidad.portalAdmision.nombre}
        <ExternalLink className="size-3.5" aria-hidden="true" />
      </a>
    </li>
  );
}

/* ───────────────────────── Componente principal ───────────────────────── */

export function CalendarioExplorer({
  comunidades,
  comunidadFija = false,
}: {
  comunidades: CalendarioComunidad[];
  comunidadFija?: boolean;
}) {
  const cursosDisponibles = React.useMemo(() => {
    const estados = new Map<string, "verificado" | "pendiente_publicacion_oficial">();
    for (const elemento of comunidades) {
      for (const cursoDatos of elemento.cursos) {
        if (
          cursoDatos.estadoVerificacion === "verificado" ||
          !estados.has(cursoDatos.curso)
        ) {
          estados.set(cursoDatos.curso, cursoDatos.estadoVerificacion);
        }
      }
    }
    return [...estados.entries()].sort((a, b) => b[0].localeCompare(a[0], "es"));
  }, [comunidades]);
  // Por defecto se abre el último curso con fechas verificadas (para que la
  // página estática tenga cronología real); los cursos pendientes quedan en el
  // selector con su etiqueta honesta y su propio estado vacío.
  const cursoPorDefecto =
    cursosDisponibles.find(([, estado]) => estado === "verificado")?.[0] ??
    cursosDisponibles[0]?.[0] ??
    "";

  const [comunidad, setComunidad] = React.useState<string>(
    comunidadFija ? (comunidades[0]?.id ?? "") : "todas",
  );
  const [curso, setCurso] = React.useState<string>(cursoPorDefecto);
  const [nivel, setNivel] = React.useState<FiltroNivel>("todos");
  const [tipo, setTipo] = React.useState<FiltroTipo>("todos");
  const [proximos, setProximos] = React.useState(false);

  const [urlLista, setUrlLista] = React.useState(false);
  const ultimoSearchRef = React.useRef<string | null>(null);

  const [aviso, setAviso] = React.useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  // Lee los filtros de la URL al montar (la página es estática) y escucha cambios
  // de query del router, igual que el catálogo de ciclos y la ficha de comunidad.
  React.useEffect(() => {
    const aplicarParams = (qs: string) => {
      const params = new URLSearchParams(qs);
      if (!comunidadFija) {
        const comunidadParam = params.get("comunidad");
        setComunidad(
          comunidadParam && comunidades.some((c) => c.id === comunidadParam)
            ? comunidadParam
            : "todas",
        );
      }
      const cursoParam = params.get("curso");
      setCurso(
        cursoParam && cursosDisponibles.some(([elemento]) => elemento === cursoParam)
          ? cursoParam
          : cursoPorDefecto,
      );
      const nivelParam = params.get("nivel");
      setNivel(
        nivelParam && (nivelParam === "todos" || (GRADO_ORDEN as readonly string[]).includes(nivelParam))
          ? (nivelParam as FiltroNivel)
          : "todos",
      );
      const tipoParam = params.get("tipo");
      setTipo(
        tipoParam &&
          (tipoParam === "todos" || (TIPOS_FASE_CALENDARIO as readonly string[]).includes(tipoParam))
          ? (tipoParam as FiltroTipo)
          : "todos",
      );
      setProximos(params.get("proximos") === "1");
    };

    const search = window.location.search.replace(/^\?/, "");
    const qs = new URLSearchParams(search).toString();
    ultimoSearchRef.current = qs;
    /* eslint-disable react-hooks/set-state-in-effect */
    if (qs) aplicarParams(qs);
    setUrlLista(true);
    /* eslint-enable react-hooks/set-state-in-effect */

    const onParams = (event: Event) => {
      const siguiente = (event as CustomEvent<string>).detail ?? "";
      if (siguiente === ultimoSearchRef.current) return;
      ultimoSearchRef.current = siguiente;
      aplicarParams(siguiente);
    };
    window.addEventListener("cortefp:urlparams", onParams);
    return () => window.removeEventListener("cortefp:urlparams", onParams);
  }, [comunidadFija, comunidades, cursosDisponibles, cursoPorDefecto]);

  // Sincroniza los filtros con la URL para que sean compartibles y recargables.
  React.useEffect(() => {
    if (!urlLista || typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (!comunidadFija && comunidad !== "todas") params.set("comunidad", comunidad);
    if (curso && curso !== cursoPorDefecto) params.set("curso", curso);
    if (nivel !== "todos") params.set("nivel", nivel);
    if (tipo !== "todos") params.set("tipo", tipo);
    if (proximos) params.set("proximos", "1");
    const qs = params.toString();
    ultimoSearchRef.current = qs;
    const url = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", url);
  }, [urlLista, comunidadFija, comunidad, curso, cursoPorDefecto, nivel, tipo, proximos]);

  React.useEffect(() => {
    if (!aviso) return;
    const id = window.setTimeout(() => setAviso(null), 7000);
    return () => window.clearTimeout(id);
  }, [aviso]);

  const ahora = useAhoraMadrid();
  const fechaHoy = ahora ? ahora.slice(0, 10) : null;
  const horaHoy = ahora ? ahora.slice(11, 16) : "00:00";
  const cursoObjetivo = fechaHoy ? cursoDeAdmisionDesdeFecha(fechaHoy) : null;

  const comunidadesSeleccionadas = React.useMemo(
    () =>
      comunidad === "todas"
        ? comunidades
        : comunidades.filter((elemento) => elemento.id === comunidad),
    [comunidades, comunidad],
  );

  const registros = React.useMemo(
    () =>
      comunidadesSeleccionadas.map((elemento) => ({
        comunidad: elemento,
        curso: elemento.cursos.find((c) => c.curso === curso) ?? null,
      })),
    [comunidadesSeleccionadas, curso],
  );

  const sinCalendario = React.useMemo<EntradaSinCalendario[]>(() => {
    const lista: EntradaSinCalendario[] = [];
    for (const { comunidad: elemento, curso: cursoDatos } of registros) {
      if (!cursoDatos) {
        lista.push({
          comunidad: elemento,
          tipo: elemento.tieneCalendario ? "sin_curso" : "sin_verificar",
        });
      } else if (cursoDatos.estadoVerificacion === "pendiente_publicacion_oficial") {
        lista.push({ comunidad: elemento, tipo: "pendiente" });
      }
    }
    return lista;
  }, [registros]);

  const fasesCurso = React.useMemo<FaseVisible[]>(() => {
    const lista: FaseVisible[] = [];
    const cursoAnterior = Boolean(cursoObjetivo && esCursoAnterior(curso, cursoObjetivo));
    for (const { comunidad: elemento, curso: cursoDatos } of registros) {
      if (!cursoDatos || cursoDatos.estadoVerificacion !== "verificado") continue;
      for (const fase of cursoDatos.fases) {
        const situacion = fechaHoy ? situarFase(fase, fechaHoy, horaHoy) : null;
        lista.push({
          comunidad: elemento,
          curso: cursoDatos,
          fase,
          situacion,
          cursoAnterior,
          exportable: Boolean(
            situacion && cursoObjetivo && faseEsExportable(cursoDatos, cursoObjetivo, situacion),
          ),
        });
      }
    }
    return lista;
  }, [registros, curso, cursoObjetivo, fechaHoy, horaHoy]);

  const fasesFiltradas = React.useMemo(() => {
    return fasesCurso
      .filter((item) => {
        if (
          nivel !== "todos" &&
          item.fase.niveles.length > 0 &&
          !item.fase.niveles.includes(nivel)
        ) {
          return false;
        }
        if (tipo !== "todos" && item.fase.tipo !== tipo) return false;
        if (proximos && fechaHoy && item.situacion?.estado === "finalizado") return false;
        return true;
      })
      .sort(
        (a, b) =>
          a.fase.fechaInicio.localeCompare(b.fase.fechaInicio) ||
          (a.fase.horaInicio ?? "00:00").localeCompare(b.fase.horaInicio ?? "00:00") ||
          a.fase.titulo.localeCompare(b.fase.titulo, "es"),
      );
  }, [fasesCurso, nivel, tipo, proximos, fechaHoy]);

  const gruposPorMes = React.useMemo(() => {
    const grupos = new Map<string, FaseVisible[]>();
    for (const item of fasesFiltradas) {
      const clave = item.fase.fechaInicio.slice(0, 7);
      const actual = grupos.get(clave) ?? [];
      actual.push(item);
      grupos.set(clave, actual);
    }
    return [...grupos.entries()];
  }, [fasesFiltradas]);

  const exportables = React.useMemo(
    () => fasesFiltradas.filter((item) => item.exportable),
    [fasesFiltradas],
  );

  const cursoEsAnterior = Boolean(cursoObjetivo && esCursoAnterior(curso, cursoObjetivo));
  const cursoEsObjetivo = Boolean(cursoObjetivo && curso === cursoObjetivo);

  const hito = React.useMemo(() => {
    if (!fechaHoy || cursoEsAnterior) return null;
    const encontrado = proximoHito(
      fasesFiltradas.map((item) => item.fase),
      fechaHoy,
      horaHoy,
    );
    if (!encontrado) return null;
    const item = fasesFiltradas.find((elemento) => elemento.fase.id === encontrado.fase.id);
    return item ? { ...encontrado, item } : null;
  }, [fasesFiltradas, fechaHoy, horaHoy, cursoEsAnterior]);

  const hayFiltros =
    (!comunidadFija && comunidad !== "todas") ||
    curso !== cursoPorDefecto ||
    nivel !== "todos" ||
    tipo !== "todos" ||
    proximos;

  const limpiarFiltros = () => {
    if (!comunidadFija) setComunidad("todas");
    setCurso(cursoPorDefecto);
    setNivel("todos");
    setTipo("todos");
    setProximos(false);
  };

  const descargarFases = (
    items: FaseVisible[],
    etiquetaArchivo: string,
    nombreCalendario: string,
  ) => {
    if (items.length === 0) return;
    try {
      const contenido = generarICS(items.map(aFaseExportable), {
        ahora: new Date(),
        nombreCalendario,
      });
      descargarArchivo(
        nombreArchivoICS(etiquetaArchivo),
        contenido,
        "text/calendar;charset=utf-8",
      );
      setAviso({
        tipo: "ok",
        texto:
          items.length === 1
            ? "Calendario descargado. Ábrelo para añadir el plazo a tu app de calendario."
            : `Calendario descargado con ${items.length} plazos. Ábrelo para importarlos en tu app de calendario.`,
      });
    } catch {
      setAviso({
        tipo: "error",
        texto:
          "No se pudo generar el archivo .ics en este navegador. Prueba con el enlace de Google Calendar.",
      });
    }
  };

  const mostrarComunidad = !comunidadFija && comunidad === "todas";
  const sinVerificar = sinCalendario.filter((entrada) => entrada.tipo === "sin_verificar");
  const pendientesVisibles = sinCalendario.filter((entrada) => entrada.tipo !== "sin_verificar");
  const etiquetaDescarga =
    comunidad !== "todas" && !comunidadFija
      ? `calendario-${comunidad}-${curso}`
      : `calendario-${curso}`;
  const etiquetaCalendario =
    comunidad !== "todas" && !comunidadFija
      ? `Calendario de admisión FP · ${comunidadesSeleccionadas[0]?.nombre ?? comunidad} · ${curso}`
      : `Calendario de admisión FP · ${curso}`;

  // Comunidad fija sin ningún archivo de calendario: estado vacío honesto.
  if (comunidadFija && comunidades[0] && !comunidades[0].tieneCalendario) {
    const unica = comunidades[0];
    return (
      <div className="data-sheet px-5 py-8 sm:px-8 sm:py-10">
        <div className="max-w-[680px]">
          <h2 className="font-display text-[22px] font-semibold tracking-[-0.03em] text-foreground">
            Todavía no hemos verificado el calendario de {unica.nombre}
          </h2>
          <p className="mt-2.5 text-[14px] leading-relaxed text-muted-foreground">
            No publicamos fechas que no hayamos comprobado en la web oficial de la administración.
            Consulta el calendario de admisión vigente en el portal oficial de {unica.nombre} o
            revisa las comunidades que ya tienen calendario verificado.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            <a
              href={unica.portalAdmision.url}
              target="_blank"
              rel="noopener noreferrer"
              className="cta-button cta-primary self-start"
            >
              Portal oficial de {unica.nombre}
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
            <Link href="/calendario" prefetch={false} className="cta-button cta-ghost self-start">
              Ver todas las comunidades
            </Link>
          </div>
          <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
            Fuente oficial: {unica.portalAdmision.nombre}.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Barra de filtros */}
      <div className="data-sheet p-4 sm:p-5">
        <div
          className={cn(
            "grid gap-3",
            comunidadFija ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4",
          )}
        >
          {!comunidadFija && (
            <FiltroSelect etiqueta="Comunidad" valor={comunidad} onChange={setComunidad}>
              <SelectItem value="todas">Todas las comunidades</SelectItem>
              {comunidades.map((elemento) => (
                <SelectItem key={elemento.id} value={elemento.id}>
                  {elemento.nombre}
                </SelectItem>
              ))}
            </FiltroSelect>
          )}
          {cursosDisponibles.length > 0 && (
            <FiltroSelect etiqueta="Curso" valor={curso} onChange={setCurso}>
              {cursosDisponibles.map(([elemento, estado]) => (
                <SelectItem key={elemento} value={elemento}>
                  {estado === "pendiente_publicacion_oficial" ? `${elemento} · pendiente` : elemento}
                </SelectItem>
              ))}
            </FiltroSelect>
          )}
          <FiltroSelect etiqueta="Enseñanza" valor={nivel} onChange={(v) => setNivel(v as FiltroNivel)}>
            <SelectItem value="todos">Todas las enseñanzas</SelectItem>
            {GRADO_ORDEN.map((grado) => (
              <SelectItem key={grado} value={grado}>
                {GRADO_LABEL[grado]}
              </SelectItem>
            ))}
          </FiltroSelect>
          <FiltroSelect etiqueta="Trámite" valor={tipo} onChange={(v) => setTipo(v as FiltroTipo)}>
            <SelectItem value="todos">Todos los trámites</SelectItem>
            {TIPOS_FASE_CALENDARIO.map((elemento) => (
              <SelectItem key={elemento} value={elemento}>
                {TIPO_FASE_LABEL[elemento]}
              </SelectItem>
            ))}
          </FiltroSelect>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={proximos}
              onClick={() => setProximos((valor) => !valor)}
              className={cn(
                "inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors",
                proximos
                  ? "border-[color-mix(in_srgb,var(--accent-strong)_35%,transparent)] bg-[color-mix(in_srgb,var(--accent-strong)_10%,transparent)] text-[var(--accent-strong)]"
                  : "border-border bg-[var(--surface-solid)] text-foreground hover:bg-secondary",
              )}
            >
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Solo plazos abiertos o próximos
            </button>
            {hayFiltros && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-[var(--surface-solid)] px-3.5 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Limpiar filtros
              </button>
            )}
          </div>
          <p className="tnum text-[12px] text-muted-foreground" aria-live="polite">
            {fasesFiltradas.length} {fasesFiltradas.length === 1 ? "fase" : "fases"} de {curso || "—"}
            {sinCalendario.length > 0
              ? ` · ${sinCalendario.length} ${sinCalendario.length === 1 ? "comunidad" : "comunidades"} sin fechas verificadas`
              : ""}
          </p>
        </div>
      </div>

      {/* Aviso de curso anterior (solo tras montar: depende de la fecha actual) */}
      {cursoEsAnterior && cursoObjetivo && (
        <div
          className="flex items-start gap-3 rounded-[14px] border border-[var(--warning-border)] bg-[var(--warning-bg)] px-4 py-3.5 text-[12.5px] leading-relaxed text-[var(--warning)] sm:px-5"
          role="note"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            <strong className="font-semibold">
              Curso {curso} · fechas solo informativas.
            </strong>{" "}
            Estás viendo el calendario de un curso anterior: estos plazos ya han pasado y no son
            los del curso {cursoObjetivo}. No se pueden añadir a tu calendario.
          </p>
        </div>
      )}

      {/* Cuenta atrás / próximo plazo: solo se calcula en cliente tras montar */}
      {fechaHoy && !cursoEsAnterior && hito && (
        <section
          aria-label="Próximo plazo"
          aria-live="polite"
          className="rounded-[18px] border border-border bg-[var(--surface-solid)] px-4 py-4 sm:px-6 sm:py-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[12px] font-medium text-[var(--ink-soft)]">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    hito.modo === "abierto" ? "bg-[var(--success)]" : "bg-[var(--accent-strong)]",
                  )}
                  aria-hidden="true"
                />
                {hito.modo === "abierto" ? "Plazo abierto" : "Próximo plazo"}
                <span className="font-normal text-muted-foreground">
                  · {hito.item.comunidad.nombre} · {curso}
                </span>
              </p>
              <h2 className="mt-1.5 font-display text-[19px] leading-snug font-semibold tracking-[-0.02em] text-foreground sm:text-[21px]">
                {hito.fase.titulo}
              </h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                {formatRangoFasesLargo(hito.fase)}
                {hito.fase.precision === "aproximada" && hito.fase.notaPrecision
                  ? ` · ${hito.fase.notaPrecision}`
                  : ""}
              </p>
            </div>
            <div className="shrink-0 sm:text-right">
              {hito.modo === "abierto" ? (
                <p className="tnum font-display text-[24px] leading-none font-semibold tracking-[-0.03em] text-foreground sm:text-[28px]">
                  {hito.situacion.diasHastaFin === null
                    ? "Sin cierre publicado"
                    : hito.situacion.esUltimoDia
                      ? "Último día"
                      : `Quedan ${hito.situacion.diasHastaFin} ${hito.situacion.diasHastaFin === 1 ? "día" : "días"}`}
                </p>
              ) : (
                <p className="tnum font-display text-[24px] leading-none font-semibold tracking-[-0.03em] text-foreground sm:text-[28px]">
                  {hito.situacion.diasHastaInicio === 0
                    ? "Empieza hoy"
                    : `Faltan ${hito.situacion.diasHastaInicio} ${hito.situacion.diasHastaInicio === 1 ? "día" : "días"}`}
                </p>
              )}
              <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                Hora peninsular (Europe/Madrid) · día de cierre incluido
              </p>
            </div>
          </div>
        </section>
      )}

      {fechaHoy && !cursoEsAnterior && cursoEsObjetivo && !hito && fasesFiltradas.length > 0 && (
        <p
          className="rounded-[14px] border border-border bg-[var(--surface-soft)] px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground sm:px-5"
          aria-live="polite"
        >
          No quedan plazos próximos de {curso} en la selección actual: todas las fases visibles ya
          han terminado.
        </p>
      )}

      {/* Pendientes de publicación oficial y comunidades sin fechas para este curso */}
      {pendientesVisibles.length > 0 && (
        <section aria-labelledby="pendientes-titulo">
          <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="pendientes-titulo"
              className="font-display text-[20px] font-semibold tracking-[-0.03em] text-foreground sm:text-[22px]"
            >
              Pendiente de publicación oficial
            </h2>
            <span className="text-[12px] text-muted-foreground">
              Sin fechas estimadas: solo se muestran cuando la administración las publica
            </span>
          </div>
          {cursosDisponibles.some(
            ([elemento, estado]) => estado === "verificado" && elemento !== curso,
          ) && (
            <p className="mb-2.5 text-[12px] leading-relaxed text-muted-foreground">
              Puedes consultar las fechas verificadas de cursos anteriores en el selector de
              curso: se mostrarán marcadas como solo informativas.
            </p>
          )}
          <ul className="data-sheet divide-y divide-border">
            {pendientesVisibles.map((entrada) => (
              <TarjetaSinCalendario key={entrada.comunidad.id} entrada={entrada} curso={curso} />
            ))}
          </ul>
        </section>
      )}

      {/* Cronología de fases verificadas */}
      {gruposPorMes.length > 0 && (
        <section aria-labelledby="cronologia-titulo" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="cronologia-titulo"
                className="font-display text-[20px] font-semibold tracking-[-0.03em] text-foreground sm:text-[22px]"
              >
                Cronología de plazos · {curso}
              </h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                Fechas comprobadas en la fuente oficial de cada comunidad. El día de cierre se
                incluye salvo que la fuente indique una hora límite. Si el curso seleccionado no
                es la convocatoria vigente, las fechas se marcan como solo informativas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => descargarFases(exportables, etiquetaDescarga, etiquetaCalendario)}
              disabled={!fechaHoy || exportables.length === 0}
              className="cta-button cta-ghost self-start disabled:cursor-not-allowed disabled:opacity-45"
              title={
                !fechaHoy
                  ? "Disponible al cargar la página"
                  : exportables.length === 0
                    ? "No hay plazos abiertos o próximos que exportar"
                    : "Descarga un archivo .ics con los plazos visibles"
              }
            >
              <Download className="size-4" aria-hidden="true" />
              Añadir a mi calendario ({exportables.length})
            </button>
          </div>

          <p
            aria-live="polite"
            className={cn(
              "text-[12px] leading-relaxed",
              aviso?.tipo === "error" ? "text-[var(--danger)]" : "text-[var(--success)]",
              !aviso && "sr-only",
            )}
          >
            {aviso?.texto ?? ""}
          </p>

          {gruposPorMes.map(([mes, fasesDelMes]) => (
            <div key={mes}>
              <h3 className="mb-2 px-1 text-[12.5px] font-semibold text-[var(--ink-soft)]">
                {etiquetaMes(mes)}
              </h3>
              <ol className="data-sheet divide-y divide-border">
                {fasesDelMes.map((item) => {
                  const { fase, comunidad: elemento, curso: cursoDatos } = item;
                  const fuente = fase.fuente ?? cursoDatos.fuente;
                  const horario = textoHorario(fase);
                  const meta = [
                    etiquetaNiveles(fase.niveles),
                    fase.modalidad ? MODALIDAD_LABEL[fase.modalidad] : null,
                    fase.colectivo !== "General" ? fase.colectivo : null,
                    fase.proceso !== "ordinario" ? PROCESO_LABEL[fase.proceso] : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <li
                      key={`${elemento.id}-${fase.id}`}
                      id={`fase-${elemento.id}-${fase.id}`}
                      className="grid gap-3 px-4 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-6"
                    >
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <time
                            dateTime={fase.fechaInicio}
                            className="tnum text-[12.5px] font-semibold text-foreground"
                          >
                            {formatRangoFases(fase)}
                          </time>
                          <span className="sr-only">{formatRangoFasesLargo(fase)}.</span>
                          {fase.precision === "aproximada" && (
                            <span className="inline-flex items-center rounded-full border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--warning)]">
                              Fecha aproximada
                            </span>
                          )}
                          {fase.precision === "abierta" && (
                            <span className="inline-flex items-center rounded-full border border-border bg-[var(--surface-soft)] px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                              Sin cierre publicado
                            </span>
                          )}
                        </p>

                        <h4 className="mt-1.5 font-display text-[16.5px] leading-snug font-semibold tracking-[-0.02em] text-foreground">
                          {fase.titulo}
                        </h4>

                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-relaxed text-muted-foreground">
                          {mostrarComunidad && (
                            <>
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="size-2 shrink-0 rounded-full"
                                  style={{ background: elemento.color }}
                                  aria-hidden="true"
                                />
                                <span className="font-medium text-[var(--ink-soft)]">
                                  {elemento.nombre}
                                </span>
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>{meta}</span>
                        </p>

                        {fase.descripcion && (
                          <p className="mt-1.5 max-w-[720px] text-[13px] leading-relaxed text-muted-foreground">
                            {fase.descripcion}
                          </p>
                        )}
                        {fase.notaPrecision && (
                          <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--warning)]">
                            {fase.notaPrecision}
                            {horario ? ` · ${horario}` : ""}
                          </p>
                        )}
                        {!fase.notaPrecision && horario && (
                          <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                            {horario}
                          </p>
                        )}

                        <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
                          Fuente:{" "}
                          <a
                            href={fuente.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
                          >
                            {fuente.nombre}
                            <ExternalLink className="size-3" aria-hidden="true" />
                          </a>
                          {" · "}
                          Verificado el{" "}
                          <span className="tnum">
                            {formatFechaCalendario(fuente.fechaVerificacion, { largo: true })}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end">
                        <EtiquetaEstado item={item} />
                        {item.exportable && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                descargarFases(
                                  [item],
                                  `calendario-${elemento.id}-${fase.id}`,
                                  `CorteFP · Calendario de admisión FP · ${fase.titulo}`,
                                )
                              }
                              aria-label={`Añadir «${fase.titulo}» a mi calendario (descarga .ics)`}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-[var(--surface-solid)] px-3 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary"
                            >
                              <CalendarPlus className="size-3.5" aria-hidden="true" />
                              Añadir (.ics)
                            </button>
                            <a
                              href={generarGoogleCalendarUrl(aFaseExportable(item))}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Añadir «${fase.titulo}» a Google Calendar (se abre en una pestaña nueva)`}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-[var(--surface-solid)] px-3 py-1.5 text-[12px] font-medium text-foreground underline-offset-4 transition-colors hover:bg-secondary"
                            >
                              Google Calendar
                              <ArrowUpRight className="size-3.5" aria-hidden="true" />
                            </a>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}

          <p className="max-w-[820px] px-1 text-[12px] leading-relaxed text-muted-foreground">
            Los archivos .ics y los enlaces a Google Calendar se generan en tu dispositivo, sin
            enviar datos a ningún servidor. Los recordatorios los gestiona tu aplicación de
            calendario. Si la administración modifica una fecha, vuelve a descargar el plazo: los
            eventos ya importados no se actualizan solos.
          </p>
        </section>
      )}

      {/* Comunidades sin calendario verificado todavía */}
      {sinVerificar.length > 0 && (
        <section aria-labelledby="sin-verificar-titulo">
          {comunidad === "todas" && !comunidadFija ? (
            <details className="data-sheet group overflow-hidden">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[13px] font-medium text-foreground sm:px-6 [&::-webkit-details-marker]:hidden">
                <span>
                  Comunidades sin calendario verificado todavía{" "}
                  <span className="tnum font-normal text-muted-foreground">
                    ({sinVerificar.length})
                  </span>
                </span>
                <span className="text-[12px] text-muted-foreground group-open:hidden">
                  Ver listado
                </span>
                <span className="hidden text-[12px] text-muted-foreground group-open:inline">
                  Ocultar
                </span>
              </summary>
              <ul className="divide-y divide-border border-t border-border">
                {sinVerificar.map((entrada) => (
                  <li
                    key={entrada.comunidad.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 sm:px-6"
                  >
                    <span className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: entrada.comunidad.color }}
                        aria-hidden="true"
                      />
                      {entrada.comunidad.nombre}
                    </span>
                    <a
                      href={entrada.comunidad.portalAdmision.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center gap-1.5 text-[12px] font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
                    >
                      Portal oficial
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
              <p className="border-t border-border px-4 py-3 text-[12px] leading-relaxed text-muted-foreground sm:px-6">
                Todavía no hemos recopilado y verificado sus fechas. No rellenamos el hueco con
                fechas estimadas ni con calendarios de otros cursos.
              </p>
            </details>
          ) : (
            <ul className="data-sheet divide-y divide-border">
              {sinVerificar.map((entrada) => (
                <TarjetaSinCalendario key={entrada.comunidad.id} entrada={entrada} curso={curso} />
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Estado vacío de la cronología */}
      {gruposPorMes.length === 0 && pendientesVisibles.length === 0 && sinVerificar.length === 0 && (
        <div className="data-sheet px-5 py-9 text-center sm:px-8">
          <h2 className="font-display text-[20px] font-semibold tracking-[-0.02em] text-foreground">
            No hay plazos que coincidan con los filtros
          </h2>
          <p className="mx-auto mt-2 max-w-[520px] text-[13px] leading-relaxed text-muted-foreground">
            Prueba a quitar el filtro de trámite, de enseñanza o el de plazos abiertos y próximos.
          </p>
          {hayFiltros && (
            <button type="button" onClick={limpiarFiltros} className="cta-button cta-ghost mt-5">
              <RotateCcw className="size-4" aria-hidden="true" />
              Limpiar filtros
            </button>
          )}
        </div>
      )}

      {gruposPorMes.length === 0 && fasesCurso.length > 0 && (
        <p className="px-1 text-[12.5px] leading-relaxed text-muted-foreground">
          Hay {fasesCurso.length} {fasesCurso.length === 1 ? "fase" : "fases"} verificadas de{" "}
          {curso}, pero ninguna coincide con los filtros seleccionados.
        </p>
      )}
    </div>
  );
}
