import {
  FAMILIAS_PROFESIONALES,
  MODALIDADES,
  TURNOS,
} from "@/types/fp-base";
import type {
  ComparacionNota,
  DisponibilidadFiltros,
  FamiliaProfesional,
  FiltrosComunidad,
  Grado,
  MetricaMapa,
  Modalidad,
  OpcionesFiltro,
  RegistroAdmision,
  RegistroFP,
  ResumenComunidad,
  ResumenGrado,
  ResumenMetrica,
  RangoNotas,
  Turno,
} from "@/types/fp";
import { GRADO_ORDEN, type SortDir, type SortKey } from "@/lib/constants";
import { ETIQUETAS_COMPARACION } from "@/lib/copy";
import { formatNota, formatDiferencia } from "@/lib/format";
import { analizarConsulta, coincideDocumentoConAlias } from "@/lib/search-aliases";
import { normalizarTexto } from "@/lib/texto";

export { normalizarTexto } from "@/lib/texto";

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

function fnv1a(texto: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < texto.length; i += 1) {
    hash ^= texto.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Clave funcional de una fila de admisión. Dos filas con la misma clave son
 * duplicados de la misma oferta/vía/adjudicación.
 */
export function getClaveUnicaRegistro(registro: RegistroAdmision): string {
  const { comunidadId, centro, ciclo, admision } = registro;
  return [
    comunidadId,
    centro.codigoCentro,
    ciclo.codigoCiclo,
    ciclo.modalidad,
    ciclo.turno,
    admision.curso,
    admision.adjudicacion,
    admision.viaAcceso,
  ]
    .map((parte) => normalizarTexto(parte))
    .join("|");
}

export function buildRegistroId(registro: RegistroAdmision): string {
  return `r-${fnv1a(getClaveUnicaRegistro(registro))}`;
}

/** Convierte las filas crudas del dataset en registros de interfaz. */
export function prepararRegistros(
  registros: RegistroAdmision[],
  isSampleData: boolean,
): RegistroFP[] {
  return registros.map((registro) => ({
    ...registro,
    id: buildRegistroId(registro),
    isSampleData,
  }));
}

/** Rango de notas de corte. Normaliza solo si conviven escalas distintas. */
export function getRangoNotas(registros: RegistroAdmision[]): RangoNotas | null {
  const validos = registros.filter(
    (r) => r.admision.estado === "con_corte" && r.admision.notaCorte !== null,
  );
  if (validos.length === 0) return null;

  const escalas = [...new Set(validos.map((r) => r.admision.escalaMaxima))];
  const redondear = (n: number) => Math.round(n * 100) / 100;

  if (escalas.length === 1) {
    const notas = validos.map((r) => r.admision.notaCorte as number);
    return {
      min: redondear(Math.min(...notas)),
      max: redondear(Math.max(...notas)),
      escalaMaxima: escalas[0] ?? 10,
      normalizado: false,
    };
  }

  const normalizadas = validos.map((r) => ((r.admision.notaCorte as number) * 10) / r.admision.escalaMaxima);
  return {
    min: redondear(Math.min(...normalizadas)),
    max: redondear(Math.max(...normalizadas)),
    escalaMaxima: 10,
    normalizado: true,
  };
}

function resumirGrado(registros: RegistroAdmision[]): ResumenGrado {
  return {
    ciclos: new Set(registros.map((r) => r.ciclo.codigoCiclo)).size,
    registros: registros.length,
    centros: new Set(registros.map((r) => r.centro.codigoCentro)).size,
    rango: getRangoNotas(registros),
  };
}

export function getMetricaResumen(
  resumen: Pick<ResumenComunidad, "totalCiclos" | "totalRegistros" | "totalCentros" | "rangoGeneral" | "porGrado">,
  metrica: MetricaMapa,
): ResumenMetrica {
  if (metrica === "todos") {
    return {
      ciclos: resumen.totalCiclos,
      registros: resumen.totalRegistros,
      centros: resumen.totalCentros,
      rango: resumen.rangoGeneral,
    };
  }
  const grado = resumen.porGrado[metrica];
  return {
    ciclos: grado.ciclos,
    registros: grado.registros,
    centros: grado.centros,
    rango: grado.rango,
  };
}

export function getResumenGrado(
  registros: RegistroFP[],
  grado: Grado,
): ResumenGrado {
  return resumirGrado(registros.filter((r) => r.ciclo.grado === grado));
}

/** Vías de acceso o cupo disponibles para un grado concreto. */
export function getViasParaGrado(
  opciones: Pick<OpcionesFiltro, "viasPorGrado" | "viasAcceso">,
  grado: Grado | null | undefined,
): string[] {
  if (grado && opciones.viasPorGrado?.[grado]) return opciones.viasPorGrado[grado] ?? [];
  return opciones.viasAcceso;
}

/**
 * Compara la nota del usuario con el último corte publicado de un registro.
 * El resultado es orientativo: no predice la admisión del próximo curso.
 * - Verde: supera el último corte en 0,5 puntos o más (escala del registro).
 * - Ámbar: diferencia menor de 0,5 puntos, por arriba o por debajo (±0,5).
 * - Rojo: queda más de 0,5 puntos por debajo del último corte.
 * - No comparable: el registro usa otra escala; no se convierte linealmente
 *   porque los baremos autonómicos añaden méritos o multiplican la nota.
 */
export function compararNotaConUsuario(
  registro: Pick<RegistroFP, "admision">,
  notaUsuario: number,
  escalaUsuario: number,
  activo: boolean,
): ComparacionNota {
  if (!activo) {
    return {
      estado: "inactivo",
      diferencia: null,
      etiqueta: "—",
      detalle: "Activa «Mi nota» para comparar tu nota con el último corte publicado",
      escalaConvertida: false,
      notaEnEscala: null,
    };
  }

  const { estado, notaCorte, escalaMaxima } = registro.admision;
  if (estado !== "con_corte" || notaCorte === null) {
    const etiquetas: Record<typeof estado, { etiqueta: string; detalle: string }> = {
      con_corte: { etiqueta: "Con último corte publicado", detalle: "" },
      sin_corte_vacantes: {
        etiqueta: "Plazas vacantes",
        detalle: "Sin corte publicado: hubo plazas vacantes en esta vía en el curso de referencia",
      },
      por_prioridad: {
        etiqueta: "Por prioridad",
        detalle: "Admisión por prioridad: sin nota numérica de corte publicada en esta vía",
      },
      sin_datos_publicados: {
        etiqueta: "Sin datos publicados",
        detalle:
          "La administración no publicó un corte para esta vía en el curso de referencia",
      },
    };
    return {
      estado: "sin_corte",
      diferencia: null,
      ...etiquetas[estado],
      escalaConvertida: false,
      notaEnEscala: null,
    };
  }

  if (escalaUsuario !== escalaMaxima) {
    return {
      estado: "no_comparable",
      diferencia: null,
      etiqueta: "Otra escala",
      detalle: `Este registro usa una escala sobre ${escalaMaxima}; no se compara con tu nota sobre ${escalaUsuario}`,
      escalaConvertida: false,
      notaEnEscala: null,
    };
  }

  const escalaConvertida = false;
  const notaEnEscalaRedondeada: number | null = null;
  const diferencia = Math.round((notaUsuario - notaCorte) * 100) / 100;

  if (diferencia >= 0.5) {
    return {
      estado: "verde",
      diferencia,
      etiqueta: ETIQUETAS_COMPARACION.verde,
      detalle: `Tu nota supera el último corte publicado: ${formatDiferencia(diferencia)} en la escala del registro`,
      escalaConvertida,
      notaEnEscala: notaEnEscalaRedondeada,
    };
  }
  if (diferencia >= -0.5) {
    let detalle: string;
    if (diferencia === 0) {
      detalle =
        "Tu nota coincide con el último corte publicado (0,00; margen menor de 0,5 en la escala del registro)";
    } else if (diferencia > 0) {
      detalle = `Tu nota está ${formatNota(diferencia)} por encima del último corte publicado (margen menor de 0,5 en la escala del registro)`;
    } else {
      detalle = `Tu nota está ${formatNota(Math.abs(diferencia))} por debajo del último corte publicado (margen menor de 0,5 en la escala del registro)`;
    }
    return {
      estado: "ambar",
      diferencia,
      etiqueta: ETIQUETAS_COMPARACION.ambar,
      detalle,
      escalaConvertida,
      notaEnEscala: notaEnEscalaRedondeada,
    };
  }
  return {
    estado: "rojo",
    diferencia,
    etiqueta: ETIQUETAS_COMPARACION.rojo,
    detalle: `Tu nota queda ${formatNota(Math.abs(diferencia))} por debajo del último corte publicado (escala del registro)`,
    escalaConvertida,
    notaEnEscala: notaEnEscalaRedondeada,
  };
}

export function getOpcionesFiltro(registros: RegistroFP[]): OpcionesFiltro {
  const provincias = new Set<string>();
  const localidadesPorProvincia: Record<string, Set<string>> = {};
  const familias = new Set<string>();
  const viasAcceso = new Set<string>();
  const viasPorGradoSets = new Map<Grado, Set<string>>();
  const modalidades = new Set<Modalidad>();
  const turnos = new Set<Turno>();
  const grados = new Set<Grado>();
  const cursos = new Set<string>();
  const adjudicaciones = new Set<string>();
  const conteoEscalas = new Map<number, number>();
  const conteoEscalasPorGrado = new Map<Grado, Map<number, number>>();

  for (const r of registros) {
    provincias.add(r.provincia);
    (localidadesPorProvincia[r.provincia] ??= new Set()).add(r.localidad);
    familias.add(r.ciclo.familiaProfesional);
    viasAcceso.add(r.admision.viaAcceso);
    const viasGrado = viasPorGradoSets.get(r.ciclo.grado) ?? new Set<string>();
    viasGrado.add(r.admision.viaAcceso);
    viasPorGradoSets.set(r.ciclo.grado, viasGrado);
    modalidades.add(r.ciclo.modalidad);
    turnos.add(r.ciclo.turno);
    grados.add(r.ciclo.grado);
    cursos.add(r.admision.curso);
    adjudicaciones.add(r.admision.adjudicacion);
    conteoEscalas.set(
      r.admision.escalaMaxima,
      (conteoEscalas.get(r.admision.escalaMaxima) ?? 0) + 1,
    );
    const porGrado = conteoEscalasPorGrado.get(r.ciclo.grado) ?? new Map<number, number>();
    porGrado.set(r.admision.escalaMaxima, (porGrado.get(r.admision.escalaMaxima) ?? 0) + 1);
    conteoEscalasPorGrado.set(r.ciclo.grado, porGrado);
  }

  const escalaMasFrecuente = (conteo: Map<number, number> | undefined): number | undefined =>
    [...(conteo?.entries() ?? [])].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0];

  const escalaPredominante = escalaMasFrecuente(conteoEscalas) ?? 10;
  const escalasPorGrado: Partial<Record<Grado, number>> = {};
  for (const [grado, conteo] of conteoEscalasPorGrado) {
    const escala = escalaMasFrecuente(conteo);
    if (escala !== undefined) escalasPorGrado[grado] = escala;
  }

  const localidadesOrdenadas: Record<string, string[]> = {};
  for (const provincia of provincias) {
    localidadesOrdenadas[provincia] = [...(localidadesPorProvincia[provincia] ?? [])].sort(
      collator.compare,
    );
  }

  const viasPorGrado: Partial<Record<Grado, string[]>> = {};
  for (const [grado, set] of viasPorGradoSets) {
    viasPorGrado[grado] = [...set].sort(collator.compare);
  }

  return {
    provincias: [...provincias].sort(collator.compare),
    localidadesPorProvincia: localidadesOrdenadas,
    familias: FAMILIAS_PROFESIONALES.filter((f) => familias.has(f)),
    viasAcceso: [...viasAcceso].sort(collator.compare),
    viasPorGrado,
    modalidades: MODALIDADES.filter((m) => modalidades.has(m)),
    turnos: TURNOS.filter((t) => turnos.has(t)),
    grados: GRADO_ORDEN.filter((g) => grados.has(g)),
    escalaPredominante,
    escalasPorGrado,
    cursos: [...cursos].sort().reverse(),
    adjudicaciones: [...adjudicaciones].sort((a, b) => ordenAdjudicacion(a) - ordenAdjudicacion(b)),
  };
}

