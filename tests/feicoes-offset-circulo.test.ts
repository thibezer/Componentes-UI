import { describe, it, expect } from 'vitest';
import { offsetParalelo } from '../src/gerencigeo-canvas/feature_algoritmos';
import { aceitaOffset, ladoEDistancia, previaOffset } from '../src/gerencigeo-canvas/feature_offset';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';
import type { GeometriaFeicao, LatLonPar } from '../src/gerencigeo-canvas/feature_types';

const C: LatLonPar = [-23.5, -46.6];
const leste = (m: number): LatLonPar => [C[0], C[1] + m / 102200];
const circ: GeometriaFeicao = { tipo: 'Circle', centro: C, raioMetros: 100 };

describe('offset de círculo', () => {
  it('concêntrico: esquerda = dentro, direita = fora', () => {
    expect(offsetParalelo(circ, 10, 'esquerda')).toEqual({ tipo: 'Circle', centro: C, raioMetros: 90 });
    expect(offsetParalelo(circ, 10, 'direita')).toEqual({ tipo: 'Circle', centro: C, raioMetros: 110 });
  });
  it('recuo que zera o raio e entradas hostis dão null', () => {
    expect(offsetParalelo(circ, 100, 'esquerda')).toBeNull();
    expect(offsetParalelo(circ, 150, 'esquerda')).toBeNull();
    expect(offsetParalelo(circ, NaN, 'direita')).toBeNull();
    expect(offsetParalelo({ ...circ, raioMetros: NaN } as GeometriaFeicao, 5, 'direita')).toBeNull();
    expect(aceitaOffset({ ...circ, raioMetros: 0 } as GeometriaFeicao)).toBe(false);
  });
  it('lado e distância pelo cursor; prévia "através" passa pelo cursor', () => {
    expect(aceitaOffset(circ)).toBe(true);
    const dentro = ladoEDistancia(circ, leste(70))!;
    expect(dentro.lado).toBe('esquerda');
    expect(dentro.distancia).toBeCloseTo(30, 0);
    expect(ladoEDistancia(circ, leste(125))!.lado).toBe('direita');
    expect(ladoEDistancia(circ, ESPACO_GEOGRAFICO.pontoDaBorda(C, 100))).toBeNull();
    const p = previaOffset(circ, leste(130), null)!;
    expect(p.geometria.tipo === 'Circle' && p.geometria.raioMetros).toBeCloseTo(130, 0);
  });
});
