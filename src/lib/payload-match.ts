import {
  ESTADOS_ADMISION,
  FAMILIAS_PROFESIONALES,
  GRADOS,
  MODALIDADES,
  TITULARIDADES,
  TURNOS,
} from "@/types/fp-base";
import type { ComunidadId, EstadoAdmision, RegistroFP } from "@/types/fp";
import type { FilaMatch, PayloadMatch, RegistroMatch } from "@/types/match";

/**
 * Índice compacto para «¿Dónde me da la nota?»: mismo espíritu columnar que
 * `payload.ts`, pero solo con los campos necesarios para calcular y listar
 * coincidencias (sin coordenadas, webs, fuentes ni histórico). Se calcula en
 * servidor una vez por proceso y se envía a la página estática.
 */
export function comprimirMatch(registros: RegistroFP[]): PayloadMatch {
  const comunidades: ComunidadId[] = [];
  const comunidadIdx = new Map<ComunidadId, number>();
  const grupos: PayloadMatch["grupos"] = [];
  const grupoIdx = new Map<string, number>();
  const centros: PayloadMatch["centros"] = [];
  const centroIdx = new Map<string, number>();
  const vias: string[] = [];
  const viaIdx = new Map<string, number>();
  const cursos: string[] = [];
  const cursoIdx = new Map<string, number>();
  const adjudicaciones: string[] = [];
  const adjudicacionIdx = new Map<string, number>();
  const filas: FilaMatch[] = [];

  const indice = (mapa: Map<string, number>, lista: string[], valor: string): number => {
    let i = mapa.get(valor);
    if (i === undefined) {
      i = lista.length;
      lista.push(valor);
      mapa.set(valor, i);
    }
    return i;
  };

  for (const r of registros) {
    let ic = comunidadIdx.get(r.comunidadId);
    if (ic === undefined) {
      ic = comunidades.length;
      comunidades.push(r.comunidadId);
      comunidadIdx.set(r.comunidadId, ic);
    }

    const claveGrupo = `${r.comunidadId}|${r.ciclo.grado}|${r.ciclo.nombre}`;
    let ig = grupoIdx.get(claveGrupo);
    if (ig === undefined) {
      ig = grupos.length;
      grupos.push([
        ic,
        r.ciclo.grado,
        r.ciclo.familiaProfesional,
        r.ciclo.nombre,
        r.ciclo.codigoCiclo,
      ]);
      grupoIdx.set(claveGrupo, ig);
    }

    const iT = TITULARIDADES.indexOf(r.centro.titularidad);
    const claveCentro = [
      r.comunidadId,
      r.centro.codigoCentro,
      r.centro.nombre,
      r.localidad,
      r.provincia,
      iT,
    ].join("|");
    let iCen = centroIdx.get(claveCentro);
    if (iCen === undefined) {
      iCen = centros.length;
      centros.push([
        r.centro.codigoCentro,
        r.centro.nombre,
        r.localidad,
        r.provincia,
        iT,
      ]);
      centroIdx.set(claveCentro, iCen);
    }

    const iVia = indice(viaIdx, vias, r.admision.viaAcceso);
    const iMod = MODALIDADES.indexOf(r.ciclo.modalidad);
    const iTur = TURNOS.indexOf(r.ciclo.turno);
    const iEst = ESTADOS_ADMISION.indexOf(r.admision.estado);
    const iCur = indice(cursoIdx, cursos, r.admision.curso);
    const iAdj = indice(adjudicacionIdx, adjudicaciones, r.admision.adjudicacion);

    filas.push([
      ig,
      iCen,
      iVia,
      iMod,
      iTur,
      r.admision.notaCorte,
      r.admision.escalaMaxima,
      iEst,
      iCur,
      iAdj,
    ]);
  }

  return { v: 1, comunidades, grupos, centros, vias, cursos, adjudicaciones, filas };
}

/** Reconstruye los registros mínimos de cliente a partir del índice. */
export function descomprimirMatch(payload: PayloadMatch): RegistroMatch[] {
  return payload.filas.map((fila) => {
    const [ig, iCen, iVia, iMod, iTur, notaCorte, escalaMaxima, iEst, iCur, iAdj] = fila;
    const grupo = payload.grupos[ig];
    const centro = payload.centros[iCen];
    const comunidadId = payload.comunidades[grupo?.[0] ?? -1];
    const grado = grupo?.[1];
    const familiaProfesional = grupo?.[2];
    const cicloNombre = grupo?.[3];
    const cicloCodigo = grupo?.[4];
    const viaAcceso = payload.vias[iVia];
    const modalidad = MODALIDADES[iMod];
    const turno = TURNOS[iTur];
    const estado: EstadoAdmision | undefined = ESTADOS_ADMISION[iEst];
    const curso = payload.cursos[iCur];
    const adjudicacion = payload.adjudicaciones[iAdj];
    const titularidad = centro ? TITULARIDADES[centro[4]] : undefined;

    if (
      !grupo ||
      !centro ||
      !comunidadId ||
      !grado ||
      !GRADOS.includes(grado) ||
      !familiaProfesional ||
      !FAMILIAS_PROFESIONALES.includes(familiaProfesional) ||
      !cicloNombre ||
      !cicloCodigo ||
      !viaAcceso ||
      !modalidad ||
      !turno ||
      !estado ||
      !curso ||
      !adjudicacion ||
      !titularidad
    ) {
      throw new Error("Índice de coincidencias incoherente");
    }

    return {
      comunidadId,
      grado,
      familiaProfesional,
      cicloNombre,
      cicloCodigo,
      centroCodigo: centro[0],
      centroNombre: centro[1],
      localidad: centro[2],
      provincia: centro[3],
      titularidad,
      viaAcceso,
      modalidad,
      turno,
      notaCorte,
      escalaMaxima,
      estado,
      curso,
      adjudicacion,
    } satisfies RegistroMatch;
  });
}
