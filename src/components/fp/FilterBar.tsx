"use client";

import * as React from "react";
import { Check, ChevronsUpDown, Pencil, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { Glass, Slider, Switch } from "glisse";

import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  GRADO_CORTO,
  GRADO_LABEL,
  MODALIDAD_LABEL,
  TURNO_LABEL,
} from "@/lib/constants";
import { AVISO_ORIENTATIVO_CORTO, ETIQUETAS_COMPARACION } from "@/lib/copy";
import { formatEntero, formatNotaCompacta } from "@/lib/format";
import type { NotaFuente } from "@/lib/nota-explorer";
import {
  contarFiltrosActivos,
  FILTROS_VACIOS,
  getEscalaParaGrado,
  normalizarTexto,
} from "@/lib/fp-utils";
import { cn } from "@/lib/utils";
import type {
  DisponibilidadFiltros,
  FamiliaProfesional,
  FiltrosComunidad,
  Grado,
  Modalidad,
  OpcionesFiltro,
  Turno,
} from "@/types/fp";

export interface FiltrosUI extends FiltrosComunidad {
  usarNota: boolean;
  notaUsuario: number;
}

export function filtrosIniciales(escala: number): FiltrosUI {
  return {
    ...FILTROS_VACIOS,
    usarNota: false,
    notaUsuario: Math.round(escala * 0.7 * 10) / 10,
  };
}

function etiquetaNota(valor: number): string {
  return formatNotaCompacta(valor);
}

function textoOrigenNota(origen: NotaFuente | undefined): string | null {
  if (origen === "perfil" || origen === "manual") return "guardada en este dispositivo";
  if (origen === "url") return "nota del enlace, sin guardar";
  return null;
}

/* ───────────────────────── Combobox de familia ───────────────────────── */

