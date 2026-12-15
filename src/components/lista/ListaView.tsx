"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Info,
  ListPlus,
  Printer,
  Search,
  Share2,
  Trash2,
  X,
} from "lucide-react";

import { CompartirListaDialog } from "@/components/lista/CompartirListaDialog";
import {
  ImportarListaBanner,
  type EstadoImportacion,
} from "@/components/lista/ImportarListaBanner";
import { ListaItemImpreso, ListaItemRow } from "@/components/lista/ListaItemRow";
import { NotaCampo } from "@/components/lista/NotaCampo";
import { useCompare } from "@/components/providers/CompareProvider";
import { useLista } from "@/components/providers/ListaProvider";
import { useSearch } from "@/components/search/GlobalSearch";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNota, formatFecha } from "@/lib/format";
import {
  MAX_LISTA,
  crearPreferencia,
  decodificarListaUrl,
  getClaveNota,
  getNotasUsadas,
  hoyISO,
} from "@/lib/lista-preferencias";
import type { PreferenciaItem, ResultadoResolucion, RespuestaListaApi } from "@/types/lista";

type EstadoCompartida =
  | { estado: "cargando"; claves: string[] }
  | { estado: "ok"; claves: string[]; items: ResultadoResolucion[] }
  | { estado: "error"; claves: string[]; mensaje: string }
  | { estado: "invalida"; mensaje: string }
  | { estado: "version"; mensaje: string };

function mensajeAvisoEnlace(cuentas: {
  ignoradas: number;
  duplicadas: number;
  sobrantes: number;
}): string | null {
  const partes: string[] = [];
  if (cuentas.ignoradas > 0) {
    partes.push(
      `${cuentas.ignoradas} ${cuentas.ignoradas === 1 ? "clave no válida" : "claves no válidas"}`,
    );
  }
  if (cuentas.duplicadas > 0) {
    partes.push(
      `${cuentas.duplicadas} ${cuentas.duplicadas === 1 ? "duplicada" : "duplicadas"}`,
    );
  }
  if (cuentas.sobrantes > 0) {
    partes.push(
      `${cuentas.sobrantes} ${cuentas.sobrantes === 1 ? "sobrante" : "sobrantes"} (máximo ${MAX_LISTA})`,
    );
  }
  if (partes.length === 0) return null;
  return `En el enlace se ${partes.length === 1 ? "ha" : "han"} ignorado ${partes.join(", ")}.`;
}

