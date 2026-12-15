"use client";

import * as React from "react";
import Link from "next/link";
import { Slider } from "glisse";
import { ExternalLink, Info, ShieldCheck, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { CcaaMetadata } from "@/data/ccaa-metadata";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import { getReglaEscala } from "@/data/escalas";
import { useMediaQuery } from "@/hooks/use-media-query";
import { GRADO_CORTO, GRADO_LABEL } from "@/lib/constants";
import { formatNota, formatNotaCompacta } from "@/lib/format";
import { getEscalaParaGrado, getViasParaGrado } from "@/lib/fp-utils";
import {
  evaluarPerfilEnContexto,
  obtenerContextoNota,
  type NotaFuente,
} from "@/lib/nota-explorer";
import {
  normalizarNota,
  parsearNumeroNota,
  redondearNota,
  type DatosPerfilNota,
  type PerfilNota,
} from "@/lib/nota-perfil";
import type { Grado, OpcionesFiltro } from "@/types/fp";

const SIN_VIA = "__sin_via__";

function formatearValorInput(valor: number): string {
  return String(redondearNota(valor)).replace(".", ",");
}

function gradoPorDefecto(
  opciones: OpcionesFiltro,
  gradoActual: Grado | null,
  perfil: PerfilNota | null,
): Grado {
  const grados = opciones.grados;
  if (gradoActual && grados.includes(gradoActual)) return gradoActual;
  if (perfil && grados.includes(perfil.grado)) return perfil.grado;
  if (grados.includes("superior")) return "superior";
  return grados[0] ?? "superior";
}

export interface MiNotaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meta: CcaaMetadata;
  opciones: OpcionesFiltro;
  perfil: PerfilNota | null;
  gradoActual: Grado | null;
  viaActual: string | null;
  notaActual: number | null;
  origenActual: NotaFuente;
  /** Valor con el que abrir el campo (nota de la URL o último valor activo). */
  valorInicial: number | null;
  persistenciaDisponible: boolean;
  onGuardar: (datos: DatosPerfilNota) => void;
  onUsarSoloConsulta: (datos: DatosPerfilNota) => void;
  onBorrar: () => void;
  onUsarPerfilGuardado: () => void;
}

