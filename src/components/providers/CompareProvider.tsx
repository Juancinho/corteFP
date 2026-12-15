"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getCcaaMeta } from "@/data/ccaa-metadata";
import { buildRegistroId } from "@/lib/fp-utils";
import type {
  CompareItem,
  CompareNotice,
  RegistroAdmision,
  RegistroFP,
} from "@/types/fp";

export const MAX_COMPARE = 4;
const STORAGE_KEY = "cortefp-compare-v1";

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

/**
 * Validación ligera del comparador guardado en localStorage. No usamos Zod en
 * cliente para no incluir su esquema (~120 KB) en el bundle inicial de todas
 * las páginas: los registros guardados proceden siempre de la propia app.
 */
function esRegistroAdmision(valor: unknown): valor is RegistroAdmision {
  if (!esObjeto(valor)) return false;
  const { centro, ciclo, admision } = valor;
  if (
    typeof valor.comunidadId !== "string" ||
    typeof valor.provincia !== "string" ||
    typeof valor.localidad !== "string" ||
    !esObjeto(centro) ||
    typeof centro.nombre !== "string" ||
    typeof centro.codigoCentro !== "string" ||
    typeof centro.titularidad !== "string" ||
    !esObjeto(ciclo) ||
    typeof ciclo.nombre !== "string" ||
    typeof ciclo.codigoCiclo !== "string" ||
    typeof ciclo.grado !== "string" ||
    typeof ciclo.familiaProfesional !== "string" ||
    typeof ciclo.modalidad !== "string" ||
    typeof ciclo.turno !== "string" ||
    !esObjeto(admision) ||
    typeof admision.curso !== "string" ||
    typeof admision.adjudicacion !== "string" ||
    typeof admision.viaAcceso !== "string" ||
    typeof admision.estado !== "string" ||
    typeof admision.escalaMaxima !== "number" ||
    !esObjeto(admision.fuente) ||
    typeof admision.fuente.nombre !== "string" ||
    typeof admision.fuente.url !== "string" ||
    typeof admision.fuente.fechaActualizacion !== "string"
  ) {
    return false;
  }
  return (
    admision.notaCorte === null ||
    admision.notaCorte === undefined ||
    typeof admision.notaCorte === "number"
  );
}

export interface ResultadoImportacionCompartida {
  /** false si la selección actual ya era idéntica a la compartida. */
  cambio: boolean;
  /** true si había una selección local previa que se ha sustituido. */
  reemplazo: boolean;
}

interface CompareContextValue {
  items: CompareItem[];
  hydrated: boolean;
  notice: CompareNotice | null;
  isSelected: (id: string) => boolean;
  isFull: boolean;
  toggleItem: (registro: RegistroFP, comunidadNombre: string) => void;
  removeItem: (id: string) => void;
  clear: () => void;
  undo: () => void;
  dismissNotice: () => void;
  /** Hay una selección local anterior recuperable tras abrir un enlace compartido. */
  haySeleccionAnterior: boolean;
  importarCompartida: (items: CompareItem[]) => ResultadoImportacionCompartida;
  restaurarSeleccionAnterior: () => void;
}

const CompareContext = createContext<CompareContextValue | null>(null);

function mismaSeleccion(a: readonly CompareItem[], b: readonly CompareItem[]): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (item, indice) =>
      item.id === b[indice]?.id && item.comunidadId === b[indice]?.comunidadId,
  );
}

function leerGuardado(): CompareItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const items: CompareItem[] = [];
    for (const bruto of parsed.slice(0, MAX_COMPARE)) {
      if (typeof bruto !== "object" || bruto === null) continue;
      const candidato = bruto as { id?: unknown; registro?: unknown; comunidadNombre?: unknown };
      const registroBruto = candidato.registro;
      const isSampleData =
        esObjeto(registroBruto) && typeof registroBruto.isSampleData === "boolean"
          ? registroBruto.isSampleData
          : false;
      if (!esRegistroAdmision(registroBruto)) continue;
      const registro = registroBruto;
      const meta = getCcaaMeta(registro.comunidadId);
      if (!meta) continue;
      const id =
        typeof candidato.id === "string" && candidato.id.length > 0
          ? candidato.id
          : buildRegistroId(registro);
      if (items.some((i) => i.id === id)) continue;
      items.push({
        id,
        comunidadId: registro.comunidadId,
        comunidadNombre:
          typeof candidato.comunidadNombre === "string" && candidato.comunidadNombre.length > 0
            ? candidato.comunidadNombre
            : meta.nombre,
        registro: {
          ...registro,
          id,
          isSampleData,
        },
      });
    }
    return items;
  } catch {
    return [];
  }
}

