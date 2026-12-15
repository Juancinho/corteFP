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

import {
  LISTA_STORAGE_KEY,
  MAX_LISTA,
  agregarPreferencia,
  crearPreferencia,
  depurarNotas,
  fusionarPreferencias,
  getEscalaDeClaveNota,
  leerListaGuardada,
  moverElemento,
  serializarLista,
} from "@/lib/lista-preferencias";
import type { RegistroFP } from "@/types/fp";
import type {
  ListaLeida,
  ListaNotice,
  ListaNoticeTipo,
  PreferenciaItem,
} from "@/types/lista";

export interface ResultadoFusionLista {
  anadidos: number;
  duplicados: number;
  noCaben: number;
}

interface ListaContextValue {
  items: PreferenciaItem[];
  notas: Record<string, number>;
  hydrated: boolean;
  /** `corrupta` avisa de datos ilegibles; `incompatible`, de una versión futura. */
  estadoAlmacenamiento: "ok" | "corrupta" | "incompatible";
  storageError: boolean;
  notice: ListaNotice | null;
  isInList: (clave: string) => boolean;
  isFull: boolean;
  addItem: (registro: RegistroFP, comunidadNombre: string) => void;
  removeItem: (clave: string) => void;
  moveItem: (from: number, to: number) => void;
  clear: () => void;
  undo: () => void;
  setNota: (claveNota: string, valor: number | null) => void;
  fusionar: (entrantes: PreferenciaItem[]) => ResultadoFusionLista;
  reemplazar: (entrantes: PreferenciaItem[]) => void;
  dismissNotice: () => void;
  descartarEstadoCorrupto: () => void;
}

const ListaContext = createContext<ListaContextValue | null>(null);

interface EstadoPrevio {
  items: PreferenciaItem[];
  notas: Record<string, number>;
}

