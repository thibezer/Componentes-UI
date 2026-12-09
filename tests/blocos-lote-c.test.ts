import { describe, it, expect } from 'vitest';
import {
  validarDefinicao, avaliarBloco, itensDoInspetor, controlesDoBloco, valoresDoControle, type DefinicaoBloco
} from '../src/gerencigeo-canvas/blocos';
import type { GeometriaFeicao, Par } from '../src/gerencigeo-canvas/feature_types';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';

const ORIGEM: Par = [-23.55, -46.63];
const pl = ESPACO_GEOGRAFICO.planoLocal(ORIGEM);
const xy = (x: number, y: number): Par => pl.deXY([x, y]);
const local = (p: Par): Par => pl.paraXY(p);
const ponto: GeometriaFeicao = { tipo: 'Point', coordenada: xy(0, 0) };
function definir(bruta: Record<string, unknown>): DefinicaoBloco {
  const r = validarDefinicao(bruta);
  if (!r.ok || !r.definicao) throw new Error(r.erros.join('; '));
  return r.definicao;
}
const erros = (b: Record<string, unknown>): string => validarDefinicao(b).erros.join(' | ');
function gerar(def: DefinicaoBloco, guia: GeometriaFeicao, parametros?: Record<string, unknown>, xf?: Record<string, number>) {
  const r = avaliarBloco(def, { guia, parametros, xf });
  if (!r.ok) throw new Error(r.detalhe);
  return r;
}
const pts = (g: GeometriaFeicao): Par[] => (g.tipo === 'LineString' ? g.coordenadas : g.tipo === 'Polygon' ? g.aneis[0] : g.tipo === 'Point' ? [g.coordenada] : []).map(local);

describe('unidade do bloco', () => {
  const base = {
    nome: 'u', unidade: 'cm',
    parametros: [{ id: 'dx', tipo: 'linear', padrao: 50 }],
    elementos: [
      { id: 'linha', geometria: { tipo: 'LineString', coordenadas: [[0, 0], [0, 100]] } },
      { id: 'raio', geometria: { tipo: 'Circle', centro: [0, 0], raioMetros: 50 } }
    ],
    acoes: [{ tipo: 'mover', elementos: ['linha'], parametro: 'dx', direcao: [1, 0] }]
  };
  it('as medidas do bloco saem em metros', () => {
    const r = gerar(definir(base), ponto);
    const l = pts(r.membros.find((m) => m.elemento === 'linha')!.geometria);
    expect(l[0][0]).toBeCloseTo(0.5, 3);
    expect(l[1][1]).toBeCloseTo(1, 3);
    const c = r.membros.find((m) => m.elemento === 'raio')!.geometria;
    expect(c.tipo === 'Circle' && c.raioMetros).toBeCloseTo(0.5, 4);
  });
  it('deslocar-paralelo, variáveis da guia e fórmulas ficam na unidade do bloco', () => {
    const def = definir({
      nome: 'rua', guia: 'linha', unidade: 'cm',
      parametros: [{ id: 'comp', tipo: 'linear', padrao: 1, formula: '@comprimento' }],
      elementos: [{ id: 'lado', geometria: '@acao', nome: 'comp {comp:0}' }],
      acoes: [{ tipo: 'deslocar-paralelo', de: '@guia', distancia: 100, lados: ['esquerda'], gera: 'lado' }]
    });
    const r = gerar(def, { tipo: 'LineString', coordenadas: [xy(0, 0), xy(10, 0)] });
    expect(r.valores.comp).toBeCloseTo(1000, 0); // 10 m = 1000 cm
    expect(r.membros[0].nome).toBe('comp 1000');
    expect(pts(r.membros[0].geometria)[0][1]).toBeCloseTo(1, 2); // 100 cm = 1 m
  });
  it('km, mm, ft, in; recusa unidade desconhecida; padrão é metro', () => {
    for (const [u, f] of [['km', 1000], ['mm', 0.001], ['ft', 0.3048], ['in', 0.0254]] as const) {
      const r = gerar(definir({ ...base, unidade: u, parametros: [], acoes: [] }), ponto);
      const l = pts(r.membros[0].geometria);
      expect(l[1][1]).toBeCloseTo(100 * f, 3);
    }
    expect(erros({ ...base, unidade: 'jardas' })).toMatch(/unidade/);
    expect(definir({ ...base, unidade: undefined }).unidade).toBe('m');
  });
});

