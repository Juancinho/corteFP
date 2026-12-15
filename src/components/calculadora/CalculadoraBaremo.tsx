"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  ExternalLink,
  Info,
  RotateCcw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { GRADO_CORTO } from "@/lib/constants";
import { formatFecha, formatNota } from "@/lib/format";
import { guardarMiNota } from "@/lib/mi-nota";
import { cn } from "@/lib/utils";
import {
  GRADO_BAREMO_LABEL,
  anioSolicitudDeCurso,
  etiquetaFaltante,
  evaluarBaremo,
  getReglaGrado,
  getVia,
  gradoPorDefecto,
  gradosDisponibles,
  opcionesAnio,
} from "@/lib/baremo/motor";
import {
  construirQueryBaremo,
  construirUrlComunidadConNota,
  construirUrlDondeMeDaLaNota,
  leerEstadoBaremo,
} from "@/lib/baremo/url";
import type {
  ComponenteBaremo,
  GradoBaremo,
  ReglaBaremo,
  ResultadoBaremo,
  ValoresBaremo,
  ViaBaremo,
} from "@/types/baremo-base";

export interface CalculadoraMeta {
  id: string;
  nombre: string;
  urlPortal: string;
  urlAdmision: string;
  nombrePortalAdmision: string;
}

interface CalculadoraBaremoProps {
  regla: ReglaBaremo;
  meta: CalculadoraMeta;
  comunidades: { id: string; nombre: string }[];
  dondeMeDaLaNotaDisponible: boolean;
}

function filtrarValoresParaVia(via: ViaBaremo | null, valores: ValoresBaremo): ValoresBaremo {
  if (!via) return {};
  const permitidos = new Set(
    via.componentes
      .filter((componente) => componente.tipo === "nota" || componente.tipo === "antiguedad")
      .map((componente) => componente.id),
  );
  const siguiente: ValoresBaremo = {};
  for (const [id, valor] of Object.entries(valores)) {
    if (permitidos.has(id) && valor) siguiente[id] = valor;
  }
  return siguiente;
}

function idCampo(componenteId: string): string {
  return `campo-${componenteId}`;
}

function idAyuda(componenteId: string): string {
  return `ayuda-${componenteId}`;
}

function idError(componenteId: string): string {
  return `error-${componenteId}`;
}

function describedBy(componente: ComponenteBaremo, conError: boolean): string {
  return [componente.ayuda || componente.enlace ? idAyuda(componente.id) : null, conError ? idError(componente.id) : null]
    .filter(Boolean)
    .join(" ");
}

function Ayuda({ componente }: { componente: ComponenteBaremo }) {
  if (!componente.ayuda && !componente.enlace) return null;
  return (
    <p id={idAyuda(componente.id)} className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
      {componente.ayuda}
      {componente.ayuda && componente.enlace ? " " : null}
      {componente.enlace ? (
        <a
          href={componente.enlace.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
        >
          {componente.enlace.texto}
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      ) : null}
    </p>
  );
}

function ErrorCampo({ id, mensaje }: { id: string; mensaje: string }) {
  return (
    <p id={idError(id)} className="mt-1.5 text-[12px] font-medium text-[var(--danger)]">
      {mensaje}
    </p>
  );
}

function Campo({
  componente,
  error,
  children,
}: {
  componente: ComponenteBaremo;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={idCampo(componente.id)}
        className="block text-[13px] font-medium text-foreground"
      >
        {componente.etiqueta}
      </label>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <ErrorCampo id={componente.id} mensaje={error} />
      ) : null}
      <Ayuda componente={componente} />
    </div>
  );
}

