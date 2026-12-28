import { describe, it, expect } from 'vitest';
import { copiasEmMatriz } from './feature_matriz';
import { ESPACO_PLANO } from './espaco/espaco_plano';
import type { GeometriaFeicao, LatLonPar } from './feature_types';

const E = ESPACO_PLANO;
const ponto = (x: number, y: number): GeometriaFeicao => ({ tipo: 'Point', coordenada: [x, y] });
const xy = (g: GeometriaFeicao) => (g as { coordenada: LatLonPar }).coordenada.map((v) => Math.round(v * 1e6) / 1e6 + 0);

describe('matriz', () => {
  it('grade: linhas × colunas menos o original', () => {
    const r = copiasEmMatriz([ponto(0, 0)], { tipo: 'retangular', linhas: 2, colunas: 3, dx: 10, dy: 5 }, E)!;
    expect(r).toHaveLength(5);
    expect(r.map((p) => Math.abs(xy(p[0])[0]))).toEqual([10, 20, 0, 10, 20]);
    expect(r.map((p) => Math.abs(xy(p[0])[1]))).toEqual([0, 0, 5, 5, 5]);
  });

  it('polar: volta inteira não repete o original; arco inclui a ponta', () => {
    const volta = copiasEmMatriz([ponto(10, 0)], { tipo: 'polar', centro: [0, 0], quantidade: 4 }, E)!;
    expect(volta.map((p) => Math.hypot(...xy(p[0])))).toEqual([10, 10, 10]);
    expect(xy(volta[1][0])).toEqual([-10, 0]);
    const meia = copiasEmMatriz([ponto(10, 0)], { tipo: 'polar', centro: [0, 0], quantidade: 3, angulo: 180 }, E)!;
    expect(xy(meia[1][0])).toEqual([-10, 0]);
  });

  it('recusa sem lançar', () => {
    const g = [ponto(0, 0)];
    expect(copiasEmMatriz(g, { tipo: 'retangular', linhas: 1, colunas: 1, dx: 1, dy: 1 }, E)).toBeNull();
    expect(copiasEmMatriz(g, { tipo: 'retangular', linhas: 1e6, colunas: 1e6, dx: 1, dy: 1 }, E)).toBeNull();
    expect(copiasEmMatriz(g, { tipo: 'retangular', linhas: 1.5, colunas: 2, dx: 1, dy: 1 }, E)).toBeNull();
    expect(copiasEmMatriz(g, { tipo: 'retangular', linhas: 1, colunas: 2, dx: 0, dy: 1 }, E)).toBeNull();
    expect(copiasEmMatriz(g, { tipo: 'polar', centro: [0, 0], quantidade: 1 }, E)).toBeNull();
    expect(copiasEmMatriz(g, { tipo: 'polar', centro: [1, 0], quantidade: 4, angulo: 720 }, E)).toBeNull();
    expect(copiasEmMatriz([], { tipo: 'polar', centro: [0, 0], quantidade: 3 }, E)).toBeNull();
    expect(copiasEmMatriz(g, null as never, E)).toBeNull();
  });
});