describe('parâmetros Point, Polar e XY', () => {
  const comXY = {
    nome: 'caixa',
    parametros: [{ id: 'tam', tipo: 'xy', padrao: [4, 3], min: 1, max: 20, rotulo: 'Tamanho' }],
    elementos: [{ id: 'topo', geometria: { tipo: 'Point', coordenada: [0, 0] } }],
    acoes: [{ tipo: 'mover', elementos: ['topo'], parametro: 'tam_x', direcao: [1, 0] }, { tipo: 'mover', elementos: ['topo'], parametro: 'tam_y', direcao: [0, 1] }]
  };
  it('xy vira dois lineares com controle', () => {
    const d = definir(comXY);
    expect(d.parametros.map((p) => p.id)).toEqual(['tam_x', 'tam_y']);
    expect(d.controles).toEqual([{ id: 'tam', tipo: 'xy', ids: ['tam_x', 'tam_y'], rotulo: 'Tamanho' }]);
    const r = gerar(d, ponto, { tam_x: 10 });
    const p = pts(r.membros[0].geometria)[0];
    expect(p[0]).toBeCloseTo(10, 2);
    expect(p[1]).toBeCloseTo(3, 2);
    gerar(d, ponto, { tam_x: 999 }); // saneado pelo max, sem lançar
    expect(gerar(d, ponto, { tam_x: 999 }).valores.tam_x).toBe(20);
  });
  it('polar vira distância + ângulo; ponto vira x e y', () => {
    const d = definir({
      nome: 'b', parametros: [{ id: 'braco', tipo: 'polar', padrao: { distancia: 5, angulo: 90 }, min: 0, max: 50 }, { id: 'p', tipo: 'ponto', padrao: [1, 2] }],
      elementos: [{ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] } }]
    });
    expect(d.parametros.map((p) => p.id)).toEqual(['braco_dist', 'braco_ang', 'p_x', 'p_y']);
    expect(d.controles?.map((c) => c.tipo)).toEqual(['polar', 'ponto']);
    expect(gerar(d, ponto).valores).toMatchObject({ braco_dist: 5, braco_ang: 90, p_x: 1, p_y: 2 });
  });
  it('revalidar o resultado não muda nada (idempotente)', () => {
    const d = definir(comXY);
    const d2 = definir(d as unknown as Record<string, unknown>);
    expect(d2.parametros).toEqual(d.parametros);
    expect(d2.controles).toEqual(d.controles);
  });
  it('recusa colisão de id, padrão inválido e controle que cita parâmetro inexistente', () => {
    expect(erros({ ...comXY, parametros: [...comXY.parametros, { id: 'tam_x', tipo: 'linear', padrao: 1 }] })).toMatch(/repetido/);
    expect(erros({ ...comXY, parametros: [{ id: 'tam', tipo: 'xy', padrao: 'a' }] })).toMatch(/padrao/);
    expect(erros({ ...comXY, parametros: [{ id: 'tam', tipo: 'xy', padrao: [30, 3], max: 20 }] })).toMatch(/fora de min\/max/);
    expect(erros({ nome: 'x', parametros: [], controles: [{ id: 'c', tipo: 'xy', ids: ['a', 'b'] }] })).toMatch(/controle/);
  });
  it('posição do controle no mapa acompanha a rotação; arrastar devolve os valores', () => {
    const d = definir(comXY);
    const xf = { rotacao: 90 };
    const c = controlesDoBloco(d, ponto, { parametros: { tam_x: 6, tam_y: 2 }, xf })[0];
    const l = local(c.coordenada);
    expect(l[0]).toBeCloseTo(-2, 2); // (6, 2) girado 90° = (-2, 6)
    expect(l[1]).toBeCloseTo(6, 2);
    const v = valoresDoControle(d, 'tam', ponto, c.coordenada, { xf })!;
    expect(v.tam_x).toBeCloseTo(6, 2);
    expect(v.tam_y).toBeCloseTo(2, 2);
  });
  it('polar: arrastar o ponto dá distância e ângulo', () => {
    const d = definir({ nome: 'b', parametros: [{ id: 'br', tipo: 'polar', padrao: { distancia: 1, angulo: 0 } }], elementos: [{ id: 'a', geometria: { tipo: 'Point', coordenada: [0, 0] } }] });
    const v = valoresDoControle(d, 'br', ponto, xy(0, 7))!;
    expect(v.br_dist).toBeCloseTo(7, 2);
    expect(v.br_ang).toBeCloseTo(90, 2);
    expect(valoresDoControle(d, 'br', ponto, xy(0, 0))).toBeNull(); // sem direção
  });
  it('entradas hostis não lançam; o inspetor lista os escalares', () => {
    const d = definir(comXY);
    expect(valoresDoControle(d, 'nao', ponto, xy(1, 1))).toBeNull();
    expect(valoresDoControle(d, 'tam', null as never, xy(1, 1))).toBeNull();
    expect(valoresDoControle(d, 'tam', ponto, [NaN, 0])).toBeNull();
    expect(controlesDoBloco(d, null as never, {})).toEqual([]);
    expect(itensDoInspetor(d, {}).map((i) => i.id)).toEqual(['bloco.param.tam_x', 'bloco.param.tam_y']);
  });
});

