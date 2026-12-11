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

describe('recuos dos braços (fim da esquina)', () => {
  const cruz = () => montarRedeCorredores([rua('a', [[-50, 0], [50, 0]]), rua('b', [[0, -50], [0, 50]])], opcoes());

  it('cada braço do cruzamento tem o recuo da pista logo depois do arco e o da calçada depois do chanfro', () => {
    const r = cruz();
    if (!r.ok) throw new Error(r.motivo);
    expect(r.nos).toHaveLength(1);
    expect(r.nos[0].ramos).toHaveLength(4);
    for (const ramo of r.nos[0].ramos) {
      const pista = ramo.recuos.find((x) => x.papel === 'pista')!;
      const calc = ramo.recuos.find((x) => x.papel === 'calcada')!;
      // pista: 4 (meia pista transversal) + 6 (raio) = 10; o arco encosta na borda um pouco antes
      expect(pista.distancia).toBeGreaterThan(9);
      expect(pista.distancia).toBeLessThanOrEqual(10.01);
      expect(pista.limites[0]).toBeCloseTo(-4, 9);
      expect(pista.limites[1]).toBeCloseTo(4, 9);
      // calçada: 7 + chanfro 2 = 9
      expect(calc.distancia).toBeGreaterThan(8.8);
      expect(calc.distancia).toBeLessThanOrEqual(9.01);
      // o ponto está no eixo, a essa distância do nó, e a direção sai do nó
      const d = Math.hypot(pista.ponto[0] - r.nos[0].ponto[0], pista.ponto[1] - r.nos[0].ponto[1]);
      expect(d).toBeCloseTo(pista.distancia, 6);
      expect(pista.direcao[0] * ramo.direcao[0] + pista.direcao[1] * ramo.direcao[1]).toBeCloseTo(1, 9);
    }
  });

  it('ajuste maior numa esquina afasta só os braços que ela toca', () => {
    const r = montarRedeCorredores([rua('a', [[-50, 0], [50, 0]]), rua('b', [[0, -50], [0, 50]])],
      opcoes({ ajustes: [{ ponto: [4, 4], raio: 12, papel: 'pista' }] }));
    if (!r.ok) throw new Error(r.motivo);
    const rec = (ang: number) => r.nos[0].ramos.find((x) => Math.abs(x.angulo - ang) < 1)!.recuos.find((x) => x.papel === 'pista')!.distancia;
    expect(rec(0)).toBeGreaterThan(14);
    expect(rec(90)).toBeGreaterThan(14);
    expect(rec(180)).toBeLessThanOrEqual(10.01);
    expect(rec(270)).toBeLessThanOrEqual(10.01);
  });

  it('faixa deslocada: no braço "atras" os limites trocam de lado', () => {
    const a: EixoRede = { id: 'a', pontos: [[-50, 0], [50, 0]], faixas: [{ papel: 'pista', largura: 8 }, { papel: 'ciclo', largura: 2, deslocamento: 5 }] };
    const b: EixoRede = { id: 'b', pontos: [[0, -50], [0, 50]], faixas: [{ papel: 'pista', largura: 8 }] };
    const r = montarRedeCorredores([a, b], { papeis: [{ papel: 'pista', raio: 0 }, { papel: 'ciclo', raio: 0 }] });
    if (!r.ok) throw new Error(r.motivo);
    const ram = (sentido: string) => r.nos[0].ramos.find((x) => x.eixoId === 'a' && x.sentido === sentido)!;
    expect(ram('adiante').recuos.find((x) => x.papel === 'ciclo')!.limites).toEqual([4, 6]);
    expect(ram('atras').recuos.find((x) => x.papel === 'ciclo')!.limites).toEqual([-6, -4]);
    // o eixo b não tem ciclovia: nenhum recuo desse papel
    expect(r.nos[0].ramos.filter((x) => x.eixoId === 'b').every((x) => !x.recuos.some((y) => y.papel === 'ciclo'))).toBe(true);
  });

  it('braço curto demais para sair da esquina fica sem recuo', () => {
    const r = montarRedeCorredores([rua('a', [[-50, 0], [50, 0]]), rua('b', [[0, -5], [0, 50]])], opcoes({ colarPontas: 0 }));
    if (!r.ok) throw new Error(r.motivo);
    const curto = r.nos[0].ramos.find((x) => x.eixoId === 'b' && x.sentido === 'atras')!;
    expect(curto.recuos.find((x) => x.papel === 'pista')).toBeUndefined();
  });
});

