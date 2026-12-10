import { describe, expect, it } from 'vitest';
import {
  colarPontas, concordarAnel, montarRedeCorredores, nosDaRede, type EixoRede, type OpcoesRede
} from '../src/blocos';
import type { Par } from '../src/gerencigeo-canvas/feature_types';

const rua = (id: string, pontos: Par[], pista = 8, total = 14): EixoRede => ({
  id, pontos, faixas: [{ papel: 'pista', largura: pista }, { papel: 'calcada', largura: total }]
});
const opcoes = (extra: Partial<OpcoesRede> = {}): OpcoesRede => ({
  papeis: [{ papel: 'pista', raio: 6 }, { papel: 'calcada', raio: 2, canto: 'chanfro' }],
  ...extra
});
const sup = (r: ReturnType<typeof montarRedeCorredores>, papel: string) => {
  if (!r.ok) throw new Error(r.motivo);
  return r.superficies.find((s) => s.papel === papel)!;
};

describe('concordarAnel', () => {
  // quadrado anti-horário com um "L": o vértice (5,5) é reentrante (virada à direita)
  const L: Par[] = [[0, 0], [10, 0], [10, 5], [5, 5], [5, 10], [0, 10]];

  it('só concorda o canto côncavo e acrescenta a área do arco', () => {
    const r = concordarAnel(L, (_i, _p, concavo) => (concavo ? { raio: 2, canto: 'arco' } : null));
    expect(r.cantos).toHaveLength(1);
    expect(r.cantos[0].ponto).toEqual([5, 5]);
    expect(r.cantos[0].concavo).toBe(true);
    expect(r.cantos[0].raio).toBeCloseTo(2, 9);
    // área do L = 75; o filete côncavo soma r² - πr²/4
    const area = (a: Par[]) => Math.abs(a.reduce((s, p, i) => { const q = a[(i + 1) % a.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    expect(area(r.anel)).toBeCloseTo(75 + 4 - Math.PI, 1);
  });

  it('chanfro usa os mesmos pontos de tangência, sem arco', () => {
    const r = concordarAnel(L, (_i, _p, c) => (c ? { raio: 2, canto: 'chanfro' } : null));
    expect(r.anel).toHaveLength(L.length + 1);
    expect(r.anel).toContainEqual([7, 5]);
    expect(r.anel).toContainEqual([5, 7]);
  });

  it('encolhe o raio quando o lado não comporta', () => {
    const r = concordarAnel(L, (_i, _p, c) => (c ? { raio: 50, canto: 'arco' } : null));
    expect(r.cantos[0].raioPedido).toBe(50);
    expect(r.cantos[0].raio).toBeLessThanOrEqual(5);
  });

  it('entrada hostil não lança', () => {
    expect(concordarAnel([] as Par[], () => ({ raio: 1, canto: 'arco' })).anel).toEqual([]);
    expect(concordarAnel([[0, 0], [NaN, 1], [1, 1]] as Par[], () => ({ raio: 1, canto: 'arco' })).cantos).toEqual([]);
    expect(() => concordarAnel(L, () => { throw new Error('x'); })).not.toThrow();
  });
});

describe('colarPontas', () => {
  it('alonga a ponta que parou antes do eixo vizinho e apara a que passou', () => {
    const r = colarPontas([
      { id: 'a', pontos: [[-50, 0], [50, 0]] },
      { id: 'b', pontos: [[0, 40], [0, 2]] },   // parou 2 m antes
      { id: 'c', pontos: [[20, -40], [20, 1.5]] } // passou 1,5 m
    ], 3);
    expect(r[1].pontos[1][1]).toBeCloseTo(0, 9);
    expect(r[2].pontos[1][1]).toBeCloseTo(0, 9);
    expect(r[0].pontos).toEqual([[-50, 0], [50, 0]]);
  });

  it('não cola além da tolerância', () => {
    const r = colarPontas([{ id: 'a', pontos: [[-50, 0], [50, 0]] }, { id: 'b', pontos: [[0, 40], [0, 5]] }], 3);
    expect(r[1].pontos[1]).toEqual([0, 5]);
  });
});

describe('nosDaRede', () => {
  it('cruzamento dá um nó com 4 braços; entroncamento em T, 3', () => {
    const nos = nosDaRede([
      { id: 'h', pontos: [[-50, 0], [50, 0]] },
      { id: 'v', pontos: [[0, -50], [0, 50]] },
      { id: 't', pontos: [[30, 0], [30, 40]] }
    ]);
    expect(nos).toHaveLength(2);
    const cruz = nos.find((n) => Math.abs(n.ponto[0]) < 1e-6)!;
    expect(cruz.ramos).toHaveLength(4);
    expect(cruz.ramos.map((r) => Math.round(r.angulo))).toEqual([0, 90, 180, 270]);
    const t = nos.find((n) => Math.abs(n.ponto[0] - 30) < 1e-6)!;
    expect(t.ramos).toHaveLength(3);
    expect(t.ramos.find((r) => r.eixoId === 't')!.sentido).toBe('adiante');
  });
});

describe('montarRedeCorredores', () => {
  it('cruzamento: pista unida com 4 esquinas concordadas e calçada sem a pista', () => {
    const r = montarRedeCorredores([rua('h', [[-50, 0], [50, 0]]), rua('v', [[0, -50], [0, 50]])], opcoes());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const pista = sup(r, 'pista');
    expect(pista.poligonos).toHaveLength(1);
    // 2 faixas 100x8 menos o quadrado repetido 8x8, mais 4 filetes (r² - πr²/4)
    expect(pista.area).toBeCloseTo(2 * 800 - 64 + 4 * (36 - 9 * Math.PI), 0);
    const esquinasPista = r.cantos.filter((c) => c.papel === 'pista');
    expect(esquinasPista).toHaveLength(4);
    esquinasPista.forEach((c) => expect(c.raio).toBeCloseTo(6, 6));
    const calcada = sup(r, 'calcada');
    expect(calcada.poligonos.length).toBe(4); // 4 "L" de calçada, um por quadra
    expect(r.nos).toHaveLength(1);
    expect(r.nos[0].ramos).toHaveLength(4);
  });

  it('T com a ponta curta: cola no eixo principal e fecha a esquina', () => {
    const r = montarRedeCorredores([rua('h', [[-50, 0], [50, 0]]), rua('t', [[0, 50], [0, 2.5]])], opcoes());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(sup(r, 'pista').poligonos).toHaveLength(1);
    expect(r.cantos.filter((c) => c.papel === 'pista')).toHaveLength(2);
    expect(r.nos).toHaveLength(1);
    expect(r.nos[0].ramos).toHaveLength(3);
  });

  it('quarteirão fechado: o miolo vira furo e as esquinas do furo também são concordadas', () => {
    const r = montarRedeCorredores([
      rua('n', [[-10, 100], [110, 100]]), rua('s', [[-10, 0], [110, 0]]),
      rua('o', [[0, -10], [0, 110]]), rua('l', [[100, -10], [100, 110]])
    ], opcoes());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const pista = sup(r, 'pista');
    expect(pista.poligonos).toHaveLength(1);
    expect(pista.poligonos[0].furos).toHaveLength(1);
    expect(r.nos).toHaveLength(4);
  });

  it('ajuste por esquina troca o raio só do canto mais próximo', () => {
    const base = montarRedeCorredores([rua('h', [[-50, 0], [50, 0]]), rua('v', [[0, -50], [0, 50]])], opcoes());
    if (!base.ok) throw new Error();
    const alvo = base.cantos.find((c) => c.papel === 'pista' && c.ponto[0] > 0 && c.ponto[1] > 0)!;
    const r = montarRedeCorredores([rua('h', [[-50, 0], [50, 0]]), rua('v', [[0, -50], [0, 50]])],
      opcoes({ ajustes: [{ ponto: [alvo.ponto[0] + 0.5, alvo.ponto[1]], raio: 2, papel: 'pista' }] }));
    if (!r.ok) throw new Error();
    const pistas = r.cantos.filter((c) => c.papel === 'pista');
    expect(pistas.filter((c) => c.ajuste === 0)).toHaveLength(1);
    expect(pistas.find((c) => c.ajuste === 0)!.raio).toBeCloseTo(2, 6);
    expect(pistas.filter((c) => c.ajuste === undefined).every((c) => Math.abs(c.raio - 6) < 1e-6)).toBe(true);
  });

  it('canto vivo: lista a esquina com raio 0 e não mexe no polígono', () => {
    const r = montarRedeCorredores([rua('h', [[-50, 0], [50, 0]]), rua('v', [[0, -50], [0, 50]])],
      { papeis: [{ papel: 'pista', raio: 6, canto: 'vivo' }] });
    if (!r.ok) throw new Error();
    expect(r.cantos).toHaveLength(4);
    expect(r.cantos.every((c) => c.raio === 0)).toBe(true);
    expect(sup(r, 'pista').area).toBeCloseTo(1600 - 64, 6);
  });

  it('é determinístico (mesma entrada, mesma saída)', () => {
    const e = [rua('h', [[-50, 0], [50, 0]]), rua('v', [[0, -50], [10, 50]])];
    expect(JSON.stringify(montarRedeCorredores(e, opcoes()))).toBe(JSON.stringify(montarRedeCorredores(e, opcoes())));
  });

  it('entrada hostil: recusa sem lançar e ignora eixos degenerados', () => {
    expect(montarRedeCorredores(null as unknown as EixoRede[], opcoes()).ok).toBe(false);
    expect(montarRedeCorredores([], { papeis: [] }).ok).toBe(false);
    const r = montarRedeCorredores([
      rua('ok', [[0, 0], [10, 0]]),
      { id: 'ruim', pontos: [[0, 0], [NaN, 1]] as Par[], faixas: [{ papel: 'pista', largura: 8 }] },
      { id: 'zero', pontos: [[0, 0], [10, 0]], faixas: [{ papel: 'pista', largura: -1 }] },
      null as unknown as EixoRede
    ], opcoes({ colarPontas: NaN, passoArcoGraus: Infinity }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.avisos.length).toBeGreaterThan(0);
    expect(sup(r, 'pista').area).toBeCloseTo(80, 6);
  });

  it('acima do teto de eixos, recusa', () => {
    const muitos = Array.from({ length: 5 }, (_, i) => rua(`r${i}`, [[0, i], [10, i]]));
    const r = montarRedeCorredores(muitos, opcoes({ maxEixos: 3 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toBe('limite-eixos');
  });
});