export function ListaProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<PreferenciaItem[]>([]);
  const [notas, setNotas] = useState<Record<string, number>>({});
  const [hydrated, setHydrated] = useState(false);
  const [estadoAlmacenamiento, setEstadoAlmacenamiento] = useState<
    "ok" | "corrupta" | "incompatible"
  >("ok");
  const [storageError, setStorageError] = useState(false);
  const [notice, setNotice] = useState<ListaNotice | null>(null);

  const itemsRef = useRef<PreferenciaItem[]>([]);
  const notasRef = useRef<Record<string, number>>({});
  const estadoRef = useRef<"ok" | "corrupta" | "incompatible">("ok");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimoPrevioRef = useRef<EstadoPrevio | null>(null);
  // Evita reescribir en localStorage lo que acabamos de recibir de otra pestaña
  // (si no, dos pestañas abiertas entrarían en un bucle de eventos `storage`).
  const saltarPersistenciaRef = useRef(false);

  const actualizarEstado = useCallback((siguiente: "ok" | "corrupta" | "incompatible") => {
    estadoRef.current = siguiente;
    setEstadoAlmacenamiento(siguiente);
  }, []);

  /** Cualquier acción de la persona sobre una lista corrupta permite reescribir. */
  const habilitarEscritura = useCallback(() => {
    if (estadoRef.current === "corrupta") actualizarEstado("ok");
  }, [actualizarEstado]);

  const commit = useCallback((nextItems: PreferenciaItem[], nextNotas: Record<string, number>) => {
    itemsRef.current = nextItems;
    notasRef.current = nextNotas;
    setItems(nextItems);
    setNotas(nextNotas);
  }, []);

  const dismissNotice = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setNotice(null);
  }, []);

  const mostrarAviso = useCallback(
    (tipo: ListaNoticeTipo, mensaje: string, deshacer = false) => {
      setNotice({ tipo, mensaje, deshacer });
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setNotice(null), 5000);
    },
    [],
  );

  // Sincronización inicial con localStorage tras hidratar (el primer render
  // debe coincidir con el del servidor para evitar desajustes de hidratación).
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    let leido: ListaLeida;
    try {
      leido = leerListaGuardada(window.localStorage.getItem(LISTA_STORAGE_KEY));
    } catch {
      leido = leerListaGuardada(null);
      setStorageError(true);
    }
    if (leido.estado === "incompatible") {
      actualizarEstado("incompatible");
      commit([], {});
    } else {
      commit(leido.items, leido.notas);
      actualizarEstado(leido.estado === "corrupta" ? "corrupta" : "ok");
    }
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [actualizarEstado, commit]);

  // Persistencia versionada. No se escribe si no se ha hidratado, si el formato
  // es de una versión futura o si los datos eran ilegibles y nadie ha actuado.
  useEffect(() => {
    if (!hydrated || estadoAlmacenamiento === "incompatible" || estadoAlmacenamiento === "corrupta") {
      return;
    }
    if (saltarPersistenciaRef.current) {
      saltarPersistenciaRef.current = false;
      return;
    }
    try {
      window.localStorage.setItem(LISTA_STORAGE_KEY, serializarLista(items, notas));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [items, notas, hydrated, estadoAlmacenamiento]);

  // Sincronización entre pestañas.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== LISTA_STORAGE_KEY && event.key !== null) return;
      let leido: ListaLeida;
      try {
        leido = leerListaGuardada(window.localStorage.getItem(LISTA_STORAGE_KEY));
      } catch {
        return;
      }
      saltarPersistenciaRef.current =
        leido.estado === "ok" || leido.estado === "migrada" || leido.estado === "vacia";
      if (leido.estado === "incompatible") {
        actualizarEstado("incompatible");
        commit([], {});
        return;
      }
      commit(leido.items, leido.notas);
      actualizarEstado(leido.estado === "corrupta" ? "corrupta" : "ok");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [actualizarEstado, commit]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const guardarPrevio = useCallback(() => {
    ultimoPrevioRef.current = {
      items: itemsRef.current,
      notas: notasRef.current,
    };
  }, []);

  const isInList = useCallback(
    (clave: string) => items.some((item) => item.clave === clave),
    [items],
  );

  const addItem = useCallback(
    (registro: RegistroFP, comunidadNombre: string) => {
      if (estadoRef.current === "incompatible") return;
      const nueva = crearPreferencia(registro, comunidadNombre);
      const actuales = itemsRef.current;
      const existente = actuales.findIndex((item) => item.clave === nueva.clave);

      if (existente >= 0) {
        guardarPrevio();
        if (actuales[existente]?.registro.id === nueva.id) {
          const siguientes = actuales.filter((item) => item.clave !== nueva.clave);
          const siguientesNotas = depurarNotas(siguientes, notasRef.current);
          commit(siguientes, siguientesNotas);
          habilitarEscritura();
          mostrarAviso("removed", "Eliminado de tu lista", true);
          return;
        }
        const siguientes = [...actuales];
        siguientes[existente] = nueva;
        commit(siguientes, notasRef.current);
        habilitarEscritura();
        mostrarAviso("updated", `Actualizado en tu lista (posición ${existente + 1})`, true);
        return;
      }

      const resultado = agregarPreferencia(actuales, nueva);
      if (resultado.estado === "llena") {
        mostrarAviso(
          "full",
          `Tu lista está llena (${MAX_LISTA}/${MAX_LISTA}). Quita uno para añadir otro.`,
        );
        return;
      }
      commit(resultado.items, notasRef.current);
      habilitarEscritura();
      mostrarAviso(
        "added",
        `Añadido a tu lista (${resultado.items.length}/${MAX_LISTA}) · posición ${resultado.items.length}`,
      );
    },
    [commit, guardarPrevio, habilitarEscritura, mostrarAviso],
  );

  const removeItem = useCallback(
    (clave: string) => {
      const actuales = itemsRef.current;
      if (!actuales.some((item) => item.clave === clave)) return;
      guardarPrevio();
      const siguientes = actuales.filter((item) => item.clave !== clave);
      commit(siguientes, depurarNotas(siguientes, notasRef.current));
      habilitarEscritura();
      mostrarAviso("removed", "Eliminado de tu lista", true);
    },
    [commit, guardarPrevio, habilitarEscritura, mostrarAviso],
  );

  const clear = useCallback(() => {
    if (itemsRef.current.length === 0) return;
    guardarPrevio();
    commit([], {});
    habilitarEscritura();
    mostrarAviso("cleared", "Lista vaciada", true);
  }, [commit, guardarPrevio, habilitarEscritura, mostrarAviso]);

  const undo = useCallback(() => {
    const previo = ultimoPrevioRef.current;
    if (!previo) return;
    ultimoPrevioRef.current = null;
    commit(previo.items, previo.notas);
    habilitarEscritura();
    mostrarAviso("undone", "Cambio deshecho");
  }, [commit, habilitarEscritura, mostrarAviso]);

  const moveItem = useCallback(
    (from: number, to: number) => {
      if (estadoRef.current === "incompatible") return;
      const siguientes = moverElemento(itemsRef.current, from, to);
      if (siguientes === itemsRef.current) return;
      commit(siguientes, notasRef.current);
      habilitarEscritura();
    },
    [commit, habilitarEscritura],
  );

  const setNota = useCallback(
    (claveNota: string, valor: number | null) => {
      if (estadoRef.current === "incompatible") return;
      const actuales = notasRef.current;
      const siguientes: Record<string, number> = { ...actuales };
      if (valor === null) {
        delete siguientes[claveNota];
      } else {
        const escala = getEscalaDeClaveNota(claveNota);
        if (escala === null || !Number.isFinite(valor) || valor < 0 || valor > escala) return;
        siguientes[claveNota] = Math.round(valor * 100) / 100;
      }
      commit(itemsRef.current, depurarNotas(itemsRef.current, siguientes));
      habilitarEscritura();
    },
    [commit, habilitarEscritura],
  );

  const fusionar = useCallback(
    (entrantes: PreferenciaItem[]): ResultadoFusionLista => {
      if (estadoRef.current === "incompatible") {
        return { anadidos: 0, duplicados: entrantes.length, noCaben: 0 };
      }
      const resultado = fusionarPreferencias(itemsRef.current, entrantes);
      if (resultado.anadidos > 0) guardarPrevio();
      commit(resultado.items, depurarNotas(resultado.items, notasRef.current));
      habilitarEscritura();
      const partes: string[] = [];
      if (resultado.anadidos > 0) {
        partes.push(
          resultado.anadidos === 1
            ? "Se añadió 1 elemento"
            : `Se añadieron ${resultado.anadidos} elementos`,
        );
      } else if (resultado.noCaben === 0) {
        partes.push("No se añadió ningún elemento nuevo");
      }
      if (resultado.duplicados > 0) {
        partes.push(
          `${resultado.duplicados} ya ${resultado.duplicados === 1 ? "estaba" : "estaban"} en tu lista`,
        );
      }
      if (resultado.noCaben > 0) {
        partes.push(
          resultado.noCaben === 1
            ? `1 no cupo (máximo ${MAX_LISTA})`
            : `${resultado.noCaben} no cupieron (máximo ${MAX_LISTA})`,
        );
      }
      mostrarAviso("imported", `${partes.join(" · ")}.`, resultado.anadidos > 0);
      return {
        anadidos: resultado.anadidos,
        duplicados: resultado.duplicados,
        noCaben: resultado.noCaben,
      };
    },
    [commit, guardarPrevio, habilitarEscritura, mostrarAviso],
  );

  const reemplazar = useCallback(
    (entrantes: PreferenciaItem[]) => {
      if (estadoRef.current === "incompatible") return;
      const resultado = fusionarPreferencias([], entrantes);
      guardarPrevio();
      commit(resultado.items, depurarNotas(resultado.items, notasRef.current));
      habilitarEscritura();
      mostrarAviso(
        "replaced",
        `Lista sustituida (${resultado.items.length}/${MAX_LISTA})`,
        true,
      );
    },
    [commit, guardarPrevio, habilitarEscritura, mostrarAviso],
  );

  const descartarEstadoCorrupto = useCallback(() => {
    if (estadoRef.current !== "corrupta") return;
    actualizarEstado("ok");
  }, [actualizarEstado]);

  const value = useMemo<ListaContextValue>(
    () => ({
      items,
      notas,
      hydrated,
      estadoAlmacenamiento,
      storageError,
      notice,
      isInList,
      isFull: items.length >= MAX_LISTA,
      addItem,
      removeItem,
      moveItem,
      clear,
      undo,
      setNota,
      fusionar,
      reemplazar,
      dismissNotice,
      descartarEstadoCorrupto,
    }),
    [
      items,
      notas,
      hydrated,
      estadoAlmacenamiento,
      storageError,
      notice,
      isInList,
      addItem,
      removeItem,
      moveItem,
      clear,
      undo,
      setNota,
      fusionar,
      reemplazar,
      dismissNotice,
      descartarEstadoCorrupto,
    ],
  );

  return <ListaContext.Provider value={value}>{children}</ListaContext.Provider>;
}

export function useLista(): ListaContextValue {
  const ctx = useContext(ListaContext);
  if (!ctx) throw new Error("useLista debe usarse dentro de ListaProvider");
  return ctx;
}
