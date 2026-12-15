import {
  ESTADOS_ADMISION,
  FAMILIAS_PROFESIONALES,
  GRADOS,
  MODALIDADES,
  TITULARIDADES,
  TURNOS,
} from "@/types/fp-base";
import { buildRegistroId, getClaveUnicaRegistro } from "@/lib/fp-utils";
import type {
  Centro,
  Ciclo,
  ComunidadId,
  EstadoAdmision,
  Fuente,
  HistoricoItem,
  RegistroAdmision,
  RegistroFP,
} from "@/types/fp";

/**
 * Formato columnar y con diccionarios para enviar los registros de una
 * comunidad del servidor al cliente. Evita repetir nombres, provincias,
 * localidades, cursos, adjudicaciones, vías y estados en miles de filas.
 */
export type CentroCompacto = [
  codigoCentro: string,
  nombre: string,
  titularidadIdx: number,
  provinciaIdx: number,
  localidadIdx: number,
  coordenadas: [number, number] | null,
  web: string | null,
];

export type CicloCompacto = [
  codigoCiclo: string,
  nombre: string,
  gradoIdx: number,
  familiaIdx: number,
  modalidadIdx: number,
  turnoIdx: number,
  webCiclo: string | null,
];

export type FilaCompacta = [
  centroIdx: number,
  cicloIdx: number,
  fuenteIdx: number,
  cursoIdx: number,
  adjudicacionIdx: number,
  viaIdx: number,
  notaCorte: number | null,
  escalaMaxima: number,
  estadoIdx: number,
  historico?: HistoricoItem[],
];

export interface PayloadComunidad {
  v: 2;
  centros: CentroCompacto[];
  ciclos: CicloCompacto[];
  fuentes: Fuente[];
  provincias: string[];
  localidades: string[];
  cursos: string[];
  adjudicaciones: string[];
  vias: string[];
  filas: FilaCompacta[];
}

function claveFuente(fuente: Fuente): string {
  return `${fuente.nombre}|${fuente.url}|${fuente.fechaActualizacion}`;
}

function indiceDe(mapa: Map<string, number>, lista: string[], valor: string): number {
  let indice = mapa.get(valor);
  if (indice === undefined) {
    indice = lista.length;
    lista.push(valor);
    mapa.set(valor, indice);
  }
  return indice;
}

/** Servidor → cliente. Diccionarios + filas por índices. */
export function comprimirRegistros(registros: RegistroFP[]): PayloadComunidad {
  const centros: CentroCompacto[] = [];
  const ciclos: CicloCompacto[] = [];
  const fuentes: Fuente[] = [];
  const provincias: string[] = [];
  const localidades: string[] = [];
  const cursos: string[] = [];
  const adjudicaciones: string[] = [];
  const vias: string[] = [];

  const centroIdx = new Map<string, number>();
  const cicloIdx = new Map<string, number>();
  const fuenteIdx = new Map<string, number>();
  const provinciaIdx = new Map<string, number>();
  const localidadIdx = new Map<string, number>();
  const cursoIdx = new Map<string, number>();
  const adjudicacionIdx = new Map<string, number>();
  const viaIdx = new Map<string, number>();
  const filas: FilaCompacta[] = [];

  for (const r of registros) {
    const iP = indiceDe(provinciaIdx, provincias, r.provincia);
    const iL = indiceDe(localidadIdx, localidades, r.localidad);
    const iT = TITULARIDADES.indexOf(r.centro.titularidad);
    const kc = `${r.centro.codigoCentro}|${iP}|${iL}|${r.centro.nombre}|${iT}|${r.centro.coordenadas?.join(",") ?? ""}|${r.centro.web ?? ""}`;
    let ic = centroIdx.get(kc);
    if (ic === undefined) {
      ic = centros.length;
      centros.push([
        r.centro.codigoCentro,
        r.centro.nombre,
        iT,
        iP,
        iL,
        r.centro.coordenadas ?? null,
        r.centro.web ?? null,
      ]);
      centroIdx.set(kc, ic);
    }

    const iG = GRADOS.indexOf(r.ciclo.grado);
    const iF = FAMILIAS_PROFESIONALES.indexOf(r.ciclo.familiaProfesional);
    const iM = MODALIDADES.indexOf(r.ciclo.modalidad);
    const iTu = TURNOS.indexOf(r.ciclo.turno);
    const kk = `${r.ciclo.codigoCiclo}|${r.ciclo.nombre}|${iG}|${iF}|${iM}|${iTu}|${r.ciclo.webCiclo ?? ""}`;
    let ik = cicloIdx.get(kk);
    if (ik === undefined) {
      ik = ciclos.length;
      ciclos.push([
        r.ciclo.codigoCiclo,
        r.ciclo.nombre,
        iG,
        iF,
        iM,
        iTu,
        r.ciclo.webCiclo ?? null,
      ]);
      cicloIdx.set(kk, ik);
    }

    const kf = claveFuente(r.admision.fuente);
    let iff = fuenteIdx.get(kf);
    if (iff === undefined) {
      iff = fuentes.length;
      fuentes.push(r.admision.fuente);
      fuenteIdx.set(kf, iff);
    }

    const fila: FilaCompacta = [
      ic,
      ik,
      iff,
      indiceDe(cursoIdx, cursos, r.admision.curso),
      indiceDe(adjudicacionIdx, adjudicaciones, r.admision.adjudicacion),
      indiceDe(viaIdx, vias, r.admision.viaAcceso),
      r.admision.notaCorte,
      r.admision.escalaMaxima,
      ESTADOS_ADMISION.indexOf(r.admision.estado),
    ];
    if (r.admision.historico && r.admision.historico.length > 0) {
      fila.push(r.admision.historico);
    }
    filas.push(fila);
  }

  return {
    v: 2,
    centros,
    ciclos,
    fuentes,
    provincias,
    localidades,
    cursos,
    adjudicaciones,
    vias,
    filas,
  };
}

