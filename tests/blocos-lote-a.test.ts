import { describe, it, expect } from 'vitest';
import {
  validarDefinicao, avaliarBloco, inserirBloco, RegistroBlocos, definirBlocoDeSelecao, redefinirBloco, conjuntoDeParametros,
  aplicarConjuntos, lerMarcasDeBloco, type DefinicaoBloco
} from '../src/gerencigeo-canvas/blocos';
import type { Feicao, GeometriaFeicao, Par } from '../src/gerencigeo-canvas/feature_types';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';

const ORIGEM: Par = [-23.55, -46.63];
const pl = ESPACO_GEOGRAFICO.planoLocal(ORIGEM);
const xy = (x: number, y: number): Par => pl.deXY([x, y]);
const local = (p: Par): Par => pl.paraXY(p);
function definir(bruta: Record<string, unknown>): DefinicaoBloco {
  const r = validarDefinicao(bruta);
  if (!r.ok || !r.definicao) throw new Error(r.erros.join('; '));
  return r.definicao;
}
const ponto = (x: number, y: number): GeometriaFeicao => ({ tipo: 'Point', coordenada: xy(x, y) });
const feicao = (id: string, geometria: GeometriaFeicao, extra: Partial<Feicao> = {}): Feicao => ({ id, camadaId: 'c1', geometria, propriedades: {}, ...extra });

describe('Fix: elemento travado ignora as ações', () => {
  const bruta = {
    nome: 'fix', parametros: [{ id: 'dx', tipo: 'linear', padrao: 5 }],
    elementos: [
      { id: 'livre', geometria: { tipo: 'Point', coordenada: [0, 0] } },
      { id: 'preso', geometria: { tipo: 'Point', coordenada: [0, 0] }, fixo: true }
    ],
    acoes: [{ tipo: 'mover', elementos: ['livre', 'preso'], parametro: 'dx', direcao: [1, 0] }]
  };
  it('move só o elemento livre', () => {
    const r = avaliarBloco(definir(bruta), { guia: ponto(0, 0) });
    if (!r.ok) throw new Error(r.detalhe);
    const x = (el: string): number => {
      const g = r.membros.find((m) => m.elemento === el)!.geometria;
      return g.tipo === 'Point' ? local(g.coordenada)[0] : NaN;
    };
    expect(x('livre')).toBeCloseTo(5, 3);
    expect(x('preso')).toBeCloseTo(0, 3);
  });
  it('recusa fixo que não é booleano', () => {
    expect(validarDefinicao({ ...bruta, elementos: [{ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] }, fixo: 'sim' }], acoes: [] }).ok).toBe(false);
  });
});

