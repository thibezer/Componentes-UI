import { ehMultilinha, type GeometriaFeicao, type LatLonPar } from './feature_types';
import { offsetParalelo, pontoNoPoligono, type LadoOffset } from './feature_algoritmos';
import type { Espaco, XY } from './espaco/espaco_tipos';
import { ESPACO_GEOGRAFICO } from './espaco/espaco_geografico';

/*
 * Offset interativo (estilo CAD), parte pura: dado o objeto escolhido e a posição do cursor, de que lado do objeto o
 * cursor está, a que distância, e como fica o offset resultante. A camada visual (`feature_offset_controle.ts`) só
 * traduz mouse e teclado nestas funções.
 */

/** Linha simples (não multilinha) ou polígono de um anel só: o que o offset sabe deslocar. */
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

/** Menor distância do ponto ao caminho e de que lado do segmento mais próximo ele está (cruzado > 0 = esquerda). */
function maisProximo(pts: XY[], p: XY, fechado: boolean): { dist: number; cruzado: number } | null {
  const n = fechado ? pts.length : pts.length - 1;
  let melhor: { dist: number; cruzado: number } | null = null;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const c = dx * dx + dy * dy;
    if (!(c > 0)) continue;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / c));
    const d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (!melhor || d < melhor.dist) melhor = { dist: d, cruzado: dx * (p[1] - a[1]) - dy * (p[0] - a[0]) };
  }
  return melhor;
}

/**
 * Lado do objeto em que o cursor está e a distância até ele. Linha: esquerda/direita do sentido do traçado.
 * Polígono: dentro = `esquerda`, fora = `direita` (a convenção de `offsetParalelo`). `null` se o objeto não aceita
 * offset ou o cursor está sobre ele (sem lado).
 */
export function ladoEDistancia(g: GeometriaFeicao, cursor: LatLonPar, espaco: Espaco = ESPACO_GEOGRAFICO): { lado: LadoOffset; distancia: number } | null {
  if (!aceitaOffset(g) || !Number.isFinite(cursor[0]) || !Number.isFinite(cursor[1])) return null;
  if (g.tipo === 'Circle') {
    const d = espaco.distancia(g.centro, cursor);
    const dif = d - g.raioMetros;
    return Number.isFinite(dif) && Math.abs(dif) > 1e-9 ? { lado: dif < 0 ? 'esquerda' : 'direita', distancia: Math.abs(dif) } : null;
  }
  const coords = g.tipo === 'LineString' ? g.coordenadas : g.tipo === 'Polygon' ? g.aneis[0] : [];
  const pl = espaco.planoLocal(coords[0]);
  const pts = coords.map((c) => pl.paraXY(c));
  const m = maisProximo(pts, pl.paraXY(cursor), g.tipo === 'Polygon');
  if (!m || !(m.dist > 1e-9)) return null;
  if (g.tipo === 'Polygon') return { lado: pontoNoPoligono(cursor, [coords]) ? 'esquerda' : 'direita', distancia: m.dist };
  if (m.cruzado === 0) return null;
  return { lado: m.cruzado > 0 ? 'esquerda' : 'direita', distancia: m.dist };
}

/**
 * Prévia do offset para a posição do cursor. Com `distanciaFixa`, o lado vem do cursor e a distância é a digitada;
 * sem ela (modo "através"), o offset passa pelo cursor. `null` quando não há o que mostrar (cursor sobre o objeto,
 * objeto que não aceita offset, recuo que consome o polígono).
 */
export function previaOffset(g: GeometriaFeicao, cursor: LatLonPar, distanciaFixa: number | null, espaco: Espaco = ESPACO_GEOGRAFICO): PreviaOffset | null {
  const le = ladoEDistancia(g, cursor, espaco);
  if (!le) return null;
  const distancia = distanciaFixa ?? le.distancia;
  if (!Number.isFinite(distancia) || !(distancia > 0)) return null;
  const geometria = offsetParalelo(g, distancia, le.lado, espaco);
  return geometria ? { geometria, lado: le.lado, distancia } : null;
}