/** Cliente: reconstruye los registros completos con su id estable. */
export function descomprimirRegistros(
  payload: PayloadComunidad,
  comunidadId: ComunidadId,
  isSampleData: boolean,
): RegistroFP[] {
  return payload.filas.map((fila) => {
    const [
      ic,
      ik,
      iff,
      iCurso,
      iAdjudicacion,
      iVia,
      notaCorte,
      escalaMaxima,
      iEstado,
      historico,
    ] = fila;

    const centroCompacto = payload.centros[ic];
    const cicloCompacto = payload.ciclos[ik];
    const fuente = payload.fuentes[iff];
    const provincia = payload.provincias[centroCompacto?.[3] ?? -1];
    const localidad = payload.localidades[centroCompacto?.[4] ?? -1];
    const curso = payload.cursos[iCurso];
    const adjudicacion = payload.adjudicaciones[iAdjudicacion];
    const viaAcceso = payload.vias[iVia];
    const estado: EstadoAdmision | undefined = ESTADOS_ADMISION[iEstado];
    const grado = GRADOS[cicloCompacto?.[2] ?? -1];
    const familia = FAMILIAS_PROFESIONALES[cicloCompacto?.[3] ?? -1];
    const modalidad = MODALIDADES[cicloCompacto?.[4] ?? -1];
    const turno = TURNOS[cicloCompacto?.[5] ?? -1];
    const titularidad = TITULARIDADES[centroCompacto?.[2] ?? -1];

    if (
      !centroCompacto ||
      !cicloCompacto ||
      !fuente ||
      provincia === undefined ||
      localidad === undefined ||
      curso === undefined ||
      adjudicacion === undefined ||
      viaAcceso === undefined ||
      estado === undefined ||
      grado === undefined ||
      familia === undefined ||
      modalidad === undefined ||
      turno === undefined ||
      titularidad === undefined
    ) {
      throw new Error("Payload de comunidad incoherente");
    }

    const centro: Centro = {
      codigoCentro: centroCompacto[0],
      nombre: centroCompacto[1],
      titularidad,
      ...(centroCompacto[5] ? { coordenadas: centroCompacto[5] } : {}),
      ...(centroCompacto[6] ? { web: centroCompacto[6] } : {}),
    };
    const ciclo: Ciclo = {
      codigoCiclo: cicloCompacto[0],
      nombre: cicloCompacto[1],
      grado,
      familiaProfesional: familia,
      modalidad,
      turno,
      ...(cicloCompacto[6] ? { webCiclo: cicloCompacto[6] } : {}),
    };
    const admision: RegistroAdmision["admision"] = {
      curso,
      adjudicacion,
      viaAcceso,
      notaCorte,
      escalaMaxima,
      estado,
      ...(historico ? { historico } : {}),
      fuente,
    };
    const registro: RegistroAdmision = {
      comunidadId,
      provincia,
      localidad,
      centro,
      ciclo,
      admision,
    };
    return {
      ...registro,
      id: buildRegistroId(registro),
      isSampleData,
    };
  });
}

/** Utilidad de depuración: comprueba que la compresión conserva las claves. */
export function clavesUnicasDeRegistros(registros: RegistroAdmision[]): Set<string> {
  return new Set(registros.map((r) => getClaveUnicaRegistro(r)));
}