describe('trechoDaLinha', () => {
  it('recorta entre duas distâncias, mantendo os vértices do meio', async () => {
    const { trechoDaLinha } = await import('../src/blocos');
    expect(trechoDaLinha([[0, 0], [10, 0], [10, 10]], 5, 15)).toEqual([[5, 0], [10, 0], [10, 5]]);
    expect(trechoDaLinha([[0, 0], [10, 0]], 8, 2)).toEqual([[2, 0], [8, 0]]);
    expect(trechoDaLinha([[0, 0], [10, 0]], 3, 3)).toBeNull();
    expect(trechoDaLinha([[0, 0]] as Par[], 0, 1)).toBeNull();
  });

  it('posicao do recuo bate com a distância a partir do início do eixo', () => {
    const r = montarRedeCorredores([rua('a', [[-50, 0], [50, 0]]), rua('b', [[0, -50], [0, 50]])], opcoes());
    if (!r.ok) throw new Error(r.motivo);
    for (const ramo of r.nos[0].ramos.filter((x) => x.eixoId === 'a')) {
      const rec = ramo.recuos[0];
      expect(rec.posicao).toBeCloseTo(rec.ponto[0] + 50, 6);
    }
  });
});

describe('papel que acompanha o raio de outro', () => {
  const dseg = (p: Par, a: Par, b: Par) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  /** Espessura (min, max) da calçada em volta das esquinas, medida dos vértices da calçada até a borda da pista. */
  const espessura = (opcao: OpcoesRede, ruaB: EixoRede, graus = 90) => {
    const r = montarRedeCorredores([rua('A', [[-60, 0], [60, 0]]), ruaB], opcao);
    const pista = sup(r, 'pista').poligonos[0].exterior;
    const ds: number[] = [];
    for (const pol of sup(r, 'calcada').poligonos) {
      for (const v of pol.exterior) {
        if (Math.hypot(v[0], v[1]) > 20) continue;
        const d = Math.min(...pista.map((a, i) => dseg(v, a, pista[(i + 1) % pista.length])));
        if (d > 0.05) ds.push(d);
      }
    }
    void graus;
    return [Math.min(...ds), Math.max(...ds)];
  };
  const perp = rua('B', [[0, -60], [0, 60]]);
  const obliqua = rua('B', [[-30, -52], [30, 52]]);
  const papeis = (raioMeioFio: number): OpcoesRede => ({
    papeis: [{ papel: 'pista', raio: raioMeioFio }, { papel: 'calcada', acompanha: 'pista' }]
  });

  it('a calçada mantém a largura na curva, qualquer que seja o raio do meio-fio', () => {
    for (const r of [4, 6, 12]) {
      const [mn, mx] = espessura(papeis(r), perp);
      expect(mn).toBeCloseTo(3, 1);
      expect(mx).toBeCloseTo(3, 1);
    }
  });

  it('vale também num cruzamento oblíquo', () => {
    const [mn, mx] = espessura(papeis(8), obliqua);
    expect(mn).toBeGreaterThan(2.9);
    expect(mx).toBeLessThan(3.1);
  });

  it('o acréscimo de `raio` soma ao derivado e o raio nunca fica negativo', () => {
    const r = montarRedeCorredores([rua('A', [[-60, 0], [60, 0]]), perp], {
      papeis: [{ papel: 'pista', raio: 2 }, { papel: 'calcada', acompanha: 'pista' }]
    });
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cantos.filter((c) => c.papel === 'calcada').every((c) => c.raioPedido === 0)).toBe(true);
    const r2 = montarRedeCorredores([rua('A', [[-60, 0], [60, 0]]), perp], {
      papeis: [{ papel: 'pista', raio: 6 }, { papel: 'calcada', raio: 1, acompanha: 'pista' }]
    });
    if (!r2.ok) throw new Error(r2.motivo);
    expect(r2.cantos.filter((c) => c.papel === 'calcada')[0].raioPedido).toBeCloseTo(4, 6);
  });

  it('um ajuste de esquina da calçada continua vencendo', () => {
    const r = montarRedeCorredores([rua('A', [[-60, 0], [60, 0]]), perp], {
      papeis: [{ papel: 'pista', raio: 6 }, { papel: 'calcada', acompanha: 'pista' }],
      ajustes: [{ ponto: [7, 7], raio: 9, papel: 'calcada' }]
    });
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cantos.filter((c) => c.papel === 'calcada' && c.raioPedido === 9)).toHaveLength(1);
  });

  it('papel inexistente é ignorado: vale só o raio', () => {
    const r = montarRedeCorredores([rua('A', [[-60, 0], [60, 0]]), perp], {
      papeis: [{ papel: 'pista', raio: 6 }, { papel: 'calcada', raio: 2, acompanha: 'nada' }]
    });
    if (!r.ok) throw new Error(r.motivo);
    expect(r.cantos.filter((c) => c.papel === 'calcada').every((c) => c.raioPedido === 2)).toBe(true);
  });
});