describe('Stretch e Polar Stretch', () => {
  const retangulo = { tipo: 'Polygon', aneis: [[[0, 0], [10, 0], [10, 4], [0, 4]]] };
  const base = (acao: Record<string, unknown>, extra: Record<string, unknown> = {}) => definir({
    nome: 's', parametros: [{ id: 'mais', tipo: 'linear', padrao: 5 }, { id: 'ang', tipo: 'rotacao', padrao: 90 }],
    elementos: [{ id: 'caixa', geometria: retangulo, ...extra }], acoes: [acao]
  });
  const larg = (g: GeometriaFeicao): number => { const xs = pts(g).map((p) => p[0]); return Math.max(...xs) - Math.min(...xs); };
  it('esticar move só os vértices da janela', () => {
    const d = base({ tipo: 'esticar', elementos: ['caixa'], janela: [9, -1, 11, 5], dx: 'mais' });
    const r = gerar(d, ponto);
    expect(larg(r.membros[0].geometria)).toBeCloseTo(15, 2);
    const ys = pts(r.membros[0].geometria).map((p) => p[1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(4, 2);
  });
  it('a janela vale no referencial do bloco, também com a instância girada', () => {
    const d = base({ tipo: 'esticar', elementos: ['caixa'], janela: [9, -1, 11, 5], dx: 'mais' });
    const r = gerar(d, ponto, undefined, { rotacao: 90 });
    const p = pts(r.membros[0].geometria);
    const ys = p.map((q) => q[1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(15, 2); // esticou ao longo do eixo girado
  });
  it('esticar sem vértice na janela não muda nada; elemento fixo é ignorado', () => {
    expect(larg(gerar(base({ tipo: 'esticar', elementos: ['caixa'], janela: [50, 50, 60, 60], dx: 3 }), ponto).membros[0].geometria)).toBeCloseTo(10, 2);
    const fixo = base({ tipo: 'esticar', elementos: ['caixa'], janela: [9, -1, 11, 5], dx: 3 }, { fixo: true });
    expect(larg(gerar(fixo, ponto).membros[0].geometria)).toBeCloseTo(10, 2);
  });
  it('esticar-polar gira os vértices da janela em torno da base e soma a distância', () => {
    const d = definir({
      nome: 'p', parametros: [{ id: 'ang', tipo: 'rotacao', padrao: 90 }],
      elementos: [{ id: 'l', geometria: { tipo: 'LineString', coordenadas: [[0, 0], [10, 0]] } }],
      acoes: [{ tipo: 'esticar-polar', elementos: ['l'], janela: [5, -1, 11, 1], base: [0, 0], angulo: 'ang', distancia: 2 }]
    });
    const p = pts(gerar(d, ponto).membros[0].geometria);
    expect(p[0][0]).toBeCloseTo(0, 3);
    expect(p[1][0]).toBeCloseTo(0, 2);
    expect(p[1][1]).toBeCloseTo(12, 2); // 10 + 2 de distância, girado 90°
  });
  it('valida janela, elementos e expressões', () => {
    const ok = { tipo: 'esticar', elementos: ['caixa'], janela: [0, 0, 1, 1], dx: 1 };
    const e = (a: Record<string, unknown>): string => erros({ nome: 'x', elementos: [{ id: 'caixa', geometria: retangulo }], acoes: [a] });
    expect(e(ok)).toBe('');
    expect(e({ ...ok, janela: [0, 0, 1] })).toMatch(/janela/);
    expect(e({ ...ok, janela: [0, 0, NaN, 1] })).toMatch(/janela/);
    expect(e({ ...ok, elementos: ['nao'] })).toMatch(/esticar/);
    expect(e({ ...ok, dx: undefined })).toMatch(/dx ou dy/);
    expect(e({ ...ok, dx: {} })).toMatch(/esticar/);
    expect(e({ tipo: 'esticar-polar', elementos: ['caixa'], janela: [0, 0, 1, 1] })).toMatch(/distancia ou angulo/);
    expect(e({ tipo: 'esticar-polar', elementos: ['caixa'], janela: [1, 1, 0, 0], angulo: 10 })).toBe(''); // janela é normalizada
  });
});