function FamiliaCombobox({
  familias,
  value,
  onChange,
  inline = false,
  toolbar = false,
}: {
  familias: FamiliaProfesional[];
  value: FamiliaProfesional | null;
  onChange: (familia: FamiliaProfesional | null) => void;
  inline?: boolean;
  toolbar?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [busqueda, setBusqueda] = React.useState("");
  const [inlineAbierto, setInlineAbierto] = React.useState(false);

  const filtradas = React.useMemo(() => {
    const q = normalizarTexto(busqueda);
    if (!q) return familias;
    return familias.filter((f) => normalizarTexto(f).includes(q));
  }, [familias, busqueda]);

  const lista = (onSelect: (familia: FamiliaProfesional | null) => void, incluirTodas: boolean) => (
    <Command shouldFilter={false} className="rounded-none bg-transparent">
      <CommandInput
        placeholder="Buscar familia…"
        value={busqueda}
        onValueChange={setBusqueda}
        aria-label="Buscar familia profesional"
        autoComplete="off"
        spellCheck={false}
        className="h-10 text-[13px]"
      />
      <CommandList className="max-h-[240px] p-1.5">
        {filtradas.length === 0 ? (
          <p className="px-2 py-5 text-center text-xs text-muted-foreground">Sin coincidencias</p>
        ) : (
          <CommandGroup>
            {incluirTodas && (
              <CommandItem
                value="__todas__"
                onSelect={() => onSelect(null)}
                className="py-2 text-[13px]"
              >
                <span className="flex-1">Todas las familias</span>
                {value === null && <Check className="size-3.5 text-[var(--accent-strong)]" />}
              </CommandItem>
            )}
            {filtradas.map((familia) => (
              <CommandItem
                key={familia}
                value={familia}
                onSelect={() => onSelect(familia)}
                className="py-2 text-[13px]"
              >
                <span className="flex-1">{familia}</span>
                {value === familia && (
                  <Check className="size-3.5 shrink-0 text-[var(--accent-strong)]" />
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );

  if (inline) {
    return (
      <div className="overflow-hidden rounded-xl border border-input bg-card">
        <button
          type="button"
          aria-expanded={inlineAbierto}
          aria-label={`Familia profesional: ${value ?? "Todas las familias"}`}
          onClick={() => setInlineAbierto((prev) => !prev)}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 px-3 text-left text-[13px] font-medium transition-colors",
            !value && "text-muted-foreground",
          )}
        >
          <span className="truncate">{value ?? "Todas las familias"}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </button>
        {inlineAbierto && (
          <div className="border-t border-border">
            {lista(
              (familia) => {
                onChange(value === familia ? null : familia);
                setInlineAbierto(false);
                setBusqueda("");
              },
              false,
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(siguiente) => {
        setOpen(siguiente);
        if (!siguiente) setBusqueda("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls="combobox-familia-list"
          aria-haspopup="listbox"
          aria-label={`Familia profesional: ${value ?? "Todas las familias"}`}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-[13px] font-medium text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25",
            toolbar
              ? "border-transparent bg-transparent hover:bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)]"
              : "border-input bg-card hover:border-[color-mix(in_srgb,var(--foreground)_24%,transparent)]",
            !value && "text-muted-foreground",
          )}
        >
          <span className="truncate">{value ?? "Todas las familias"}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] min-w-[280px] overflow-hidden p-0"
        align="start"
      >
        <div id="combobox-familia-list">
          {lista(
            (familia) => {
              onChange(familia);
              setOpen(false);
              setBusqueda("");
            },
            true,
          )}
        </div>
        <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
          {familias.length} {familias.length === 1 ? "familia disponible" : "familias disponibles"} en esta comunidad
        </p>
      </PopoverContent>
    </Popover>
  );
}

/* ───────────────────────── Select con el tema de la app ───────────────────────── */

const VALOR_TODAS = "__todas__";

function SelectTema({
  label,
  value,
  onChange,
  placeholder,
  options,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder: string;
  options: { value: string; label: string }[];
}) {
  return (
    <Select
      value={value ?? VALOR_TODAS}
      onValueChange={(siguiente) => onChange(siguiente === VALOR_TODAS ? null : siguiente)}
    >
      <SelectTrigger
        aria-label={label}
        className={cn(
          "h-11 w-full rounded-xl bg-card px-3 text-[13.5px] font-medium shadow-none sm:text-[13px]",
          !value && "text-muted-foreground",
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-[min(300px,var(--radix-select-content-available-height))] rounded-2xl p-0">
        <SelectItem value={VALOR_TODAS} className="text-[13.5px] sm:text-[13px]">
          {placeholder}
        </SelectItem>
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="py-2.5 pl-3 text-[13.5px] sm:text-[13px]"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Campo({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <p className="px-0.5 text-[12px] font-medium text-[var(--ink-soft)]">{label}</p>
      {children}
    </div>
  );
}

/* ───────────────────────── Bloque «Mi nota» ───────────────────────── */

function BloqueMiNota({
  filtros,
  onChange,
  escala,
  compacto = false,
  notaOrigen,
  onOpenMiNota,
}: {
  filtros: FiltrosUI;
  onChange: (patch: Partial<FiltrosUI>) => void;
  escala: number;
  compacto?: boolean;
  notaOrigen?: NotaFuente;
  onOpenMiNota?: () => void;
}) {
  const origen = textoOrigenNota(notaOrigen);

  if (compacto) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <Switch
              aria-label="Comparar mi nota con el último corte publicado"
              checked={filtros.usarNota}
              onCheckedChange={(checked) => onChange({ usarNota: checked })}
            />
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-foreground">Comparar con mi nota</p>
              <p className="text-[11.5px] leading-snug text-muted-foreground">
                Sobre {escala}
                {origen ? ` · ${origen}` : ""}. El resultado es orientativo.
              </p>
            </div>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {AVISO_ORIENTATIVO_CORTO} Al cambiar de grado, la escala puede cambiar y la nota se recoloca.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-baseline gap-1.5">
            <span
              className={cn(
                "tnum text-[24px] leading-none font-semibold tracking-[-0.03em]",
                filtros.usarNota ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {etiquetaNota(filtros.notaUsuario)}
            </span>
            <span className="tnum text-[12px] font-medium text-muted-foreground">/ {escala}</span>
          </div>
          {onOpenMiNota && (
            <button
              type="button"
              onClick={onOpenMiNota}
              aria-label="Editar o borrar mi nota"
              className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border px-3 text-[12px] font-medium text-foreground transition-colors outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Editar
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-foreground">Mi nota</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Compara tu nota con el último corte publicado en la escala activa (sobre {escala}
            {origen ? ` · ${origen}` : ""}). El resultado es orientativo.
          </p>
        </div>
        <Switch
          aria-label="Comparar mi nota con el último corte publicado"
          checked={filtros.usarNota}
          onCheckedChange={(checked) => onChange({ usarNota: checked })}
        />
      </div>

      <div className="mt-4 transition-opacity duration-200">
        <div className="flex items-end justify-between gap-2">
          <span className="text-[12px] font-medium text-muted-foreground">
            {filtros.usarNota
              ? `Tu nota (escala sobre ${escala})`
              : "Activa el interruptor para comparar"}
          </span>
          <div className="flex items-center gap-2">
            <span className="tnum text-[26px] leading-none font-semibold tracking-[-0.03em] text-foreground">
              {etiquetaNota(filtros.notaUsuario)}
              <span className="ml-1 text-[12px] font-medium text-muted-foreground">/ {escala}</span>
            </span>
            {onOpenMiNota && (
              <button
                type="button"
                onClick={onOpenMiNota}
                aria-label="Editar o borrar mi nota"
                className="inline-flex size-10 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Pencil className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <Slider
          aria-label={`Mi nota en la escala sobre ${escala}`}
          min={0}
          max={escala}
          step={0.1}
          value={filtros.notaUsuario}
          disabled={!filtros.usarNota}
          onValueChange={(valor) =>
            onChange({
              notaUsuario: Math.min(escala, Math.max(0, Math.round(valor * 100) / 100)),
              usarNota: true,
            })
          }
          className="mt-3 w-full"
        />
        <div className="tnum mt-0.5 flex justify-between text-[10.5px] font-medium text-muted-foreground">
          <span>0</span>
          <span>{escala}</span>
        </div>

        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5 text-[var(--success)]">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {ETIQUETAS_COMPARACION.verde}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--warning)]">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {ETIQUETAS_COMPARACION.ambar} (±0,5)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--danger)]">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {ETIQUETAS_COMPARACION.rojo}
          </span>
        </div>
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
          Verde: tu nota supera el último corte en 0,5 puntos o más (en la escala del registro).
          Ámbar: la diferencia es menor de 0,5 puntos, por arriba o por debajo. Rojo: tu nota queda
          más de 0,5 puntos por debajo. El umbral se mide en la escala del registro; es una
          comparación orientativa con el último corte publicado, no una previsión de admisión.
          Al cambiar de grado, la escala puede cambiar y la nota se recoloca en la nueva escala.
        </p>
      </div>
    </div>
  );
}

/* ───────────────────────── Controles ───────────────────────── */

function FilterControls({
  filtros,
  onChange,
  onReset,
  opciones,
  disponibilidad,
  compacto = false,
  notaOrigen,
  onOpenMiNota,
}: {
  filtros: FiltrosUI;
  onChange: (patch: Partial<FiltrosUI>) => void;
  onReset: () => void;
  opciones: OpcionesFiltro;
  disponibilidad: DisponibilidadFiltros;
  compacto?: boolean;
  notaOrigen?: NotaFuente;
  onOpenMiNota?: () => void;
}) {
  const activos = contarFiltrosActivos(filtros);
  const escala = getEscalaParaGrado(opciones, filtros.grado);
  // Solo se listan opciones con resultados (o la opción ya seleccionada para
  // poder verla y cambiarla); nunca se muestran opciones deshabilitadas.
  const grados = opciones.grados.filter(
    (g) => disponibilidad.grados.has(g) || filtros.grado === g,
  );
  const familias = opciones.familias.filter(
    (f) => disponibilidad.familias.has(f) || filtros.familia === f,
  );
  const provincias = opciones.provincias.filter(
    (p) => disponibilidad.provincias.has(p) || filtros.provincia === p,
  );
  const localidades = filtros.provincia
    ? (opciones.localidadesPorProvincia[filtros.provincia] ?? [])
        .filter((l) => disponibilidad.localidades.has(l) || filtros.localidad === l)
        .map((l) => ({ value: l, label: l }))
    : [];
  const viasAcceso = opciones.viasAcceso.filter(
    (v) => disponibilidad.viasAcceso.has(v) || filtros.viaAcceso === v,
  );
  const modalidades = opciones.modalidades.filter(
    (m) => disponibilidad.modalidades.has(m) || filtros.modalidad === m,
  );
  const turnos = opciones.turnos.filter(
    (t) => disponibilidad.turnos.has(t) || filtros.turno === t,
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          name="q"
          autoComplete="off"
          spellCheck={false}
          value={filtros.q}
          onChange={(event) => onChange({ q: event.target.value })}
          placeholder="Ciclo, centro, código o ciudad…"
          aria-label="Buscar dentro de esta comunidad"
          className="h-11 pr-9 pl-9 text-[13px] [&::-webkit-search-cancel-button]:hidden"
        />
        {filtros.q && (
          <button
            type="button"
            onClick={() => onChange({ q: "" })}
            aria-label="Limpiar búsqueda"
            className="absolute top-1/2 right-2.5 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {grados.length > 0 && (
        <Campo label="Grado">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Filtrar por grado"
            value={filtros.grado ?? ""}
            onValueChange={(valor) => onChange({ grado: (valor || null) as Grado | null })}
            className={cn(
              "grid w-full gap-0.5",
              grados.length === 3 ? "grid-cols-3" : grados.length === 2 ? "grid-cols-2" : "grid-cols-1",
            )}
          >
            {grados.map((grado) => (
              <ToggleGroupItem
                key={grado}
                value={grado}
                aria-label={GRADO_LABEL[grado]}
                className={cn("justify-center rounded-lg px-2 text-[12.5px]", compacto ? "h-11" : "h-8")}
              >
                {GRADO_CORTO[grado]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Campo>
      )}

      {familias.length > 0 && (
        <Campo label="Familia profesional">
          <FamiliaCombobox
            familias={familias}
            value={filtros.familia}
            onChange={(familia) => onChange({ familia })}
            inline={compacto}
          />
        </Campo>
      )}

      {(provincias.length > 0 || localidades.length > 0) && (
        <div
          className={cn(
            "grid gap-2.5",
            provincias.length > 0 && localidades.length > 0 ? "grid-cols-2" : "grid-cols-1",
          )}
        >
          {provincias.length > 0 && (
            <Campo label="Provincia">
              <SelectTema
                label="Provincia"
                value={filtros.provincia}
                onChange={(provincia) => onChange({ provincia, localidad: null })}
                placeholder="Todas"
                options={provincias.map((p) => ({ value: p, label: p }))}
              />
            </Campo>
          )}
          {localidades.length > 0 && (
            <Campo label="Localidad">
              <SelectTema
                label="Localidad"
                value={filtros.localidad}
                onChange={(localidad) => onChange({ localidad })}
                placeholder="Todas"
                options={localidades}
              />
            </Campo>
          )}
        </div>
      )}

      {viasAcceso.length > 0 && (
        <Campo label="Vía de acceso o cupo">
          <SelectTema
            label="Vía de acceso o cupo"
            value={filtros.viaAcceso}
            onChange={(viaAcceso) => onChange({ viaAcceso })}
            placeholder="Todas las vías"
            options={viasAcceso.map((via) => ({ value: via, label: via }))}
          />
        </Campo>
      )}

      {(modalidades.length > 0 || turnos.length > 0) && (
        <div className="grid grid-cols-1 gap-4">
          {modalidades.length > 0 && (
            <Campo label="Modalidad">
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                aria-label="Filtrar por modalidad"
                value={filtros.modalidad ?? ""}
                onValueChange={(valor) => onChange({ modalidad: (valor || null) as Modalidad | null })}
                className="flex w-full flex-wrap gap-1.5"
              >
                {modalidades.map((modalidad) => (
                  <ToggleGroupItem
                    key={modalidad}
                    value={modalidad}
                    className={cn("rounded-lg px-2.5 text-[12.5px]", compacto ? "h-11" : "h-8")}
                  >
                    {MODALIDAD_LABEL[modalidad]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Campo>
          )}

          {turnos.length > 0 && (
            <Campo label="Turno">
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                aria-label="Filtrar por turno"
                value={filtros.turno ?? ""}
                onValueChange={(valor) => onChange({ turno: (valor || null) as Turno | null })}
                className="flex w-full flex-wrap gap-1.5"
              >
                {turnos.map((turno) => (
                  <ToggleGroupItem
                    key={turno}
                    value={turno}
                    className={cn("rounded-lg px-2.5 text-[12.5px]", compacto ? "h-11" : "h-8")}
                  >
                    {TURNO_LABEL[turno]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Campo>
          )}
        </div>
      )}

      <BloqueMiNota
        filtros={filtros}
        onChange={onChange}
        escala={escala}
        compacto
        notaOrigen={notaOrigen}
        onOpenMiNota={onOpenMiNota}
      />

      <p className="text-[11.5px] leading-relaxed text-muted-foreground">
        Verde: superas el último corte en 0,5 o más. Ámbar: diferencia menor de 0,5, por arriba o
        por debajo. Rojo: por debajo del último corte. Umbral en la escala del registro; resultado
        orientativo, no una previsión de admisión.
      </p>

      {activos > 0 && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-transparent px-4 py-2 text-[12.5px] font-medium text-foreground transition-colors hover:bg-secondary"
        >
          <RotateCcw className="size-3.5" />
          Limpiar filtros ({activos})
        </button>
      )}
    </div>
  );
}

/* ───────────────────────── Componente público ───────────────────────── */

export interface FilterBarProps {
  filtros: FiltrosUI;
  onChange: (patch: Partial<FiltrosUI>) => void;
  onReset: () => void;
  opciones: OpcionesFiltro;
  disponibilidad: DisponibilidadFiltros;
  modo: "toolbar" | "sheet" | "sticky";
  escala: number;
  resultados: number;
  total: number;
  onOpenSheet?: () => void;
  notaOrigen?: NotaFuente;
  onOpenMiNota?: () => void;
}

export function FilterBar({
  filtros,
  onChange,
  onReset,
  opciones,
  disponibilidad,
  modo,
  escala,
  resultados,
  total,
  onOpenSheet,
  notaOrigen,
  onOpenMiNota,
}: FilterBarProps) {
  const activos = contarFiltrosActivos(filtros);
  const activosSecundarios = [
    filtros.provincia,
    filtros.localidad,
    filtros.viaAcceso,
    filtros.modalidad,
    filtros.turno,
  ].filter(Boolean).length;
  const gradosToolbar = opciones.grados.filter(
    (g) => disponibilidad.grados.has(g) || filtros.grado === g,
  );
  const familiasToolbar = opciones.familias.filter(
    (f) => disponibilidad.familias.has(f) || filtros.familia === f,
  );

  if (modo === "sheet") {
    return (
      <div className="px-5 pt-5 pb-6 sm:px-6">
        <FilterControls
          filtros={filtros}
          onChange={onChange}
          onReset={onReset}
          opciones={opciones}
          disponibilidad={disponibilidad}
          compacto
          notaOrigen={notaOrigen}
          onOpenMiNota={onOpenMiNota}
        />
      </div>
    );
  }

  if (modo === "toolbar") {
    return (
      <Glass
        variant="regular"
        className="flex flex-wrap items-center gap-1.5 rounded-[20px] p-1.5"
        style={{ borderRadius: 20 }}
      >
        <div className="relative min-w-[180px] flex-1 lg:max-w-[250px]">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            name="q"
            autoComplete="off"
            spellCheck={false}
            value={filtros.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder="Buscar ciclo o centro…"
            aria-label="Buscar dentro de esta comunidad"
            className="h-10 rounded-lg border-transparent bg-transparent pr-8 pl-9 text-[13px] shadow-none hover:bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] focus-visible:border-ring focus-visible:bg-[var(--surface-soft)] [&::-webkit-search-cancel-button]:hidden"
          />
          {filtros.q && (
            <button
              type="button"
              onClick={() => onChange({ q: "" })}
              aria-label="Limpiar búsqueda"
              className="absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {gradosToolbar.length > 0 && (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Filtrar por grado"
            value={filtros.grado ?? ""}
            onValueChange={(valor) => onChange({ grado: (valor || null) as Grado | null })}
            className="h-10 gap-0.5 rounded-[10px] border-transparent bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] p-0.5"
          >
            {gradosToolbar.map((grado) => (
              <ToggleGroupItem
                key={grado}
                value={grado}
                aria-label={GRADO_LABEL[grado]}
                className="h-9 rounded-lg px-3 text-[12.5px]"
              >
                {GRADO_CORTO[grado]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}

        {familiasToolbar.length > 0 && (
          <div className="hidden w-[196px] md:block">
            <FamiliaCombobox
              familias={familiasToolbar}
              value={filtros.familia}
              onChange={(familia) => onChange({ familia })}
              toolbar
            />
          </div>
        )}

        <button
          type="button"
          onClick={onOpenSheet}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-[var(--ink-soft)] transition-colors hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground"
          aria-label={`Más filtros: provincia, localidad, vía, modalidad, turno y mi nota${activosSecundarios > 0 ? ` (${activosSecundarios} activos)` : ""}`}
        >
          <SlidersHorizontal className="size-4 text-muted-foreground" />
          Más filtros
          {activosSecundarios > 0 && (
            <span className="tnum text-[11px] font-medium text-muted-foreground">
              · {activosSecundarios}
            </span>
          )}
        </button>

        <div className="ml-auto flex items-center gap-2.5">
          <div
            className="flex items-center gap-2 rounded-lg border-l border-border py-1 pr-1 pl-3"
            title="Compara tu nota con el último corte publicado. El umbral de ±0,5 se mide en la escala del registro; resultado orientativo."
          >
            <Switch
              aria-label="Comparar mi nota con el último corte publicado"
              checked={filtros.usarNota}
              onCheckedChange={(checked) => onChange({ usarNota: checked })}
            />
            <span className="text-[12px] font-medium whitespace-nowrap text-foreground">Mi nota</span>
            <Slider
              aria-label={`Mi nota en la escala sobre ${escala}`}
              min={0}
              max={escala}
              step={0.1}
              value={filtros.notaUsuario}
              disabled={!filtros.usarNota}
              onValueChange={(valor) =>
                onChange({
                  notaUsuario: Math.min(escala, Math.max(0, Math.round(valor * 100) / 100)),
                  usarNota: true,
                })
              }
              className="w-[92px]"
            />
            <button
              type="button"
              onClick={onOpenMiNota}
              aria-label={`Editar mi nota (${etiquetaNota(filtros.notaUsuario)} sobre ${escala})`}
              title="Editar mi nota"
              className={cn(
                "tnum inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-1.5 text-right text-[12.5px] font-medium transition-colors outline-none hover:bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] focus-visible:ring-2 focus-visible:ring-ring/50",
                filtros.usarNota ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {etiquetaNota(filtros.notaUsuario)}
              <Pencil className="size-3 opacity-55" aria-hidden="true" />
            </button>
          </div>
          <span className="tnum hidden text-[12px] font-medium whitespace-nowrap text-muted-foreground xl:inline">
            {formatEntero(resultados)} de {formatEntero(total)}
          </span>
        </div>
      </Glass>
    );
  }

  // Barra fija compacta para móvil y tablet
  return (
    <Glass
      variant="regular"
      className="flex items-center gap-1.5 rounded-full p-1.5 pr-3"
      style={{ borderRadius: 999 }}
    >
      <button
        type="button"
        onClick={onOpenSheet}
        aria-label={`Abrir filtros${activos > 0 ? ` (${activos} activos)` : ""}`}
        className={cn(
          "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors hover:bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)]",
          activos > 0 ? "text-foreground" : "text-[var(--ink-soft)]",
        )}
      >
        <SlidersHorizontal className="size-4" />
        Filtros
        {activos > 0 && (
          <span className="tnum text-[11.5px] font-medium text-muted-foreground">· {activos}</span>
        )}
      </button>

      {filtros.usarNota ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 border-l border-border px-2">
          <span className="hidden shrink-0 text-[11.5px] font-medium text-[var(--ink-soft)] min-[380px]:inline">
            Mi nota
          </span>
          <Slider
            aria-label={`Mi nota en la escala sobre ${escala}`}
            min={0}
            max={escala}
            step={0.1}
            value={filtros.notaUsuario}
            onValueChange={(valor) =>
              onChange({
                notaUsuario: Math.min(escala, Math.max(0, Math.round(valor * 100) / 100)),
                usarNota: true,
              })
            }
            className="min-w-0 flex-1"
          />
          <button
            type="button"
            onClick={onOpenMiNota}
            aria-label={`Editar mi nota (${etiquetaNota(filtros.notaUsuario)} sobre ${escala})`}
            className="tnum inline-flex h-10 shrink-0 items-center gap-1 rounded-lg px-1.5 text-right text-[12px] font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {etiquetaNota(filtros.notaUsuario)}
            <Pencil className="size-3 opacity-55" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={onOpenSheet}
            className="hidden min-h-10 min-w-0 flex-1 items-center truncate px-1 text-left text-[12px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground min-[360px]:flex"
          >
            {activos > 0 ? "Ver o cambiar filtros" : "Grado, familia, centro…"}
          </button>
          {activos === 0 && <span className="min-[360px]:hidden" aria-hidden="true" />}
        </>
      )}

      <span
        className="tnum shrink-0 border-l border-border pl-3 text-[12px] font-medium text-[var(--ink-soft)]"
        aria-label={`${resultados} resultados de ${total}`}
      >
        {formatEntero(resultados)}
      </span>
    </Glass>
  );
}