export function ListaView() {
  const {
    items,
    notas,
    hydrated,
    estadoAlmacenamiento,
    storageError,
    notice,
    moveItem,
    removeItem,
    clear,
    undo,
    setNota,
    fusionar,
    reemplazar,
    dismissNotice,
    descartarEstadoCorrupto,
  } = useLista();
  const { items: compareItems } = useCompare();
  const { openSearch } = useSearch();

  const [compartirOpen, setCompartirOpen] = React.useState(false);
  const [confirmarVaciarOpen, setConfirmarVaciarOpen] = React.useState(false);
  const [confirmarSustituirOpen, setConfirmarSustituirOpen] = React.useState(false);
  const [compartida, setCompartida] = React.useState<EstadoCompartida | null>(null);
  const [avisoEnlace, setAvisoEnlace] = React.useState<string | null>(null);
  const [anuncio, setAnuncio] = React.useState("");
  const abortRef = React.useRef<AbortController | null>(null);

  const cargarCompartida = React.useCallback((claves: string[]) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setCompartida({ estado: "cargando", claves });
    fetch(`/api/lista?c=${encodeURIComponent(claves.join(","))}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as RespuestaListaApi;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!data || !Array.isArray(data.items)) throw new Error("Respuesta inesperada");
        setCompartida({ estado: "ok", claves, items: data.items });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setCompartida({
          estado: "error",
          claves,
          mensaje: "No hemos podido cargar la lista compartida.",
        });
      });
  }, []);

  // Lee `?l=` una sola vez tras montar (página estática) y resuelve las claves.
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("l");
    const resultado = decodificarListaUrl(raw);
    if (resultado.estado === "vacia") return;
    /* eslint-disable react-hooks/set-state-in-effect */
    if (resultado.estado === "invalida") {
      setCompartida({
        estado: "invalida",
        mensaje: "Este enlace no contiene una lista válida.",
      });
      return;
    }
    if (resultado.estado === "version_desconocida") {
      setCompartida({
        estado: "version",
        mensaje:
          "Este enlace es de una versión más reciente de CorteFP. Actualiza la página para poder abrirlo.",
      });
      return;
    }
    setAvisoEnlace(mensajeAvisoEnlace(resultado));
    /* eslint-enable react-hooks/set-state-in-effect */
    cargarCompartida(resultado.claves);
    return () => abortRef.current?.abort();
  }, [cargarCompartida]);

  const limpiarParametro = React.useCallback(() => {
    window.history.replaceState(null, "", "/mi-lista");
    setCompartida(null);
    setAvisoEnlace(null);
  }, []);

  const notasUsadas = React.useMemo(() => getNotasUsadas(items, notas), [items, notas]);
  const hayEjemplo = items.some((item) => item.registro.isSampleData);

  const resolubles = React.useMemo<PreferenciaItem[]>(() => {
    if (!compartida || compartida.estado !== "ok") return [];
    return compartida.items
      .filter(
        (item): item is Extract<ResultadoResolucion, { estado: "ok" }> =>
          item.estado === "ok",
      )
      .map((item) => crearPreferencia(item.registro, item.comunidadNombre));
  }, [compartida]);

  const handleMover = React.useCallback(
    (from: number, to: number) => {
      const movido = items[from];
      if (!movido) return;
      moveItem(from, to);
      setAnuncio(
        `«${movido.registro.ciclo.nombre} · ${movido.registro.centro.nombre}» movida a la posición ${
          to + 1
        } de ${items.length}`,
      );
    },
    [items, moveItem],
  );

  const handleQuitar = React.useCallback(
    (clave: string, indice: number) => {
      removeItem(clave);
      window.requestAnimationFrame(() => {
        const botones = document.querySelectorAll<HTMLButtonElement>(
          '[data-lista-item] button[aria-label^="Quitar "]',
        );
        const siguiente = botones[Math.min(indice, botones.length - 1)];
        if (siguiente) siguiente.focus();
        else
          (document.getElementById("titulo-tu-lista") ?? document.getElementById("titulo-lista-vacia"))?.focus();
      });
    },
    [removeItem],
  );

  const handleGuardarNota = React.useCallback(
    (claveNota: string, valor: number) => {
      setNota(claveNota, valor);
      setAnuncio(`Nota guardada: ${formatNota(valor)}.`);
    },
    [setNota],
  );

  const handleAnadirCompartida = () => {
    if (resolubles.length === 0) return;
    fusionar(resolubles);
    limpiarParametro();
  };

  const handleSustituirCompartida = () => {
    if (resolubles.length === 0) return;
    reemplazar(resolubles);
    setConfirmarSustituirOpen(false);
    limpiarParametro();
  };

  const handlePasarComparador = () => {
    if (compareItems.length === 0) return;
    fusionar(
      compareItems.map((item) => crearPreferencia(item.registro, item.comunidadNombre)),
    );
  };

  const estadoImportacion: EstadoImportacion | null = compartida?.estado ?? null;

  if (!hydrated) {
    return (
      <div className="panel p-5 sm:p-6" aria-busy="true" aria-label="Cargando tu lista">
        <div className="space-y-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-72 max-w-full" />
          <div className="mt-5 space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-start gap-4">
                <Skeleton className="h-10 w-8" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-8 w-20" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (estadoAlmacenamiento === "incompatible") {
    return (
      <div className="panel p-5 sm:p-6" role="status">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-foreground">
              Tu lista usa una versión más reciente de CorteFP
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
              No la hemos modificado para no perder nada. Actualiza la página para cargar la
              última versión de la aplicación y volver a verla.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {compartida && estadoImportacion && (
        <ImportarListaBanner
          estado={estadoImportacion}
          items={compartida.estado === "ok" ? compartida.items : []}
          mensaje={compartida.estado === "error" || compartida.estado === "invalida" || compartida.estado === "version" ? compartida.mensaje : null}
          aviso={avisoEnlace}
          hayListaLocal={items.length > 0}
          onAnadir={handleAnadirCompartida}
          onSustituir={() => setConfirmarSustituirOpen(true)}
          onDescartar={limpiarParametro}
          onReintentar={() => {
            if (compartida.estado === "error") cargarCompartida(compartida.claves);
          }}
        />
      )}

      {estadoAlmacenamiento === "corrupta" && (
        <div
          data-print="ocultar"
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--warning-border)] bg-[var(--warning-bg)] px-4 py-3 text-[12.5px] leading-relaxed text-[var(--warning)]"
        >
          <p>No se pudo leer tu lista guardada en este dispositivo.</p>
          <button
            type="button"
            onClick={descartarEstadoCorrupto}
            className="shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-semibold underline underline-offset-4 hover:no-underline focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            Descartar aviso
          </button>
        </div>
      )}

      {storageError && (
        <div
          data-print="ocultar"
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-[14px] border border-[var(--warning-border)] bg-[var(--warning-bg)] px-4 py-3 text-[12.5px] leading-relaxed text-[var(--warning)]"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            No se puede guardar en este dispositivo (almacenamiento bloqueado o lleno). Tu lista se
            perderá al recargar; puedes imprimirla o compartir el enlace para no perderla.
          </p>
        </div>
      )}

      {items.length === 0 ? (
        <div
          data-print="ocultar"
          className="panel flex flex-col items-center px-5 py-14 text-center sm:px-10 sm:py-16"
        >
          <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
            <ListPlus className="size-5" aria-hidden="true" />
          </div>
          <h2
            id="titulo-lista-vacia"
            tabIndex={-1}
            className="mt-4 text-[22px] font-semibold tracking-[-0.025em] text-foreground outline-none"
          >
            Tu lista de preferencias está vacía
          </h2>
          <p className="mt-2 max-w-[520px] text-[13.5px] leading-relaxed text-muted-foreground">
            Añade ciclos y centros desde cualquier tabla de resultados o ficha. Aquí los ordenas
            por preferencia, ves tu margen frente al último corte y los exportas o compartes. Se
            guardan solo en este dispositivo.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <Link href="/" className="cta-button cta-primary">
              Explorar el mapa
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <button type="button" onClick={() => openSearch()} className="cta-button cta-ghost">
              <Search className="size-4" aria-hidden="true" />
              Buscar un ciclo
            </button>
            {compareItems.length > 0 && (
              <button
                type="button"
                onClick={handlePasarComparador}
                className="cta-button cta-ghost"
              >
                <ListPlus className="size-4" aria-hidden="true" />
                Pasar {compareItems.length === 1 ? "la opción" : `las ${compareItems.length} opciones`} de mi comparador
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div
            data-print="ocultar"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <p className="tnum text-[12.5px] text-muted-foreground">
              <span className="font-bold text-foreground">
                {items.length} de {MAX_LISTA}
              </span>{" "}
              · guardada en este dispositivo
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                onClick={() => setCompartirOpen(true)}
                className="h-10 rounded-full px-4 text-[12.5px]"
              >
                <Share2 className="size-3.5" aria-hidden="true" />
                Compartir lista
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => window.print()}
                className="h-10 rounded-full bg-[var(--surface-solid)] px-4 text-[12.5px]"
              >
                <Printer className="size-3.5" aria-hidden="true" />
                Imprimir o guardar en PDF
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirmarVaciarOpen(true)}
                className="h-10 rounded-full px-3 text-[12.5px] text-muted-foreground"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Vaciar lista
              </Button>
            </div>
          </div>
          <p data-print="ocultar" className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Al imprimir se abrirá el diálogo del navegador: elige «Guardar como PDF».
          </p>

          {hayEjemplo && (
            <div
              data-print="ocultar"
              className="mt-4 flex gap-2.5 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--warning)]"
            >
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                <strong>Alguna opción usa datos de ejemplo.</strong> Sirven para probar la lista,
                no son notas oficiales. Cada elemento indica su fuente.
              </p>
            </div>
          )}

          {notasUsadas.length > 0 && (
            <section
              aria-labelledby="titulo-tus-notas"
              data-print="ocultar"
              className="mt-5 rounded-[16px] border border-border bg-[var(--surface-soft)] p-4 sm:p-5"
            >
              <h2
                id="titulo-tus-notas"
                className="text-[14px] font-semibold tracking-[-0.015em] text-foreground"
              >
                Tus notas por escala
              </h2>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                Cada nota se compara solo con las notas de su misma escala, sin convertir entre
                baremos.
              </p>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                {notasUsadas.map((nota) => (
                  <div key={nota.clave}>
                    <NotaCampo
                      key={`${nota.clave}-${nota.valor}`}
                      claveNota={nota.clave}
                      valor={nota.valor}
                      onGuardar={(valor) => setNota(nota.clave, valor)}
                      onQuitar={() => setNota(nota.clave, null)}
                    />
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      {nota.ayuda}
                      {nota.comunidadId ? (
                        <>
                          {" "}
                          <Link
                            href={`/comunidades/${nota.comunidadId}#como-funciona-la-escala`}
                            prefetch={false}
                            className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-[var(--accent-strong)] hover:decoration-current"
                          >
                            Cómo se calcula
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="titulo-tu-lista" className="mt-6">
            <h2
              id="titulo-tu-lista"
              tabIndex={-1}
              className="text-[15px] font-semibold tracking-[-0.015em] text-foreground outline-none"
            >
              Tu lista · ordenada por preferencia
            </h2>
            <p data-print="ocultar" className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
              Para cambiar el orden, usa las flechas de cada elemento o arrastra desde el asa.
            </p>

            <ol
              aria-label="Preferencias ordenadas"
              data-print="ocultar"
              className="data-sheet mt-3"
            >
              {items.map((item, index) => {
                const claveNota = getClaveNota(item.registro);
                return (
                  <ListaItemRow
                    key={item.clave}
                    item={item}
                    index={index}
                    total={items.length}
                    nota={notas[claveNota]}
                    onMover={handleMover}
                    onQuitar={(clave) => handleQuitar(clave, index)}
                    onGuardarNota={handleGuardarNota}
                  />
                );
              })}
            </ol>
          </section>

          {/* Documento imprimible (oculto en pantalla; visible con @media print) */}
          <div className="solo-impresion lista-impresa">
            <div className="lista-impresa__cabecera">
              <p className="lista-impresa__titulo-doc">Mi lista de preferencias</p>
              <p className="lista-impresa__meta">
                Generada el {formatFecha(hoyISO())} · {items.length} de {MAX_LISTA} preferencias
              </p>
              {notasUsadas.length > 0 && (
                <p className="lista-impresa__meta">
                  Tus notas:{" "}
                  {notasUsadas
                    .map((nota) => `${nota.etiqueta} → ${formatNota(nota.valor)}`)
                    .join(" · ")}
                </p>
              )}
            </div>
            <ol className="lista-impresa__lista">
              {items.map((item, index) => (
                <ListaItemImpreso
                  key={item.clave}
                  item={item}
                  index={index}
                  nota={notas[getClaveNota(item.registro)]}
                />
              ))}
            </ol>
            <div className="lista-impresa__pie">
              <p>
                Las notas de corte son orientativas, cambian cada curso y pueden variar según la
                vía y la adjudicación; los cursos publicados no son homogéneos entre comunidades.
                La información vinculante es la que publica tu comunidad autónoma.
              </p>
              <p>Generado con CorteFP · {formatFecha(hoyISO())}</p>
            </div>
          </div>

          <CompartirListaDialog
            open={compartirOpen}
            onOpenChange={setCompartirOpen}
            items={items}
          />

          <Dialog open={confirmarVaciarOpen} onOpenChange={setConfirmarVaciarOpen}>
            <DialogContent className="sm:max-w-[440px]">
              <DialogHeader>
                <DialogTitle className="text-[18px] tracking-[-0.02em]">
                  ¿Vaciar tu lista?
                </DialogTitle>
                <DialogDescription className="leading-relaxed">
                  Se quitarán {items.length} {items.length === 1 ? "elemento" : "elementos"}
                  {notasUsadas.length > 0 ? " y tus notas" : ""}. Podrás deshacerlo durante 5
                  segundos.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirmarVaciarOpen(false)}
                  className="h-11 rounded-full px-5 text-[13px]"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    clear();
                    setConfirmarVaciarOpen(false);
                  }}
                  className="h-11 rounded-full px-5 text-[13px]"
                >
                  Vaciar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}

      <Dialog open={confirmarSustituirOpen} onOpenChange={setConfirmarSustituirOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="text-[18px] tracking-[-0.02em]">
              ¿Sustituir tu lista?
            </DialogTitle>
            <DialogDescription className="leading-relaxed">
              Se reemplazarán tus {items.length} {items.length === 1 ? "elemento" : "elementos"}{" "}
              actuales por los {resolubles.length} de la lista compartida. Podrás deshacerlo
              durante 5 segundos.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmarSustituirOpen(false)}
              className="h-11 rounded-full px-5 text-[13px]"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleSustituirCompartida}
              className="h-11 rounded-full px-5 text-[13px]"
            >
              Sustituir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Aviso con acción de deshacer */}
      {notice && (
        <div
          data-print="ocultar"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]"
        >
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto flex max-w-full items-center gap-2.5 rounded-full bg-neutral-950 py-2 pr-1.5 pl-4 text-xs font-medium text-white shadow-xl dark:bg-white dark:text-neutral-950"
          >
            <span className="truncate">{notice.mensaje}</span>
            {notice.deshacer && (
              <button
                type="button"
                onClick={undo}
                className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-[11.5px] font-semibold transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white/60 dark:bg-neutral-950/10 dark:hover:bg-neutral-950/20"
              >
                Deshacer
              </button>
            )}
            <button
              type="button"
              onClick={dismissNotice}
              aria-label="Cerrar aviso"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/15 hover:text-white dark:text-neutral-950/60 dark:hover:bg-neutral-950/10 dark:hover:text-neutral-950"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Anuncios para lectores de pantalla (orden, notas) */}
      <div role="status" aria-live="polite" className="sr-only">
        {anuncio}
      </div>
    </>
  );
}
