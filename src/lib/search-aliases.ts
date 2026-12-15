import { ALIAS_CICLOS, ALIAS_GRADOS } from "@/data/alias-ciclos";
import { normalizarTexto } from "@/lib/texto";
import type { Grado } from "@/types/fp";

export interface AliasCicloResuelto {
  /** Sigla para mostrar («DAM»). */
  alias: string;
  /** Nombre corto oficial normalizado («desarrollo de aplicaciones multiplataforma»). */
  clave: string;
  nombreCorto: string;
  grado: Grado;
}

export interface AliasGradoResuelto {
  alias: string;
  grado: Grado;
  etiqueta: string;
}

export interface InterpretacionBusqueda {
  alias: string;
  etiqueta: string;
  tipo: "ciclo" | "grado";
}

export interface ConsultaAnalizada {
  /** Consulta normalizada completa (sin acentos, minúsculas, espacios colapsados). */
  q: string;
  /** Términos que deben aparecer en el documento (AND). No incluye los alias. */
  terminos: string[];
  aliasCiclos: AliasCicloResuelto[];
  aliasGrados: AliasGradoResuelto[];
  /** Grados que actúan como filtro estructurado (vacío si no hay siglas de nivel). */
  grados: Grado[];
  /** Explicación legible de cómo se ha interpretado la consulta. */
  interpretacion: InterpretacionBusqueda[];
  usaAlias: boolean;
}

interface DocumentoParaAlias {
  /** Texto normalizado donde buscar los términos libres. */
  texto: string;
  /** Título del ciclo normalizado (para comprobar el alias de ciclo). */
  tituloCiclo?: string;
  grado?: Grado;
}

const CONECTORES = new Set(["o", "y", "u"]);

const MAPA_CICLOS = new Map<string, AliasCicloResuelto>();
for (const def of ALIAS_CICLOS) {
  const resuelto: AliasCicloResuelto = {
    alias: def.alias,
    clave: normalizarTexto(def.nombreCorto),
    nombreCorto: def.nombreCorto,
    grado: def.grado,
  };
  for (const clave of def.claves) MAPA_CICLOS.set(clave, resuelto);
}

const MAPA_GRADOS = new Map<string, AliasGradoResuelto>();
for (const def of ALIAS_GRADOS) {
  const resuelto: AliasGradoResuelto = {
    alias: def.alias,
    grado: def.grado,
    etiqueta: def.etiqueta,
  };
  for (const clave of def.claves) MAPA_GRADOS.set(clave, resuelto);
}

const CLAVES_ALIAS = new Set<string>([...MAPA_CICLOS.keys(), ...MAPA_GRADOS.keys()]);

/**
 * Une secuencias de iniciales sueltas («D.A.W.» → normalizado «d a w» → «daw»)
 * solo cuando el resultado es una sigla conocida. Los conectores «o», «y», «u»
 * separan secuencias para permitir «D.A.W. o D.A.M.».
 */
function contraerIniciales(tokens: string[]): string[] {
  const salida: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    if (token.length === 1 && !CONECTORES.has(token)) {
      let j = i;
      while (j < tokens.length && tokens[j].length === 1 && !CONECTORES.has(tokens[j])) j += 1;
      const unido = tokens.slice(i, j).join("");
      if (CLAVES_ALIAS.has(unido)) salida.push(unido);
      else salida.push(...tokens.slice(i, j));
      i = j;
    } else {
      salida.push(token);
      i += 1;
    }
  }
  return salida;
}

/**
 * Normaliza y analiza la consulta: separa las siglas reconocidas (siempre por
 * token completo) de los términos libres. Las siglas de ciclo distintas se
 * combinan en OR (DAM/DAW); los términos libres se exigen todos (AND).
 */
export function analizarConsulta(consulta: string): ConsultaAnalizada {
  const q = normalizarTexto(consulta);
  const brutos = q ? q.split(" ") : [];
  const tokens = contraerIniciales(brutos);

  const aliasCiclos: AliasCicloResuelto[] = [];
  const aliasGrados: AliasGradoResuelto[] = [];
  const terminos: string[] = [];
  const vistosCiclo = new Set<string>();
  const vistosGrado = new Set<Grado>();

  for (const token of tokens) {
    const ciclo = MAPA_CICLOS.get(token);
    if (ciclo) {
      if (!vistosCiclo.has(ciclo.nombreCorto)) {
        vistosCiclo.add(ciclo.nombreCorto);
        aliasCiclos.push(ciclo);
      }
      continue;
    }
    const grado = MAPA_GRADOS.get(token);
    if (grado) {
      if (!vistosGrado.has(grado.grado)) {
        vistosGrado.add(grado.grado);
        aliasGrados.push(grado);
      }
      continue;
    }
    terminos.push(token);
  }

  const usaAlias = aliasCiclos.length > 0 || aliasGrados.length > 0;
  const terminosFinales = usaAlias ? terminos.filter((t) => !CONECTORES.has(t)) : terminos;

  const interpretacion: InterpretacionBusqueda[] = [
    ...aliasCiclos.map((c) => ({
      alias: c.alias,
      etiqueta: c.nombreCorto,
      tipo: "ciclo" as const,
    })),
    ...aliasGrados.map((g) => ({
      alias: g.alias,
      etiqueta: g.etiqueta,
      tipo: "grado" as const,
    })),
  ];

  return {
    q,
    terminos: terminosFinales,
    aliasCiclos,
    aliasGrados,
    grados: aliasGrados.map((g) => g.grado),
    interpretacion,
    usaAlias,
  };
}

/**
 * Comprueba si un documento (texto normalizado + título de ciclo + grado)
 * satisface la consulta analizada, con la misma semántica que el buscador
 * global. Sirve para los filtros locales de catálogo y comunidad.
 */
export function coincideDocumentoConAlias(
  analizada: ConsultaAnalizada,
  doc: DocumentoParaAlias,
): boolean {
  if (analizada.usaAlias) {
    if (analizada.aliasCiclos.length > 0) {
      const titulo = doc.tituloCiclo ?? "";
      if (!analizada.aliasCiclos.some((a) => titulo.includes(a.clave))) return false;
    }
    if (
      analizada.grados.length > 0 &&
      (!doc.grado || !analizada.grados.includes(doc.grado))
    ) {
      return false;
    }
  }
  return analizada.terminos.every((t) => doc.texto.includes(t));
}

/** Comprueba si un documento es del ciclo indicado por un alias resuelto. */
export function coincideAliasCiclo(
  tituloCicloNormalizado: string,
  alias: AliasCicloResuelto,
): boolean {
  return (
    tituloCicloNormalizado === alias.clave || tituloCicloNormalizado.includes(alias.clave)
  );
}
