import { describe, it, expect } from 'vitest';
import { fazerCanto, type ResultadoCanto } from './feature_concordancia';
import { ESPACO_PLANO } from './espaco/espaco_plano';
import type { GeometriaFeicao, LatLonPar } from './feature_types';

const E = ESPACO_PLANO;
const linha = (...c: LatLonPar[]): GeometriaFeicao => ({ tipo: 'LineString', coordenadas: c });
const coords = (g: unknown) => (g as { coordenadas: LatLonPar[] }).coordenadas.map((p) => p.map((v) => Math.round(v * 1e6) / 1e6 + 0));
const bom = (r: ResultadoCanto) => {
  if (!r.ok) throw new Error(r.motivo);
  return r;
};
const F = (raio: number) => ({ tipo: 'concordar', raio }) as const;
const C = (d1: number, d2 = d1) => ({ tipo: 'chanfrar', d1, d2 }) as const;

describe('concordância e chanfro', () => {
  const h = linha([0, 0], [10, 0]);
  const v = linha([10, 0], [10, 10]);

  it('chanfra duas linhas respeitando d1 e d2', () => {
    const r = bom(fazerCanto(h, [2, 0], v, [10, 8], C(2, 3), E));
    expect(coords(r.a)).toEqual([[0, 0], [8, 0]]);
    expect(coords(r.b)).toEqual([[10, 3], [10, 10]]);
    expect(coords(r.ligacao)).toEqual([[8, 0], [10, 3]]);
  });

  it('concorda com arco tangente de raio certo', () => {
    const r = bom(fazerCanto(h, [2, 0], v, [10, 8], F(2), E));
    const arco = coords(r.ligacao);
    expect(arco[0]).toEqual([8, 0]);
    expect(arco[arco.length - 1]).toEqual([10, 2]);
    for (const [x, y] of arco) expect(Math.hypot(x - 8, y - 2)).toBeCloseTo(2, 2);
    expect((r.ligacao as { curva?: unknown[] }).curva).toHaveLength(2);
  });

  it('arredonda os quatro cantos de um lote sem achatar os arcos anteriores', () => {
    let g: GeometriaFeicao = { tipo: 'Polygon', aneis: [[[0, 0], [10, 0], [10, 10], [0, 10]]] };
    const cliques: Array<[LatLonPar, LatLonPar]> = [[[5, 0], [10, 5]], [[10, 5], [5, 10]], [[0, 5], [5, 10]], [[5, 0], [0, 5]]];
    for (const [a, b] of cliques) g = bom(fazerCanto(g, a, null, b, F(2), E)).a;
    const curva = (g as { curva: Array<{ ponto: LatLonPar; saida?: LatLonPar }> }).curva;
    expect(curva).toHaveLength(8);
    expect(curva.filter((n) => n.saida)).toHaveLength(4);
    // todo vértice amostrado fica a 2 m do retângulo interno (arco) ou sobre um lado
    for (const [x, y] of (g as { aneis: LatLonPar[][] }).aneis[0]) {
      const d = Math.hypot(x - Math.max(2, Math.min(8, x)), y - Math.max(2, Math.min(8, y)));
      expect(d).toBeCloseTo(2, 2);
    }
    const r = fazerCanto(g, [9.4, 0.6], null, [10, 5], C(1), E);
    expect(r.ok).toBe(false);
  });

  it('raio zero só fecha o canto, prolongando ou aparando o lado clicado', () => {
    const curta = linha([0, 0], [7, 0]);
    const passa = linha([10, -3], [10, 10]);
    const r = bom(fazerCanto(curta, [2, 0], passa, [10, 8], F(0), E));
    expect(coords(r.a)).toEqual([[0, 0], [10, 0]]);
    expect(coords(r.b)).toEqual([[10, 0], [10, 10]]);
    expect(r.ligacao).toBeUndefined();
  });

  it('faz o canto num vértice da linha e do polígono, em qualquer ordem de clique', () => {
    const l = linha([0, 0], [10, 0], [10, 10]);
    expect(coords(bom(fazerCanto(l, [2, 0], null, [10, 8], C(2, 3), E)).a)).toEqual([[0, 0], [8, 0], [10, 3], [10, 10]]);
    expect(coords(bom(fazerCanto(l, [10, 8], null, [2, 0], C(3, 2), E)).a)).toEqual([[0, 0], [8, 0], [10, 3], [10, 10]]);
    const quadrado: GeometriaFeicao = { tipo: 'Polygon', aneis: [[[0, 0], [10, 0], [10, 10], [0, 10]]] };
    // canto no vértice 0: último e primeiro lados
    const r = bom(fazerCanto(quadrado, [0, 5], null, [5, 0], C(1), E)).a as { aneis: LatLonPar[][] };
    expect(r.aneis[0]).toHaveLength(5);
  });

  it('recusa a medida que consumiria uma linha inteira', () => {
    const r = fazerCanto(h, [2, 0], linha([12, 1], [12, 10]), [12, 8], C(12, 2), E);
    expect(r.ok ? 'ok' : r.motivo).toBe('nao-cabe');
  });

  it('recusa sem lançar', () => {
    const motivo = (r: ResultadoCanto) => (r.ok ? 'ok' : r.motivo);
    expect(motivo(fazerCanto(h, [2, 0], v, [10, 8], F(50), E))).toBe('nao-cabe');
    expect(motivo(fazerCanto(h, [2, 0], linha([0, 5], [10, 5]), [2, 5], F(1), E))).toBe('paralelas');
    expect(motivo(fazerCanto(h, [2, 0], v, [10, 8], F(-1), E))).toBe('parametro-invalido');
    expect(motivo(fazerCanto(h, [2, 0], v, [10, 8], C(NaN), E))).toBe('parametro-invalido');
    expect(motivo(fazerCanto(h, [2, 0], { tipo: 'Point', coordenada: [0, 0] }, [0, 0], F(1), E))).toBe('geometria-invalida');
    expect(motivo(fazerCanto(null as never, [0, 0], null, [0, 0], F(1), E))).toBe('geometria-invalida');
    const u = linha([0, 0], [10, 0], [10, 10], [0, 10]);
    expect(motivo(fazerCanto(u, [5, 0], null, [5, 10], F(1), E))).toBe('lados-nao-vizinhos');
    // prolongar um lado do meio apagaria vértices
    expect(motivo(fazerCanto(linha([0, 0], [5, 0], [5, -5]), [2, 0], v, [10, 8], F(1), E))).toBe('nao-cabe');
  });
});
