import { describe, it, expect } from 'vitest';
import { apararTraco, estenderTraco, tracosDeCorte, transformarGeometria } from './feature_transformacoes';
import { ESPACO_PLANO } from './espaco/espaco_plano';
import type { GeometriaFeicao, LatLonPar } from './feature_types';

const E = ESPACO_PLANO;
const linha = (...c: LatLonPar[]): GeometriaFeicao => ({ tipo: 'LineString', coordenadas: c });
const coords = (g: unknown) => (g as { coordenadas: LatLonPar[] }).coordenadas.map((p) => p.map((v) => Math.round(v * 1e6) / 1e6));

describe('transformarGeometria', () => {
  it('gira, escala e espelha', () => {
    const g = linha([1, 0], [2, 0]);
    const giro = coords(transformarGeometria(g, { tipo: 'girar', centro: [0, 0], graus: 90 }, E));
    expect(Math.abs(giro[0][1])).toBeCloseTo(1);
    expect(coords(transformarGeometria(g, { tipo: 'escalar', centro: [0, 0], fator: 3 }, E))).toEqual([[3, 0], [6, 0]]);
    expect(coords(transformarGeometria(g, { tipo: 'espelhar', a: [0, 0], b: [0, 5] }, E))).toEqual([[-1, 0], [-2, 0]]);
    expect(transformarGeometria({ tipo: 'Circle', centro: [1, 1], raioMetros: 2 }, { tipo: 'escalar', centro: [0, 0], fator: 2 }, E)).toMatchObject({ raioMetros: 4 });
  });

  it('no mapa, 90° leva o leste para o norte', () => {
    const r = transformarGeometria({ tipo: 'Point', coordenada: [-23, -50.999] }, { tipo: 'girar', centro: [-23, -51], graus: 90 });
    const p = (r as { coordenada: LatLonPar }).coordenada;
    expect(p[0]).toBeGreaterThan(-23);
    expect(p[1]).toBeCloseTo(-51, 8);
  });

  it('recusa entrada inválida', () => {
    const g = linha([0, 0], [1, 1]);
    expect(transformarGeometria(g, { tipo: 'escalar', centro: [0, 0], fator: 0 }, E)).toBeNull();
    expect(transformarGeometria(g, { tipo: 'girar', centro: [0, 0], graus: NaN }, E)).toBeNull();
    expect(transformarGeometria(g, { tipo: 'espelhar', a: [0, 0], b: [0, 0] }, E)).toBeNull();
    expect(transformarGeometria(g, null as never, E)).toBeNull();
  });
});

describe('aparar e estender', () => {
  const cortes = [[[3, -1], [3, 1]], [[7, -1], [7, 1]]] as LatLonPar[][];

  it('apara o trecho do meio e a ponta', () => {
    const r = apararTraco(linha([0, 0], [10, 0]), cortes, [5, 0.1], E)!;
    expect(r.map(coords)).toEqual([[[0, 0], [3, 0]], [[7, 0], [10, 0]]]);
    expect(apararTraco(linha([0, 0], [10, 0]), cortes, [9, 0], E)!.map(coords)).toEqual([[[0, 0], [7, 0]]]);
  });

  it('abre um polígono entre dois cruzamentos', () => {
    const quadrado: GeometriaFeicao = { tipo: 'Polygon', aneis: [[[0, 0], [10, 0], [10, 10], [0, 10]]] };
    const r = apararTraco(quadrado, [[[5, -1], [5, 11]]], [2, 0], E)!;
    expect(coords(r[0])).toEqual([[5, 0], [10, 0], [10, 10], [5, 10]]);
    expect(coords(apararTraco(quadrado, [[[5, -1], [5, 11]]], [8, 0], E)![0])).toEqual([[5, 10], [0, 10], [0, 0], [5, 0]]);
  });

  it('estende a ponta mais próxima do clique até o limite', () => {
    expect(coords(estenderTraco(linha([4, 0], [5, 0]), cortes, [5, 0], E))).toEqual([[4, 0], [7, 0]]);
    expect(coords(estenderTraco(linha([4, 0], [5, 0]), cortes, [4, 0], E))).toEqual([[3, 0], [5, 0]]);
  });

  it('sem cruzamento, geometria imprópria ou lixo devolve null', () => {
    expect(apararTraco(linha([0, 0], [1, 0]), cortes, [0.5, 0], E)).toBeNull();
    expect(estenderTraco(linha([8, 0], [9, 0]), cortes, [9, 0], E)).toBeNull();
    expect(apararTraco({ tipo: 'Point', coordenada: [0, 0] }, cortes, [0, 0], E)).toBeNull();
    expect(estenderTraco(linha([0, 0], [1, 0]), null as never, [1, 0], E)).toBeNull();
    expect(tracosDeCorte({ tipo: 'Circle', centro: [0, 0], raioMetros: 1 }, E)[0]).toHaveLength(73);
  });
});
