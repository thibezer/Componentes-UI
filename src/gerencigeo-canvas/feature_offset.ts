import { ehMultilinha, type GeometriaFeicao, type LatLonPar } from './feature_types';
import { offsetParalelo, type LadoOffset, type OpcoesCalculoOffset } from './feature_algoritmos';
import { ladoEDistanciaComPlanoLocal, ladoEDistanciaPlano } from './feature_offset_plano';
import { ladoEDistanciaElipsoide } from './feature_offset_elipsoide';
import type { Espaco } from './espaco/espaco_tipos';
import { ESPACO_GEOGRAFICO } from './espaco/espaco_geografico';

/*
 * Offset interativo (estilo CAD), parte pura: dado o objeto escolhido e a posição do cursor, de que lado do objeto o
 * cursor está, a que distância, e como fica o offset resultante. A camada visual (`feature_offset_controle.ts`) só
 * traduz mouse e teclado nestas funções.
 */

/** Linha simples (não multilinha), polígono de um anel só ou círculo: o que o offset sabe deslocar. */
export function aceitaOffset(g: GeometriaFeicao): boolean {
  if (g.tipo === 'Circle') return Number.isFinite(g.raioMetros) && g.raioMetros > 0 && g.centro.every(Number.isFinite);
  if (g.tipo === 'LineString') return g.coordenadas.length >= 2 && !ehMultilinha(g);
  if (g.tipo === 'Polygon') return g.aneis.length === 1 && g.aneis[0].length >= 3;
  return false;
}

export interface PreviaOffset {
  geometria: GeometriaFeicao;
  lado: LadoOffset;
  /** Distância usada (a fixa ou, no modo "através", a do cursor ao objeto), na unidade do espaço. */
  distancia: number;
}

const ehEspaco = (v: unknown): v is Espaco => !!v && typeof v === 'object' && typeof (v as Espaco).planoLocal === 'function';

/**
 * Lado do objeto em que o cursor está e a distância até ele. Linha: esquerda/direita do sentido do traçado.
 * Polígono: dentro = `esquerda`, fora = `direita`. Aceita `Espaco` ou `OpcoesCalculoOffset` (`'elipsoide'` | `'plano'`).
 * `null` se o objeto não aceita offset ou o cursor está sobre ele (sem lado).
 */
export function ladoEDistancia(
  g: GeometriaFeicao,
  cursor: LatLonPar,
  opcoesOuEspaco: Espaco | OpcoesCalculoOffset = ESPACO_GEOGRAFICO
): { lado: LadoOffset; distancia: number } | null {
  if (!aceitaOffset(g) || !Number.isFinite(cursor[0]) || !Number.isFinite(cursor[1])) return null;
  if (ehEspaco(opcoesOuEspaco)) {
    return opcoesOuEspaco.tipo === 'plano'
      ? ladoEDistanciaPlano(g, cursor, { espaco: opcoesOuEspaco })
      : ladoEDistanciaComPlanoLocal(g, cursor, (pts) => opcoesOuEspaco.planoLocal(pts[0]), (a, b) => opcoesOuEspaco.distancia(a, b));
  }
  const op = opcoesOuEspaco ?? {};
  if (op.espaco?.tipo === 'plano' || op.modo === 'plano') {
    return ladoEDistanciaPlano(g, cursor, { fusoUtm: op.fusoUtm, espaco: op.espaco });
  }
  if (op.modo === 'elipsoide') {
    return ladoEDistanciaElipsoide(g, cursor, { altitudeM: op.altitudeM, referenciasAltitude: op.referenciasAltitude });
  }
  const esp = op.espaco ?? ESPACO_GEOGRAFICO;
  return ladoEDistanciaComPlanoLocal(g, cursor, (pts) => esp.planoLocal(pts[0]), (a, b) => esp.distancia(a, b));
}

/**
 * Prévia do offset para a posição do cursor. Com `distanciaFixa`, o lado vem do cursor e a distância é a digitada;
 * sem ela (modo "através"), o offset passa pelo cursor. `null` quando não há o que mostrar (cursor sobre o objeto,
 * objeto que não aceita offset, recuo que consome o polígono).
 */
export function previaOffset(
  g: GeometriaFeicao,
  cursor: LatLonPar,
  distanciaFixa: number | null,
  opcoesOuEspaco: Espaco | OpcoesCalculoOffset = ESPACO_GEOGRAFICO
): PreviaOffset | null {
  const le = ladoEDistancia(g, cursor, opcoesOuEspaco);
  if (!le) return null;
  const distancia = distanciaFixa ?? le.distancia;
  if (!Number.isFinite(distancia) || !(distancia > 0)) return null;
  const geometria = offsetParalelo(g, distancia, le.lado, opcoesOuEspaco);
  return geometria ? { geometria, lado: le.lado, distancia } : null;
}