/**
 * Escala que debe usar el slider «Mi nota». Si hay un grado seleccionado se
 * usa la escala propia de ese grado (Castilla y León, Cataluña o La Rioja
 * mezclan escalas entre Grado Medio y Grado Superior).
 */
export function getEscalaParaGrado(
  opciones: Pick<OpcionesFiltro, "escalaPredominante" | "escalasPorGrado">,
  grado: Grado | null | undefined,
): number {
  return (grado ? opciones.escalasPorGrado[grado] : undefined) ?? opciones.escalaPredominante;
}

export const FILTROS_VACIOS: FiltrosComunidad = {
  q: "",
  grado: null,
  familia: null,
  provincia: null,
  localidad: null,
  viaAcceso: null,
  modalidad: null,
  turno: null,
};

function textoBusqueda(registro: RegistroFP): string {
  return normalizarTexto(
    [
      registro.ciclo.nombre,
      registro.ciclo.codigoCiclo,
      registro.ciclo.familiaProfesional,
      registro.centro.nombre,
      registro.centro.codigoCentro,
      registro.localidad,
      registro.provincia,
      registro.admision.viaAcceso,
    ].join(" "),
  );
}

/** Búsqueda y filtros combinables (AND). La consulta exige que aparezcan todos los términos. */
export function aplicarFiltros(
  registros: RegistroFP[],
  filtros: FiltrosComunidad,
): RegistroFP[] {
  const analizada = analizarConsulta(filtros.q);
  const filtrarTexto = analizada.usaAlias || analizada.terminos.length > 0;

  return registros.filter((r) => {
    if (filtros.grado && r.ciclo.grado !== filtros.grado) return false;
    if (filtros.familia && r.ciclo.familiaProfesional !== filtros.familia) return false;
    if (filtros.provincia && r.provincia !== filtros.provincia) return false;
    if (filtros.localidad && r.localidad !== filtros.localidad) return false;
    if (filtros.viaAcceso && r.admision.viaAcceso !== filtros.viaAcceso) return false;
    if (filtros.modalidad && r.ciclo.modalidad !== filtros.modalidad) return false;
    if (filtros.turno && r.ciclo.turno !== filtros.turno) return false;

    if (filtrarTexto) {
      const texto = textoBusqueda(r);
      const tituloCiclo = analizada.usaAlias ? normalizarTexto(r.ciclo.nombre) : undefined;
      return coincideDocumentoConAlias(analizada, {
        texto,
        tituloCiclo,
        grado: r.ciclo.grado,
      });
    }
    return true;
  });
}