describe('definirBlocoDeSelecao', () => {
  const sel = [
    feicao('a', ponto(10, 0), { propriedades: { nome: 'Poste', cor: 'x' } }),
    feicao('b', { tipo: 'LineString', coordenadas: [xy(10, 0), xy(14, 0)] }, { camadaId: 'c2' })
  ];
  const base = xy(10, 0);
  it('gera elementos locais relativos ao ponto base', () => {
    const r = definirBlocoDeSelecao(sel, { nome: 'Conjunto', pontoBase: base });
    if (!r.ok) throw new Error(r.erros.join());
    expect(r.definicao.elementos).toHaveLength(2);
    const g = r.definicao.elementos[1].geometria;
    expect(g).toMatchObject({ tipo: 'LineString' });
    if (typeof g === 'object' && g.tipo === 'LineString') {
      expect(g.coordenadas[0][0]).toBeCloseTo(0, 2);
      expect(g.coordenadas[1][0]).toBeCloseTo(4, 2);
    }
    expect(r.definicao.elementos[0].nome).toBe('Poste');
    expect(r.definicao.elementos[1].camadaId).toBe('c2');
    expect(r.remover).toEqual([]);
    expect(r.inserir).toBeNull();
  });
  it('apagar remove os originais', () => {
    const r = definirBlocoDeSelecao(sel, { nome: 'C', pontoBase: base, originais: 'apagar' });
    expect(r.ok && r.remover.map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('converter troca os originais por uma instância que reproduz a seleção', () => {
    const r = definirBlocoDeSelecao(sel, { nome: 'C', pontoBase: base, originais: 'converter' });
    if (!r.ok || !r.inserir) throw new Error('falhou');
    expect(r.remover).toHaveLength(2);
    expect(r.inserir.membros).toHaveLength(2);
    const lin = r.inserir.membros.find((m) => m.geometria.tipo === 'LineString')!.geometria;
    if (lin.tipo === 'LineString') expect(local(lin.coordenadas[1])[0] - local(lin.coordenadas[0])[0]).toBeCloseTo(4, 2);
    expect(lerMarcasDeBloco(r.inserir.mestre)?.tipo).toBe('C');
  });
  it('ignora feição que já é de bloco e recusa entradas hostis', () => {
    const membro = feicao('m', ponto(0, 0), { propriedades: { grupo_id: 'g', grupo_tipo: 'X', grupo_papel: 'e1' } });
    const r = definirBlocoDeSelecao([membro, sel[0]], { nome: 'C', pontoBase: base });
    expect(r.ok && r.ignoradas.map((i) => i.id)).toEqual(['m']);
    expect(definirBlocoDeSelecao([], { nome: 'C', pontoBase: base }).ok).toBe(false);
    expect(definirBlocoDeSelecao([membro], { nome: 'C', pontoBase: base }).ok).toBe(false);
    expect(definirBlocoDeSelecao(sel, { nome: '', pontoBase: base }).ok).toBe(false);
    expect(definirBlocoDeSelecao(sel, { nome: 'C', pontoBase: [NaN, 0] }).ok).toBe(false);
    expect(definirBlocoDeSelecao(null as never, null as never).ok).toBe(false);
    expect(definirBlocoDeSelecao([null as never, sel[0]], { nome: 'C', pontoBase: base }).ok).toBe(true);
  });
  it('não deixa texto de feição virar marcador {…}', () => {
    const r = definirBlocoDeSelecao([feicao('t', ponto(0, 0), { propriedades: { nome: 'A {x} <b>' } })], { nome: 'C', pontoBase: xy(0, 0) });
    expect(r.ok && r.definicao.elementos[0].nome).toBe('A x <b>');
  });
});

describe('redefinirBloco', () => {
  const v1 = {
    nome: 'Placa', versao: 1, parametros: [{ id: 'alt', tipo: 'linear', padrao: 2 }, { id: 'velho', tipo: 'linear', padrao: 1 }],
    elementos: [{ id: 'haste', geometria: { tipo: 'LineString', coordenadas: [[0, 0], [0, 1]] } }],
    acoes: []
  };
  const instancia = (reg: RegistroBlocos, params: Record<string, unknown>) => {
    const def = reg.obter('Placa')!;
    const r = inserirBloco(def, { grupoId: 'g1', camadaId: 'c1', guia: ponto(0, 0), parametros: params });
    if (!r.ok) throw new Error(r.detalhe);
    return { mestre: r.mestre, membros: r.membros };
  };
  it('troca a definição, migra e regera as instâncias', () => {
    const reg = new RegistroBlocos();
    reg.registrar(v1);
    const inst = instancia(reg, { alt: 7 });
    const v2 = { ...v1, versao: undefined, parametros: [{ id: 'altura', tipo: 'linear', padrao: 2 }],
      elementos: [{ id: 'haste', geometria: { tipo: 'LineString', coordenadas: [[0, 0], [0, 1]] } }, { id: 'topo', geometria: { tipo: 'Point', coordenada: [0, 1] } }] };
    const r = redefinirBloco(reg, v2, { instancias: [inst], migrar: (v) => ({ altura: v.alt }) });
    if (!r.ok) throw new Error(r.erros.join());
    expect(r.versaoAnterior).toBe(1);
    expect(r.definicao.versao).toBe(2);
    expect(reg.obter('Placa')?.versao).toBe(2);
    const res = r.resultados[0];
    if (!res.ok) throw new Error(res.detalhe);
    expect(res.reconciliacao.criados).toHaveLength(1);
    const m = lerMarcasDeBloco(res.mestre)!;
    expect(m.versao).toBe(2);
    expect(m.params).toEqual({ altura: 7 });
  });
  it('definição inválida ou versão não maior não altera o registro', () => {
    const reg = new RegistroBlocos();
    reg.registrar({ ...v1, versao: 3 });
    expect(redefinirBloco(reg, { ...v1, versao: 3 }, { instancias: [] }).ok).toBe(false);
    expect(redefinirBloco(reg, { ...v1, elementos: 'x' }, { instancias: [] }).ok).toBe(false);
    expect(redefinirBloco(reg, { ...v1, nome: 'Outro' }, { instancias: [] }).ok).toBe(false);
    expect(redefinirBloco(reg, null, { instancias: [] }).ok).toBe(false);
    expect(reg.obter('Placa')?.versao).toBe(3);
  });
  it('migrar que lança ou mestre inválido ficam só no resultado da instância', () => {
    const reg = new RegistroBlocos();
    reg.registrar(v1);
    const inst = instancia(reg, {});
    const r = redefinirBloco(reg, { ...v1, versao: undefined }, {
      instancias: [inst, { mestre: feicao('x', ponto(0, 0)), membros: [] }], migrar: () => { throw new Error('boom'); }
    });
    if (!r.ok) throw new Error(r.erros.join());
    expect(r.resultados.map((x) => x.ok)).toEqual([false, false]);
    expect(r.resultados[0]).toMatchObject({ motivo: 'erro-inesperado' });
  });
});

describe('Parameter Sets', () => {
  const base = { nome: 'Poste', elementos: [{ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] } }] };
  it('linear-mover cria parâmetro e ação que funcionam', () => {
    const v = aplicarConjuntos(base, [{ tipo: 'linear-mover', id: 'dx', elementos: ['a'], direcao: [1, 0], padrao: 3 }]);
    if (!v.ok || !v.definicao) throw new Error(v.erros.join());
    const r = avaliarBloco(v.definicao, { guia: ponto(0, 0) });
    if (!r.ok) throw new Error(r.detalhe);
    const g = r.membros[0].geometria;
    expect(g.tipo === 'Point' && local(g.coordenada)[0]).toBeCloseTo(3, 3);
  });
  it('cobre rotação, inverter, escalar e matriz', () => {
    const v = aplicarConjuntos(base, [
      { tipo: 'rotacao', id: 'ang', elementos: ['a'] },
      { tipo: 'inverter', id: 'inv', elementos: ['a'], eixo: 'vertical' },
      { tipo: 'linear-escalar', id: 'f', elementos: ['a'] },
      { tipo: 'matriz-retangular', id: 'n', elemento: 'a', passo: 2, padrao: 3 }
    ]);
    if (!v.ok || !v.definicao) throw new Error(v.erros.join());
    expect(v.definicao.parametros).toHaveLength(4);
    const r = avaliarBloco(v.definicao, { guia: ponto(0, 0) });
    expect(r.ok && r.membros).toHaveLength(3);
  });
  it('recusa id repetido, elemento inexistente e entradas hostis sem lançar', () => {
    expect(aplicarConjuntos(base, [{ tipo: 'rotacao', id: 'a', elementos: ['a'] }, { tipo: 'rotacao', id: 'a', elementos: ['a'] }]).ok).toBe(false);
    expect(aplicarConjuntos(base, [{ tipo: 'rotacao', id: 'a', elementos: ['nao'] }]).ok).toBe(false);
    expect(aplicarConjuntos(null, []).ok).toBe(false);
    expect(aplicarConjuntos(base, [null as never]).ok).toBe(false);
    expect(conjuntoDeParametros({ tipo: 'zzz', id: 'q' } as never).ok).toBe(false);
    expect(base).not.toHaveProperty('parametros');
  });
});