function SelectSimple({
  id,
  value,
  onChange,
  placeholder,
  options,
  ariaDescribedBy,
  ariaInvalid,
}: {
  id: string;
  value: string;
  onChange: (valor: string) => void;
  placeholder: string;
  options: { valor: string; etiqueta: string }[];
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger
        id={id}
        aria-describedby={ariaDescribedBy || undefined}
        aria-invalid={ariaInvalid || undefined}
        className="h-11 w-full rounded-xl bg-card px-3 text-[16px] shadow-none sm:text-[13.5px]"
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-[min(340px,var(--radix-select-content-available-height))] rounded-2xl p-0">
        {options.map((option) => (
          <SelectItem
            key={option.valor}
            value={option.valor}
            className="py-2.5 pl-3 text-[13.5px] leading-snug whitespace-normal"
          >
            {option.etiqueta}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CampoBaremo({
  componente,
  valor,
  onChange,
  error,
  anioSolicitud,
}: {
  componente: ComponenteBaremo;
  valor: string | undefined;
  onChange: (valor: string) => void;
  error?: string;
  anioSolicitud: number;
}) {
  if (componente.tipo === "puntos_fijos") return null;

  const actual = valor ?? "";

  if (componente.tipo === "nota") {
    return (
      <Campo componente={componente} error={error}>
        <div className="relative">
          <Input
            id={idCampo(componente.id)}
            name={componente.id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={actual}
            onChange={(event) => onChange(event.target.value)}
            placeholder="Ej. 8,42"
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy(componente, Boolean(error)) || undefined}
            className="tnum h-11 rounded-xl bg-card pr-14 text-[16px] shadow-none sm:text-[15px]"
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11.5px] text-muted-foreground">
            sobre 10
          </span>
        </div>
      </Campo>
    );
  }

  if (componente.tipo === "opcion") {
    return (
      <Campo componente={componente} error={error}>
        <SelectSimple
          id={idCampo(componente.id)}
          value={actual}
          onChange={onChange}
          placeholder="Selecciona una opción"
          ariaDescribedBy={describedBy(componente, Boolean(error)) || undefined}
          ariaInvalid={Boolean(error)}
          options={componente.opciones.map((opcion) => ({
            valor: opcion.valor,
            etiqueta: opcion.etiqueta,
          }))}
        />
      </Campo>
    );
  }

  if (componente.tipo === "antiguedad") {
    return (
      <Campo componente={componente} error={error}>
        <SelectSimple
          id={idCampo(componente.id)}
          value={actual}
          onChange={onChange}
          placeholder="Selecciona el año"
          ariaDescribedBy={describedBy(componente, Boolean(error)) || undefined}
          ariaInvalid={Boolean(error)}
          options={opcionesAnio(anioSolicitud)}
        />
      </Campo>
    );
  }

  // multiplicador
  return (
    <Campo componente={componente} error={error}>
      <SelectSimple
        id={idCampo(componente.id)}
        value={actual}
        onChange={onChange}
        placeholder="Selecciona una opción"
        ariaDescribedBy={describedBy(componente, Boolean(error)) || undefined}
        ariaInvalid={Boolean(error)}
        options={componente.opciones.map((opcion) => ({
          valor: opcion.valor,
          etiqueta: opcion.etiqueta,
        }))}
      />
    </Campo>
  );
}

function Desglose({
  resultado,
  parcial = false,
}: {
  resultado: ResultadoBaremo;
  parcial?: boolean;
}) {
  if (resultado.pasos.length === 0) return null;
  return (
    <div>
      <ol className="divide-y divide-border border-y border-border">
        {resultado.pasos.map((paso) => (
          <li key={paso.componenteId} className="flex items-start justify-between gap-4 py-2.5">
            <div className="min-w-0">
              <p className="text-[13px] leading-snug font-medium text-foreground">
                {paso.etiqueta}
              </p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                {paso.detalle}
              </p>
            </div>
            <span className="tnum shrink-0 text-[13.5px] font-semibold text-foreground">
              +{formatNota(paso.puntos)}
            </span>
          </li>
        ))}
      </ol>
      <div className="flex items-baseline justify-between gap-4 pt-3">
        <span className="text-[12.5px] font-medium text-muted-foreground">
          {parcial ? "Suma parcial" : "Suma"}
        </span>
        <span className="tnum text-right text-[12px] leading-relaxed text-muted-foreground">
          <span className="text-foreground">
            {resultado.pasos.map((paso) => formatNota(paso.puntos)).join(" + ")}
          </span>{" "}
          = <strong className="text-[13.5px] font-semibold text-foreground">{formatNota(resultado.total)}</strong>
        </span>
      </div>
    </div>
  );
}

export function CalculadoraBaremo({
  regla,
  meta,
  comunidades,
  dondeMeDaLaNotaDisponible,
}: CalculadoraBaremoProps) {
  const router = useRouter();
  const gradoInicial = gradoPorDefecto(regla);
  const reglaGradoInicial = getReglaGrado(regla, gradoInicial);

  const [grado, setGrado] = React.useState<GradoBaremo>(gradoInicial);
  const [viaId, setViaId] = React.useState<string | null>(
    () => reglaGradoInicial?.vias[0]?.id ?? null,
  );
  const [valores, setValores] = React.useState<ValoresBaremo>({});
  const [urlLista, setUrlLista] = React.useState(false);
  const [estadoGuardado, setEstadoGuardado] = React.useState<"guardado" | "error" | null>(null);
  const ultimoQueryRef = React.useRef<string | null>(null);

  // La página es estática: el estado de la URL se aplica en cliente tras hidratar.
  React.useEffect(() => {
    const search = window.location.search.replace(/^\?/, "");
    const estado = leerEstadoBaremo(search, regla);
    // Sincronización única con la URL tras hidratar una página estática.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (estado.grado) setGrado(estado.grado);
    setViaId(estado.viaId);
    setValores(estado.valores);
    setUrlLista(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [regla]);

  const reglaGrado = getReglaGrado(regla, grado);
  const via = reglaGrado ? getVia(reglaGrado, viaId) : null;
  const anioSolicitud = anioSolicitudDeCurso(regla.curso);
  const grados = gradosDisponibles(regla);

  const resultado = React.useMemo(
    () => evaluarBaremo(regla, grado, viaId, valores),
    [regla, grado, viaId, valores],
  );

  // Sincroniza el estado con la URL sin navegación (compartible y recargable).
  React.useEffect(() => {
    if (!urlLista || !reglaGrado || !via) return;
    const qs = construirQueryBaremo(grado, reglaGrado, via, valores);
    if (qs === ultimoQueryRef.current) return;
    ultimoQueryRef.current = qs;
    const url = `/calculadora/${regla.comunidadId}${qs ? `?${qs}` : ""}`;
    window.history.replaceState(null, "", url);
  }, [urlLista, regla.comunidadId, grado, reglaGrado, via, valores]);

  const onChangeGrado = (nuevo: GradoBaremo) => {
    if (nuevo === grado) return;
    const rg = getReglaGrado(regla, nuevo);
    if (!rg) return;
    const nuevaVia = rg.vias[0] ?? null;
    setGrado(nuevo);
    setViaId(nuevaVia?.id ?? null);
    setValores((prev) => filtrarValoresParaVia(nuevaVia, prev));
    setEstadoGuardado(null);
  };

  const onChangeVia = (nuevaViaId: string) => {
    if (!reglaGrado || nuevaViaId === viaId) return;
    const nuevaVia = getVia(reglaGrado, nuevaViaId);
    if (!nuevaVia) return;
    setViaId(nuevaVia.id);
    setValores((prev) => filtrarValoresParaVia(nuevaVia, prev));
    setEstadoGuardado(null);
  };

  const onChangeValor = (componenteId: string, valor: string) => {
    setValores((prev) => ({ ...prev, [componenteId]: valor }));
    setEstadoGuardado(null);
  };

  const onLimpiar = () => {
    setValores({});
    setEstadoGuardado(null);
  };

  const onGuardar = () => {
    if (resultado.estado !== "ok" || !reglaGrado) return;
    const guardada = guardarMiNota({
      valor: resultado.total,
      escala: resultado.escalaMaxima,
      comunidadId: regla.comunidadId,
      grado,
      origen: "calculadora",
      reglaId: regla.id,
      curso: regla.curso,
      maximoVia: resultado.maximoVia,
    });
    setEstadoGuardado(guardada ? "guardado" : "error");
  };

  const editables = via
    ? via.componentes.filter((componente) => componente.tipo !== "puntos_fijos")
    : [];
  const completados = editables.filter(
    (componente) =>
      (valores[componente.id] ?? "").trim() !== "" && !resultado.errores[componente.id],
  ).length;
  const integracion = reglaGrado?.integracionNota ?? { permitida: true };
  const listo = resultado.estado === "ok";

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_390px] lg:gap-8">
      {/* Formulario */}
      <section
        aria-labelledby="titulo-formulario"
        className="rounded-[18px] border border-border bg-[var(--surface-solid)] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="titulo-formulario" className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
            Tus datos
          </h2>
          <p className="tnum text-[12px] text-muted-foreground">
            {completados} de {editables.length} {editables.length === 1 ? "campo" : "campos"}
          </p>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <p className="text-[12px] font-medium text-[var(--ink-soft)]">Comunidad autónoma</p>
            <div className="mt-1.5">
              <Select
                value={meta.id}
                onValueChange={(valor) => {
                  if (valor !== meta.id) router.push(`/calculadora/${valor}`);
                }}
              >
                <SelectTrigger
                  aria-label="Comunidad autónoma"
                  className="h-11 w-full rounded-xl bg-card px-3 text-[16px] shadow-none sm:text-[13.5px]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-[min(340px,var(--radix-select-content-available-height))] rounded-2xl p-0">
                  {comunidades.map((comunidad) => (
                    <SelectItem
                      key={comunidad.id}
                      value={comunidad.id}
                      className="py-2.5 pl-3 text-[13.5px]"
                    >
                      {comunidad.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <p id="label-grado" className="text-[12px] font-medium text-[var(--ink-soft)]">
              Grado o enseñanza
            </p>
            <ToggleGroup
              type="single"
              variant="outline"
              aria-labelledby="label-grado"
              value={grado}
              onValueChange={(valor) => {
                if (valor) onChangeGrado(valor as GradoBaremo);
              }}
              className={cn(
                "mt-1.5 grid w-full gap-0.5",
                grados.length >= 4
                  ? "grid-cols-4"
                  : grados.length === 3
                    ? "grid-cols-3"
                    : grados.length === 2
                      ? "grid-cols-2"
                      : "grid-cols-1",
              )}
            >
              {grados.map((item) => (
                <ToggleGroupItem
                  key={item}
                  value={item}
                  aria-label={GRADO_BAREMO_LABEL[item]}
                  className="h-11 justify-center rounded-lg px-2 text-[12.5px]"
                >
                  {GRADO_CORTO[item]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          {reglaGrado && reglaGrado.vias.length > 0 ? (
            <div>
              {reglaGrado.vias.length === 1 ? (
                <>
                  <p className="text-[12px] font-medium text-[var(--ink-soft)]">Vía de acceso</p>
                  <p className="mt-1 text-[13.5px] font-medium text-foreground">
                    {reglaGrado.vias[0]!.etiqueta}
                  </p>
                </>
              ) : (
                <>
                  <label
                    htmlFor="campo-via"
                    className="block text-[12px] font-medium text-[var(--ink-soft)]"
                  >
                    ¿Cómo accedes?
                  </label>
                  <div className="mt-1.5">
                    <SelectSimple
                      id="campo-via"
                      value={viaId ?? ""}
                      onChange={onChangeVia}
                      placeholder="Selecciona tu vía de acceso"
                      options={reglaGrado.vias.map((item) => ({
                        valor: item.id,
                        etiqueta: item.etiqueta,
                      }))}
                    />
                  </div>
                </>
              )}
              {via?.descripcion ? (
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                  {via.descripcion}
                </p>
              ) : null}
              {reglaGrado.resumen ? (
                <p className="mt-3 border-l-2 border-border pl-3 text-[12.5px] leading-relaxed text-muted-foreground">
                  {reglaGrado.resumen}
                </p>
              ) : null}
            </div>
          ) : null}

          {reglaGrado && via ? (
            <div className="space-y-5 border-t border-border pt-5">
              {via.componentes.map((componente) => (
                <CampoBaremo
                  key={`${via.id}-${componente.id}`}
                  componente={componente}
                  valor={valores[componente.id]}
                  onChange={(valor) => onChangeValor(componente.id, valor)}
                  error={resultado.errores[componente.id]}
                  anioSolicitud={anioSolicitud}
                />
              ))}
            </div>
          ) : null}

          {valores && Object.values(valores).some(Boolean) ? (
            <div className="border-t border-border pt-4">
              <button
                type="button"
                onClick={onLimpiar}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Borrar los datos introducidos
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {/* Resultado */}
      <aside aria-label="Resultado del cálculo" className="lg:sticky lg:top-28">
        <div className="rounded-[18px] border border-border bg-[var(--surface-solid)] p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
              Tu puntuación de admisión
            </h2>
            <span className="tnum shrink-0 text-[11.5px] text-muted-foreground">
              Curso {regla.curso}
            </span>
          </div>

          <div aria-live="polite" className="mt-4">
            {listo ? (
              <div>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="tnum text-[44px] leading-none font-semibold tracking-[-0.04em] text-foreground">
                    {formatNota(resultado.total)}
                  </span>
                  <span className="tnum text-[15px] font-medium text-muted-foreground">
                    / {resultado.escalaMaxima}
                  </span>
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                  {grado === "superior" && regla.comunidadId === "cataluna"
                    ? "Nota de acceso de Grado Superior en la escala catalana de 17."
                    : `Baremo de ${GRADO_BAREMO_LABEL[grado]} según la convocatoria ${regla.curso}.`}{" "}
                  {resultado.maximoVia < resultado.escalaMaxima
                    ? `El máximo alcanzable por tu vía es ${formatNota(resultado.maximoVia)}.`
                    : null}
                </p>
              </div>
            ) : (
              <div>
                <p className="tnum text-[40px] leading-none font-semibold tracking-[-0.04em] text-muted-foreground/45">
                  — <span className="text-[15px] font-medium">/ {resultado.escalaMaxima}</span>
                </p>
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                  {Object.keys(resultado.errores).length > 0
                    ? "Revisa los campos marcados en el formulario para continuar."
                    : resultado.faltan.length > 0
                      ? `Faltan ${resultado.faltan.length} ${resultado.faltan.length === 1 ? "dato" : "datos"} por completar.`
                      : "Completa el formulario para ver tu puntuación."}
                </p>
                {resultado.faltan.length > 0 && via ? (
                  <ul className="mt-3 space-y-1.5">
                    {resultado.faltan.map((id) => (
                      <li key={id} className="flex gap-2 text-[12.5px] leading-snug text-muted-foreground">
                        <span className="mt-[7px] size-1 shrink-0 rounded-full bg-muted-foreground/60" aria-hidden="true" />
                        <span>{etiquetaFaltante(via, id)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
          </div>

          {resultado.pasos.length > 0 ? (
            <div className="mt-5">
              <h3 className="text-[12px] font-medium text-[var(--ink-soft)]">
                {listo ? "Cómo se obtiene" : "Lo que ya suma"}
              </h3>
              <div className="mt-2">
                <Desglose resultado={resultado} parcial={!listo} />
              </div>
            </div>
          ) : null}

          {resultado.avisos.length > 0 ? (
            <ul className="mt-4 space-y-2 border-t border-border pt-4">
              {resultado.avisos.map((aviso) => (
                <li key={aviso} className="flex gap-2 text-[12px] leading-relaxed text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
                  <span>{aviso}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {listo && via && reglaGrado ? (
            <div className="mt-5 space-y-2.5 border-t border-border pt-5">
              {integracion.permitida ? (
                <Button asChild className="h-11 w-full rounded-full text-[13px] font-semibold">
                  <Link
                    href={construirUrlComunidadConNota({
                      comunidadId: regla.comunidadId,
                      grado,
                      total: resultado.total,
                    })}
                  >
                    Ver ciclos con esta nota
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              ) : (
                <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3.5">
                  <p className="text-[12.5px] leading-relaxed text-[var(--warning)]">
                    {integracion.motivo ??
                      "Todavía no se puede usar este resultado como «Mi nota» en el explorador."}
                  </p>
                </div>
              )}

              {dondeMeDaLaNotaDisponible ? (
                <Button
                  asChild
                  variant="outline"
                  className="h-11 w-full rounded-full text-[13px] font-semibold"
                >
                  <Link
                    href={construirUrlDondeMeDaLaNota({
                      comunidadId: regla.comunidadId,
                      grado,
                      total: resultado.total,
                      escala: resultado.escalaMaxima,
                      reglaId: regla.id,
                      curso: regla.curso,
                    })}
                  >
                    ¿Dónde me da la nota?
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              ) : null}

              <Button
                type="button"
                variant="outline"
                onClick={onGuardar}
                disabled={estadoGuardado === "guardado"}
                className="h-11 w-full rounded-full text-[13px] font-semibold"
              >
                {estadoGuardado === "guardado" ? (
                  <Check className="size-4 text-[var(--success)]" aria-hidden="true" />
                ) : (
                  <Bookmark className="size-4" aria-hidden="true" />
                )}
                {estadoGuardado === "guardado" ? "Guardada como tu nota" : "Guardar como mi nota"}
              </Button>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground" role="status">
                {estadoGuardado === "guardado"
                  ? `Guardada en este dispositivo: ${formatNota(resultado.total)} / ${resultado.escalaMaxima} (${meta.nombre}, ${GRADO_BAREMO_LABEL[grado]}).`
                  : estadoGuardado === "error"
                    ? "No se pudo guardar en este dispositivo (almacenamiento no disponible)."
                    : "Se guarda solo el resultado y su contexto, no los datos intermedios del formulario."}
              </p>
              {!dondeMeDaLaNotaDisponible ? null : (
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  Solo debe compararse con notas de corte de la misma comunidad y grado: cada baremo mide méritos distintos.
                </p>
              )}
            </div>
          ) : null}

          <div className="mt-5 border-t border-border pt-4">
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              Resultado orientativo: la normativa y las convocatorias pueden cambiar en cada curso. La
              información vinculante es la que publica el portal oficial de tu comunidad.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-[12px] font-medium">
              <a
                href={meta.urlAdmision}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
              >
                {meta.nombrePortalAdmision}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </div>
            <details className="group mt-3">
              <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                Normativa y fecha de verificación
                <span className="text-[11px] text-[var(--ink-faint)] group-open:hidden">+</span>
                <span className="hidden text-[11px] text-[var(--ink-faint)] group-open:inline">−</span>
              </summary>
              <div className="mt-2 space-y-2 border-t border-border pt-2.5">
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  Regla {regla.id} · versión {regla.version} · verificada el{" "}
                  {formatFecha(regla.fechaVerificacion)}.
                </p>
                <ul className="space-y-1.5">
                  {regla.normativa.map((fuente) => (
                    <li key={fuente.url} className="text-[11.5px] leading-relaxed">
                      <a
                        href={fuente.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-[var(--accent-strong)] hover:decoration-current"
                      >
                        {fuente.titulo}
                      </a>
                      {fuente.fechaPublicacion ? (
                        <span className="text-muted-foreground">
                          {" "}
                          · publicada el {formatFecha(fuente.fechaPublicacion)}
                        </span>
                      ) : null}
                      {fuente.nota ? (
                        <span className="text-muted-foreground"> · {fuente.nota}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          </div>
        </div>
      </aside>
    </div>
  );
}