/**
 * Calcula qué valores de cada filtro seguirían dando al menos un resultado.
 * Para cada dimensión se ignora el filtro de esa misma dimensión (y para
 * provincia también la localidad, porque al cambiarla se reinicia). Así una
 * opción que llevaría a 0 resultados puede mostrarse desactivada en lugar de
 * dejar que la persona la elija y se quede con una lista vacía.
 */
export function getDisponibilidadFiltros(
  registros: RegistroFP[],
  filtros: FiltrosComunidad,
): DisponibilidadFiltros {
  const grados = new Set<Grado>();
  const familias = new Set<FamiliaProfesional>();
  const provincias = new Set<string>();
  const localidades = new Set<string>();
  const viasAcceso = new Set<string>();
  const modalidades = new Set<Modalidad>();
  const turnos = new Set<Turno>();

  const analizada = analizarConsulta(filtros.q);
  const filtrarTexto = analizada.usaAlias || analizada.terminos.length > 0;

  type Omitir =
    | "grado"
    | "familia"
    | "provincia"
    | "localidad"
    | "viaAcceso"
    | "modalidad"
    | "turno"
    | "ubicacion";

  for (const r of registros) {
    if (filtrarTexto) {
      const texto = textoBusqueda(r);
      const tituloCiclo = analizada.usaAlias ? normalizarTexto(r.ciclo.nombre) : undefined;
      if (
        !coincideDocumentoConAlias(analizada, {
          texto,
          tituloCiclo,
          grado: r.ciclo.grado,
        })
      ) {
        continue;
      }
    }

    const pasa = (omitir: Omitir): boolean => {
      if (omitir !== "grado" && filtros.grado && r.ciclo.grado !== filtros.grado) return false;
      if (omitir !== "familia" && filtros.familia && r.ciclo.familiaProfesional !== filtros.familia)
        return false;
      if (
        omitir !== "provincia" &&
        omitir !== "ubicacion" &&
        filtros.provincia &&
        r.provincia !== filtros.provincia
      )
        return false;
      if (
        omitir !== "localidad" &&
        omitir !== "ubicacion" &&
        filtros.localidad &&
        r.localidad !== filtros.localidad
      )
        return false;
      if (omitir !== "viaAcceso" && filtros.viaAcceso && r.admision.viaAcceso !== filtros.viaAcceso)
        return false;
      if (omitir !== "modalidad" && filtros.modalidad && r.ciclo.modalidad !== filtros.modalidad)
        return false;
      if (omitir !== "turno" && filtros.turno && r.ciclo.turno !== filtros.turno) return false;
      return true;
    };

    if (pasa("grado")) grados.add(r.ciclo.grado);
    if (pasa("familia")) familias.add(r.ciclo.familiaProfesional);
    if (pasa("ubicacion")) provincias.add(r.provincia);
    if (pasa("localidad")) localidades.add(r.localidad);
    if (pasa("viaAcceso")) viasAcceso.add(r.admision.viaAcceso);
    if (pasa("modalidad")) modalidades.add(r.ciclo.modalidad);
    if (pasa("turno")) turnos.add(r.ciclo.turno);
  }

  return { grados, familias, provincias, localidades, viasAcceso, modalidades, turnos };
}