export function CompareProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CompareItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState<CompareNotice | null>(null);
  const [haySeleccionAnterior, setHaySeleccionAnterior] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimoRetiradoRef = useRef<CompareItem[] | null>(null);
  const seleccionAnteriorRef = useRef<CompareItem[] | null>(null);
  const itemsRef = useRef<CompareItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Sincronización inicial con localStorage tras hidratar. El primer render debe
  // coincidir con el del servidor (comparador vacío) para evitar desajustes.
  useEffect(() => {
    const guardados = leerGuardado();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(guardados);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Sin persistencia: el comparador sigue funcionando en memoria.
    }
  }, [items, hydrated]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const mostrarAviso = useCallback((aviso: CompareNotice) => {
    setNotice(aviso);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setNotice(null), 5000);
  }, []);

  const dismissNotice = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setNotice(null);
  }, []);

  const isSelected = useCallback((id: string) => items.some((i) => i.id === id), [items]);
  const isFull = items.length >= MAX_COMPARE;

  const removeItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const existe = prev.some((i) => i.id === id);
        if (existe) {
          ultimoRetiradoRef.current = prev;
          mostrarAviso({ tipo: "removed", mensaje: "Eliminado del comparador" });
        }
        return prev.filter((i) => i.id !== id);
      });
    },
    [mostrarAviso],
  );

  const clear = useCallback(() => {
    setItems((prev) => {
      if (prev.length === 0) return prev;
      ultimoRetiradoRef.current = prev;
      mostrarAviso({ tipo: "cleared", mensaje: "Comparador vaciado" });
      return [];
    });
  }, [mostrarAviso]);

  /** Deshace la última eliminación o vaciado (ventana de 5 segundos). */
  const undo = useCallback(() => {
    const previo = ultimoRetiradoRef.current;
    if (!previo) return;
    ultimoRetiradoRef.current = null;
    setItems(previo.slice(0, MAX_COMPARE));
    mostrarAviso({ tipo: "undone", mensaje: "Cambio deshecho" });
  }, [mostrarAviso]);

  /**
   * Sustituye la selección por la de un enlace compartido. Si ya había una
   * selección local distinta, se guarda en memoria para ofrecer «Recuperar mi
   * selección anterior» mientras la persona sigue en la página.
   */
  const importarCompartida = useCallback(
    (nuevos: CompareItem[]): ResultadoImportacionCompartida => {
      const recortados = nuevos.slice(0, MAX_COMPARE);
      const previos = itemsRef.current;
      if (mismaSeleccion(previos, recortados)) {
        return { cambio: false, reemplazo: false };
      }
      const reemplazo = previos.length > 0;
      seleccionAnteriorRef.current = reemplazo ? previos : null;
      setHaySeleccionAnterior(reemplazo);
      ultimoRetiradoRef.current = null;
      if (timerRef.current) clearTimeout(timerRef.current);
      setNotice(null);
      setItems(recortados);
      return { cambio: true, reemplazo };
    },
    [],
  );

  const restaurarSeleccionAnterior = useCallback(() => {
    const previa = seleccionAnteriorRef.current;
    if (!previa) return;
    seleccionAnteriorRef.current = null;
    setHaySeleccionAnterior(false);
    ultimoRetiradoRef.current = null;
    if (timerRef.current) clearTimeout(timerRef.current);
    setNotice(null);
    setItems(previa.slice(0, MAX_COMPARE));
  }, []);

  const toggleItem = useCallback(
    (registro: RegistroFP, comunidadNombre: string) => {
      setItems((prev) => {
        if (prev.some((i) => i.id === registro.id)) {
          ultimoRetiradoRef.current = prev;
          mostrarAviso({ tipo: "removed", mensaje: "Eliminado del comparador" });
          return prev.filter((i) => i.id !== registro.id);
        }
        if (prev.length >= MAX_COMPARE) {
          mostrarAviso({
            tipo: "full",
            mensaje: `El comparador admite ${MAX_COMPARE} elementos. Quita uno para añadir otro.`,
          });
          return prev;
        }
        const nuevo: CompareItem = {
          id: registro.id,
          comunidadId: registro.comunidadId,
          comunidadNombre,
          registro,
        };
        mostrarAviso({
          tipo: "added",
          mensaje: `Añadido al comparador (${prev.length + 1}/${MAX_COMPARE})`,
        });
        return [...prev, nuevo];
      });
    },
    [mostrarAviso],
  );

  const value = useMemo<CompareContextValue>(
    () => ({
      items,
      hydrated,
      notice,
      isSelected,
      isFull,
      toggleItem,
      removeItem,
      clear,
      undo,
      dismissNotice,
      haySeleccionAnterior,
      importarCompartida,
      restaurarSeleccionAnterior,
    }),
    [
      items,
      hydrated,
      notice,
      isSelected,
      isFull,
      toggleItem,
      removeItem,
      clear,
      undo,
      dismissNotice,
      haySeleccionAnterior,
      importarCompartida,
      restaurarSeleccionAnterior,
    ],
  );

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare(): CompareContextValue {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error("useCompare debe usarse dentro de CompareProvider");
  return ctx;
}