export function MiNotaDialog({
  open,
  onOpenChange,
  meta,
  opciones,
  perfil,
  gradoActual,
  viaActual,
  notaActual,
  origenActual,
  valorInicial,
  persistenciaDisponible,
  onGuardar,
  onUsarSoloConsulta,
  onBorrar,
  onUsarPerfilGuardado,
}: MiNotaDialogProps) {
  const esPantallaMedia = useMediaQuery("(min-width: 768px)");
  const gradosDisponibles = opciones.grados;

  const [grado, setGrado] = React.useState<Grado>(() =>
    gradoPorDefecto(opciones, gradoActual, perfil),
  );
  const [via, setVia] = React.useState<string | null>(null);
  const [valorTexto, setValorTexto] = React.useState("");
  const [confirmandoBorrar, setConfirmandoBorrar] = React.useState(false);
  const [tocado, setTocado] = React.useState(false);

  // Reinicia el formulario cada vez que se abre el panel.
  React.useEffect(() => {
    if (!open) return;
    const gradoInicial = gradoPorDefecto(opciones, gradoActual, perfil);
    const viasIniciales = getViasParaGrado(opciones, gradoInicial);
    const contextoInicial = obtenerContextoNota(meta.id, opciones, gradoInicial);
    const compatInicial = evaluarPerfilEnContexto(perfil, contextoInicial);
    let viaInicial: string | null = null;
    if (gradoInicial === gradoActual) {
      viaInicial = viaActual && viasIniciales.includes(viaActual) ? viaActual : null;
    } else if (
      perfil &&
      perfil.grado === gradoInicial &&
      perfil.viaAcceso &&
      viasIniciales.includes(perfil.viaAcceso)
    ) {
      viaInicial = perfil.viaAcceso;
    }
    let textoInicial = "";
    if (valorInicial !== null) {
      textoInicial = formatearValorInput(valorInicial);
    } else if (notaActual !== null && gradoInicial === gradoActual) {
      textoInicial = formatearValorInput(notaActual);
    } else if (compatInicial.estado === "compatible" && perfil) {
      textoInicial = formatearValorInput(perfil.valor);
    } else if (
      compatInicial.estado === "incompatible" &&
      compatInicial.motivo === "baremo_distinto" &&
      perfil
    ) {
      // Misma escala numérica: se ofrece el número solo para que la persona lo confirme.
      textoInicial = formatearValorInput(perfil.valor);
    }
    // Sincronización del formulario al abrir el panel.
    /* eslint-disable react-hooks/set-state-in-effect */
    setGrado(gradoInicial);
    setVia(viaInicial);
    setValorTexto(textoInicial);
    setConfirmandoBorrar(false);
    setTocado(false);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const contexto = obtenerContextoNota(meta.id, opciones, grado);
  const escala = contexto?.escala ?? getEscalaParaGrado(opciones, grado);
  const escalaUrl = gradoActual ? getEscalaParaGrado(opciones, gradoActual) : escala;
  const regla = getReglaEscala(meta.id, grado);
  const vias = contexto?.vias ?? [];
  const compatibilidad = evaluarPerfilEnContexto(perfil, contexto);

  const valorNumero = parsearNumeroNota(valorTexto);
  const valorNormalizado = valorNumero !== null ? normalizarNota(valorNumero, escala) : null;
  const valorValido = valorNormalizado !== null;
  const gradoValido = Boolean(contexto?.reglaId);
  const puedeGuardar = valorValido && gradoValido;
  const mostrarError = tocado || valorTexto.trim() !== "";
  const error =
    valorTexto.trim() === ""
      ? null
      : !valorValido
        ? `Escribe una nota entre 0 y ${formatNotaCompacta(escala)}.`
        : !gradoValido
          ? "Este grado no tiene una escala definida."
          : null;
  const sliderValor = valorValido
    ? valorNormalizado
    : Math.min(escala, Math.max(0, valorNumero ?? 0));

  const nombreOrigen = perfil ? (getCcaaMeta(perfil.comunidadId)?.nombre ?? perfil.comunidadId) : "";
  const perfilCompatibleAqui = compatibilidad.estado === "compatible";
  const perfilCambiaContexto =
    perfil !== null &&
    (perfil.comunidadId !== meta.id || perfil.grado !== grado || !perfilCompatibleAqui);

  const datosFormulario = (): DatosPerfilNota | null => {
    if (!valorValido || !contexto?.reglaId) return null;
    return {
      valor: valorNormalizado,
      escala,
      grado,
      viaAcceso: via && vias.includes(via) ? via : null,
      comunidadId: meta.id,
      reglaId: contexto.reglaId,
    };
  };

  const enviarGuardar = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTocado(true);
    const datos = datosFormulario();
    if (!datos) return;
    onGuardar(datos);
  };

  const usarSoloConsulta = () => {
    setTocado(true);
    const datos = datosFormulario();
    if (!datos) return;
    onUsarSoloConsulta(datos);
  };

  const cambiarGrado = (siguiente: string) => {
    if (!siguiente || !gradosDisponibles.includes(siguiente as Grado)) return;
    const nuevoGrado = siguiente as Grado;
    setGrado(nuevoGrado);
    const nuevasVias = getViasParaGrado(opciones, nuevoGrado);
    if (via && !nuevasVias.includes(via)) setVia(null);
    setTocado(valorTexto.trim() !== "");
  };

  const textoIncompatibilidad = () => {
    if (!perfil || compatibilidad.estado !== "incompatible") return null;
    const origen = `${GRADO_LABEL[perfil.grado]}, ${nombreOrigen}`;
    if (!gradosDisponibles.includes(perfil.grado)) {
      return {
        titulo: "Ese grado no está en esta comunidad",
        cuerpo: `${meta.nombre} no tiene notas de ${GRADO_LABEL[perfil.grado]}. Elige otro grado e introduce tu nota.`,
      };
    }
    switch (compatibilidad.motivo) {
      case "grado_distinto":
        return {
          titulo: "Tu nota guardada es de otro grado",
          cuerpo: `Guardaste ${formatNota(perfil.valor)} sobre ${perfil.escala} para ${origen}. Aquí estás en ${GRADO_LABEL[grado]}${grado !== perfil.grado ? ` (sobre ${escala})` : ""}: el grado cambia${perfil.escala !== escala ? " y también la escala o el baremo" : " y la nota de acceso no es equivalente"}, así que no la reutilizamos automáticamente.`,
        };
      case "grado_no_disponible":
        return {
          titulo: "Ese grado no está en esta comunidad",
          cuerpo: `${meta.nombre} no tiene notas de ${GRADO_LABEL[perfil.grado]}. Elige otro grado e introduce tu nota.`,
        };
      case "escala_distinta":
        return {
          titulo: "Esta comunidad usa otra escala",
          cuerpo: `Tu nota guardada es ${formatNota(perfil.valor)} sobre ${perfil.escala} (${origen}). En ${meta.nombre}, ${GRADO_LABEL[grado]} usa ${regla?.tipo === "baremo" ? "un baremo" : "una escala"} sobre ${escala}. ${regla?.tipo === "baremo" ? meta.sistemaBaremo : ""} No la convertimos automáticamente para no darte una comparación engañosa.`,
        };
      case "baremo_distinto":
        return {
          titulo: "Misma escala, baremo distinto",
          cuerpo: `La escala coincide (sobre ${escala}), pero ${meta.nombre} calcula ${GRADO_LABEL[grado]} con otro baremo. Puedes usar ${formatNota(perfil.valor)} sobre ${escala} solo en esta consulta si estás seguro, o introducir tu nota para este baremo.`,
        };
      case "perfil_obsoleto":
        return {
          titulo: "El baremo ha cambiado",
          cuerpo:
            "El baremo de esta comunidad o grado ha cambiado desde que guardaste tu nota. Vuelve a introducirla para comparar con la escala actual.",
        };
      default:
        return null;
    }
  };
  const incompatible = textoIncompatibilidad();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={esPantallaMedia ? "right" : "bottom"}
        className={
          esPantallaMedia
            ? "gap-0 p-0 sm:max-w-[480px]"
            : "gap-0 p-0 sm:max-w-none"
        }
        onOpenAutoFocus={(event) => {
          const input = document.getElementById("mi-nota-valor");
          if (input) {
            event.preventDefault();
            input.focus();
          }
        }}
      >
        <SheetHeader className="shrink-0 border-b border-border pr-14 pb-4 text-left">
          <SheetTitle className="text-[20px] tracking-[-0.025em]">Mi nota</SheetTitle>
          <SheetDescription className="text-[12.5px] leading-relaxed text-muted-foreground">
            {meta.nombre} · {GRADO_LABEL[grado]} · sobre {escala}. Se guarda solo en este
            dispositivo.
          </SheetDescription>
        </SheetHeader>

        <form id="mi-nota-form" onSubmit={enviarGuardar} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div className="thin-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {perfil && origenActual === "url" && (
              <div
                className="rounded-xl border border-border bg-[var(--surface-soft)] px-3.5 py-3 text-[12.5px] leading-relaxed text-foreground"
                role="note"
              >
                <p className="flex items-center gap-2 font-medium">
                  <Info className="size-4 shrink-0 text-[var(--accent-strong)]" aria-hidden="true" />
                  Nota del enlace
                </p>
                <p className="mt-1 text-muted-foreground">
                  {notaActual !== null
                    ? `Esta consulta usa una nota de ${formatNota(notaActual)} sobre ${escalaUrl} que no se ha guardado en tu dispositivo.`
                    : "Esta consulta usa una nota que no se ha guardado en tu dispositivo."}
                </p>
                {perfilCompatibleAqui && (
                  <button
                    type="button"
                    onClick={onUsarPerfilGuardado}
                    className="mt-2 min-h-10 rounded-lg px-2 text-[12.5px] font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline"
                  >
                    Usar mi nota guardada ({formatNota(perfil.valor)}/{perfil.escala})
                  </button>
                )}
              </div>
            )}

            {incompatible && (
              <div
                className="rounded-xl border border-[color-mix(in_srgb,var(--warning)_35%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_7%,var(--surface-solid))] px-3.5 py-3 text-[12.5px] leading-relaxed text-foreground"
                role="note"
              >
                <p className="font-semibold">{incompatible.titulo}</p>
                <p className="mt-1 text-muted-foreground">{incompatible.cuerpo}</p>
                {compatibilidad.estado === "incompatible" &&
                  compatibilidad.motivo === "escala_distinta" && (
                    <a
                      href={meta.portalAdmision.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline"
                    >
                      Consultar el baremo oficial
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                  )}
              </div>
            )}

            {perfil && origenActual !== "url" && perfilCompatibleAqui && !perfilCambiaContexto && (
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                Guardada el {new Date(perfil.actualizadoEn).toLocaleDateString("es-ES")} en{" "}
                {nombreOrigen} · {GRADO_LABEL[perfil.grado]}
                {perfil.viaAcceso ? ` · ${perfil.viaAcceso}` : ""}.
              </p>
            )}

            {gradosDisponibles.length > 0 && (
              <div className="space-y-2">
                <p className="text-[12.5px] font-medium text-[var(--ink-soft)]" id="mi-nota-grado-label">
                  Grado al que corresponde tu nota
                </p>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  aria-labelledby="mi-nota-grado-label"
                  value={grado}
                  onValueChange={cambiarGrado}
                  className="grid w-full gap-1"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(gradosDisponibles.length, 4)}, minmax(0, 1fr))`,
                  }}
                >
                  {gradosDisponibles.map((g) => (
                    <ToggleGroupItem
                      key={g}
                      value={g}
                      aria-label={GRADO_LABEL[g]}
                      className="h-10 justify-center rounded-lg px-2 text-[12.5px]"
                    >
                      {GRADO_CORTO[g]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  {regla
                    ? `${regla.nombre}. ${regla.tipo === "baremo" ? "Incluye méritos o factores propios de la comunidad, no es una nota media directa." : "Es la nota media de acceso."}`
                    : "Sin escala definida."}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="mi-nota-valor"
                className="block text-[12.5px] font-medium text-[var(--ink-soft)]"
              >
                Tu nota sobre {formatNotaCompacta(escala)}
              </label>
              <div className="flex items-center gap-2.5">
                <Input
                  id="mi-nota-valor"
                  name="mi-nota"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={6}
                  value={valorTexto}
                  onChange={(event) => {
                    setValorTexto(event.target.value);
                  }}
                  onBlur={() => setTocado(true)}
                  placeholder={`0 a ${formatNotaCompacta(escala)}`}
                  aria-invalid={Boolean(error) || (mostrarError && !valorValido)}
                  aria-describedby="mi-nota-ayuda mi-nota-error"
                  className="tnum h-11 w-28 text-base sm:text-[15px]"
                />
                <span className="tnum text-[14px] font-medium text-muted-foreground">
                  / {formatNotaCompacta(escala)}
                </span>
                <span className="ml-auto rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                  {origenActual === "perfil" || origenActual === "manual"
                    ? "Guardada"
                    : origenActual === "url"
                      ? "Del enlace"
                      : "Sin guardar"}
                </span>
              </div>
              <Slider
                aria-label={`Mi nota sobre ${formatNotaCompacta(escala)}`}
                min={0}
                max={escala}
                step={0.1}
                value={sliderValor}
                onValueChange={(valor) => {
                  setValorTexto(formatearValorInput(valor));
                  setTocado(true);
                }}
                className="mt-2 w-full"
              />
              <div className="tnum flex justify-between text-[10.5px] font-medium text-muted-foreground">
                <span>0</span>
                <span>{formatNotaCompacta(escala)}</span>
              </div>
              <p id="mi-nota-ayuda" className="text-[11.5px] leading-relaxed text-muted-foreground">
                {regla?.tipo === "baremo" ? (
                  <>
                    Escribe tu puntuación de baremo en {GRADO_LABEL[grado]}: suma la nota media y
                    los méritos de la convocatoria (no es una nota sobre 100).{" "}
                    <Link
                      href={`/comunidades/${meta.id}#como-funciona-la-escala`}
                      prefetch={false}
                      onClick={() => onOpenChange(false)}
                      className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-[var(--accent-strong)] hover:decoration-current"
                    >
                      Ver cómo se calcula
                    </Link>
                    . Puedes usar coma o punto y hasta dos decimales.
                  </>
                ) : (
                  <>
                    Escribe la nota con la que compites en {GRADO_LABEL[grado]} o ajusta con el
                    deslizador. Puedes usar coma o punto y hasta dos decimales.
                  </>
                )}
              </p>
              <p
                id="mi-nota-error"
                role={error ? "alert" : undefined}
                aria-live="polite"
                className="min-h-4 text-[12px] font-medium text-[var(--danger)]"
              >
                {mostrarError && error ? error : ""}
              </p>
            </div>

            {vias.length > 0 && (
              <div className="space-y-2">
                <p className="text-[12.5px] font-medium text-[var(--ink-soft)]">
                  Vía de acceso o cupo
                </p>
                <Select
                  value={via ?? SIN_VIA}
                  onValueChange={(siguiente) => setVia(siguiente === SIN_VIA ? null : siguiente)}
                >
                  <SelectTrigger
                    aria-label="Vía de acceso o cupo de tu nota"
                    className="h-11 w-full rounded-xl bg-card px-3 text-[13.5px] font-medium shadow-none"
                  >
                    <SelectValue placeholder="Sin especificar" />
                  </SelectTrigger>
                  <SelectContent className="max-h-[min(300px,var(--radix-select-content-available-height))] rounded-2xl p-0">
                    <SelectItem value={SIN_VIA} className="py-2.5 pl-3 text-[13.5px]">
                      Sin especificar
                    </SelectItem>
                    {vias.map((v) => (
                      <SelectItem key={v} value={v} className="py-2.5 pl-3 text-[13.5px]">
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  Se usa para filtrar y recordar tu vía cuando la comunidad destino tenga esa misma
                  etiqueta. Si no existe (por ejemplo, un cupo con otro nombre), no inventamos la
                  equivalencia.
                </p>
                {perfil?.viaAcceso &&
                  perfil.grado === grado &&
                  !vias.includes(perfil.viaAcceso) && (
                    <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                      La vía guardada era «{perfil.viaAcceso}»; en {meta.nombre} no existe con ese
                      nombre para {GRADO_LABEL[grado]}.
                    </p>
                  )}
              </div>
            )}

            {perfil && perfilCambiaContexto && (
              <p className="rounded-xl border border-border bg-[var(--surface-soft)] px-3.5 py-3 text-[12px] leading-relaxed text-muted-foreground">
                {perfilCompatibleAqui
                  ? `Al guardar aquí, tu nota quedará asociada a ${meta.nombre} · ${GRADO_LABEL[grado]} y sustituirá a la guardada (${nombreOrigen} · ${GRADO_LABEL[perfil.grado]}).`
                  : `Al guardar, sustituirás tu nota guardada de ${nombreOrigen} · ${GRADO_LABEL[perfil.grado]} (${formatNota(perfil.valor)}/${perfil.escala}) por esta de ${meta.nombre} · ${GRADO_LABEL[grado]}.`}
              </p>
            )}

            {!persistenciaDisponible && (
              <p
                role="alert"
                className="rounded-xl border border-[color-mix(in_srgb,var(--warning)_35%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_7%,var(--surface-solid))] px-3.5 py-3 text-[12px] leading-relaxed text-foreground"
              >
                Tu navegador no permite guardar datos locales. La nota solo se usará mientras no
                recargues la página.
              </p>
            )}

            <div className="flex gap-2.5 rounded-xl border border-border bg-[var(--surface-soft)] px-3.5 py-3 text-[11.5px] leading-relaxed text-muted-foreground">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-[var(--accent-strong)]"
                aria-hidden="true"
              />
              <p>
                Tu nota y tu vía se guardan solo en este dispositivo (almacenamiento local). No se
                envían a ningún servidor. Si compartes el enlace de una consulta con la comparación
                activa, la URL incluirá la nota y los filtros activos.
              </p>
            </div>

            {perfil && (
              <div className="border-t border-border pt-4">
                {!confirmandoBorrar ? (
                  <button
                    type="button"
                    onClick={() => setConfirmandoBorrar(true)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-[12.5px] font-medium text-[var(--danger)] underline-offset-4 hover:underline"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Borrar mi nota guardada
                  </button>
                ) : (
                  <div
                    role="group"
                    aria-label="Confirmar borrado de mi nota"
                    className="rounded-xl border border-border bg-[var(--surface-soft)] px-3.5 py-3"
                  >
                    <p className="text-[12.5px] leading-relaxed text-foreground">
                      ¿Borrar tu nota guardada? Se borrará de este dispositivo y dejarás de comparar
                      donde dependa de ella.
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onBorrar();
                          setConfirmandoBorrar(false);
                        }}
                        className="inline-flex min-h-11 items-center rounded-lg bg-[var(--danger)] px-4 text-[12.5px] font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        Sí, borrar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmandoBorrar(false)}
                        className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-[12.5px] font-medium text-foreground outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col gap-2 border-t border-border bg-card px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="ghost"
              onClick={usarSoloConsulta}
              disabled={!puedeGuardar}
              className="h-11 w-full rounded-full px-4 text-[13px] sm:w-auto"
            >
              Usar solo en esta consulta
            </Button>
            <Button
              type="submit"
              disabled={!puedeGuardar}
              className="h-11 w-full rounded-full px-5 text-[13px] font-semibold sm:w-auto"
            >
              {perfilCompatibleAqui && origenActual !== "url"
                ? "Guardar cambios"
                : "Guardar y comparar"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