export function contarFiltrosActivos(filtros: FiltrosComunidad): number {
  return [
    filtros.q.trim(),
    filtros.grado,
    filtros.familia,
    filtros.provincia,
    filtros.localidad,
    filtros.viaAcceso,
    filtros.modalidad,
    filtros.turno,
  ].filter(Boolean).length;
}

export function ordenAdjudicacion(adjudicacion: string): number {
  const n = normalizarTexto(adjudicacion);
  if (n.startsWith("1")) return 1;
  if (n.startsWith("2")) return 2;
  if (n.startsWith("3")) return 3;
  if (n.includes("definitiva") || n.includes("final")) return 9;
  return 5;
}

/** Nota normalizada a base 10 para ordenar aunque convivan escalas. */
function notaComparable(registro: RegistroFP): number | null {
  const { estado, notaCorte, escalaMaxima } = registro.admision;
  if (estado !== "con_corte" || notaCorte === null) return null;
  return (notaCorte * 10) / escalaMaxima;
}

/** Ordena dejando SIEMPRE las filas sin nota numérica al final. */
export function ordenarRegistros(
  registros: RegistroFP[],
  sortKey: SortKey,
  dir: SortDir,
): RegistroFP[] {
  const signo = dir === "asc" ? 1 : -1;
  const copia = [...registros];

  copia.sort((a, b) => {
    if (sortKey === "nota") {
      const na = notaComparable(a);
      const nb = notaComparable(b);
      if (na === null && nb === null) return collator.compare(a.ciclo.nombre, b.ciclo.nombre);
      if (na === null) return 1;
      if (nb === null) return -1;
      if (na !== nb) return (na - nb) * signo;
      return (
        collator.compare(a.ciclo.nombre, b.ciclo.nombre) ||
        collator.compare(a.centro.nombre, b.centro.nombre)
      );
    }

    let resultado = 0;
    if (sortKey === "centro") {
      resultado =
        collator.compare(a.centro.nombre, b.centro.nombre) ||
        collator.compare(a.localidad, b.localidad);
    } else if (sortKey === "ciclo") {
      resultado =
        collator.compare(a.ciclo.nombre, b.ciclo.nombre) ||
        collator.compare(a.centro.nombre, b.centro.nombre);
    } else {
      resultado =
        collator.compare(a.provincia, b.provincia) ||
        collator.compare(a.localidad, b.localidad) ||
        collator.compare(a.centro.nombre, b.centro.nombre);
    }
    return resultado * signo || collator.compare(a.ciclo.nombre, b.ciclo.nombre);
  });

  return copia;
}

