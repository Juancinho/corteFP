import {
  buildRegistroId,
  getClaveUnicaRegistro,
} from "@/lib/fp-utils";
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
 * Formato compacto para enviar los registros de una comunidad del servidor al
 * cliente. Evita repetir nombres de centro, ciclo y fuente en cada fila.
 */
export interface CentroCompacto extends Centro {
  localidad: string;
  provincia: string;
}

export type FilaCompacta = [
  centro: number,
  ciclo: number,
  fuente: number,
  curso: string,
  adjudicacion: string,
  viaAcceso: string,
  notaCorte: number | null,
  escalaMaxima: number,
  estado: EstadoAdmision,
  historico?: HistoricoItem[],
];

export interface PayloadComunidad {
  centros: CentroCompacto[];
  ciclos: Ciclo[];
  fuentes: Fuente[];
  filas: FilaCompacta[];
}

function claveFuente(fuente: Fuente): string {
  return `${fuente.nombre}|${fuente.url}|${fuente.fechaActualizacion}`;
}

function claveCentro(centro: CentroCompacto): string {
  return [
    centro.codigoCentro,
    centro.nombre,
    centro.titularidad,
    centro.provincia,
    centro.localidad,
    centro.coordenadas?.join(",") ?? "",
  ].join("|");
}

function claveCiclo(ciclo: Ciclo): string {
  return [
    ciclo.codigoCiclo,
    ciclo.nombre,
    ciclo.grado,
    ciclo.familiaProfesional,
    ciclo.modalidad,
    ciclo.turno,
  ].join("|");
}

/** Servidor → cliente. Deduplica centros, ciclos y fuentes por índice. */
export function comprimirRegistros(registros: RegistroFP[]): PayloadComunidad {
  const centros: CentroCompacto[] = [];
  const ciclos: Ciclo[] = [];
  const fuentes: Fuente[] = [];
  const centroIdx = new Map<string, number>();
  const cicloIdx = new Map<string, number>();
  const fuenteIdx = new Map<string, number>();
  const filas: FilaCompacta[] = [];

  for (const r of registros) {
    const centroCompacto: CentroCompacto = {
      nombre: r.centro.nombre,
      codigoCentro: r.centro.codigoCentro,
      titularidad: r.centro.titularidad,
      ...(r.centro.coordenadas ? { coordenadas: r.centro.coordenadas } : {}),
      localidad: r.localidad,
      provincia: r.provincia,
    };
    const kc = claveCentro(centroCompacto);
    let ic = centroIdx.get(kc);
    if (ic === undefined) {
      ic = centros.length;
      centros.push(centroCompacto);
      centroIdx.set(kc, ic);
    }

    const cc = claveCiclo(r.ciclo);
    let ik = cicloIdx.get(cc);
    if (ik === undefined) {
      ik = ciclos.length;
      ciclos.push(r.ciclo);
      cicloIdx.set(cc, ik);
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
      r.admision.curso,
      r.admision.adjudicacion,
      r.admision.viaAcceso,
      r.admision.notaCorte,
      r.admision.escalaMaxima,
      r.admision.estado,
    ];
    if (r.admision.historico && r.admision.historico.length > 0) {
      fila.push(r.admision.historico);
    }
    filas.push(fila);
  }

  return { centros, ciclos, fuentes, filas };
}

/** Cliente: reconstruye los registros completos con su id estable. */
export function descomprimirRegistros(
  payload: PayloadComunidad,
  comunidadId: ComunidadId,
  isSampleData: boolean,
): RegistroFP[] {
  return payload.filas.map((fila) => {
    const [ic, ik, iff, curso, adjudicacion, viaAcceso, notaCorte, escalaMaxima, estado, historico] =
      fila;
    const centroCompacto = payload.centros[ic];
    const ciclo = payload.ciclos[ik];
    const fuente = payload.fuentes[iff];
    if (!centroCompacto || !ciclo || !fuente) {
      throw new Error("Payload de comunidad incoherente");
    }
    const { localidad, provincia, ...centro } = centroCompacto;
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