/** Todas las filas de la misma oferta (centro + ciclo + curso) para el desglose por vías. */
export function getFilasMismaOferta(
  registros: RegistroFP[],
  seleccionado: RegistroFP,
): RegistroFP[] {
  return registros
    .filter(
      (r) =>
        r.centro.codigoCentro === seleccionado.centro.codigoCentro &&
        r.ciclo.codigoCiclo === seleccionado.ciclo.codigoCiclo &&
        r.ciclo.modalidad === seleccionado.ciclo.modalidad &&
        r.ciclo.turno === seleccionado.ciclo.turno &&
        r.admision.curso === seleccionado.admision.curso,
    )
    .sort(
      (a, b) =>
        ordenAdjudicacion(a.admision.adjudicacion) - ordenAdjudicacion(b.admision.adjudicacion) ||
        collator.compare(a.admision.viaAcceso, b.admision.viaAcceso) ||
        collator.compare(a.ciclo.modalidad, b.ciclo.modalidad),
    );
}

/** Variación entre las dos últimas notas numéricas del histórico. */
export function getTendencia(
  historico: { curso: string; notaCorte: number | null }[] | undefined,
): { delta: number; ultimo: number; anterior: number } | null {
  const puntos = (historico ?? []).filter(
    (p): p is { curso: string; notaCorte: number } => p.notaCorte !== null,
  );
  if (puntos.length < 2) return null;
  const ultimo = puntos[puntos.length - 1]!;
  const anterior = puntos[puntos.length - 2]!;
  return {
    delta: Math.round((ultimo.notaCorte - anterior.notaCorte) * 100) / 100,
    ultimo: ultimo.notaCorte,
    anterior: anterior.notaCorte,
  };
}

/** Agrupa notas medias? No: devuelve el grado con más registros para la cabecera. */
export function gradoPrincipal(registros: RegistroFP[]): Grado | null {
  const conteo = new Map<Grado, number>();
  for (const r of registros) {
    conteo.set(r.ciclo.grado, (conteo.get(r.ciclo.grado) ?? 0) + 1);
  }
  const mejor = [...conteo.entries()].sort(
    (a, b) => b[1] - a[1] || GRADO_ORDEN.indexOf(a[0]) - GRADO_ORDEN.indexOf(b[0]),
  )[0];
  return mejor?.[0] ?? null;
}
