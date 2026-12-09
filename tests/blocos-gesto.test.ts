import { describe, it, expect } from 'vitest';
import {
  deslocamentoDoGesto, anguloDoGesto, fatorDoGesto, efeitoDoGesto, origemDaGuia
} from '../src/gerencigeo-canvas/blocos';
import type { GeometriaFeicao, Par } from '../src/gerencigeo-canvas/feature_types';
import { ESPACO_GEOGRAFICO } from '../src/gerencigeo-canvas/espaco/espaco_geografico';

const ORIGEM: Par = [-23.55, -46.63];
const pl = ESPACO_GEOGRAFICO.planoLocal(ORIGEM);
const xy = (x: number, y: number): Par => pl.deXY([x, y]);
const local = (p: Par): Par => pl.paraXY(p);
const ponto: GeometriaFeicao = { tipo: 'Point', coordenada: xy(0, 0) };

describe('gesto de bloco (L2 puro)', () => {
  it('deslocamento em metros', () => {
    const d = deslocamentoDoGesto(xy(0, 0), xy(30, -40))!;
    expect(d.lesteM).toBeCloseTo(30, 2);
    expect(d.norteM).toBeCloseTo(-40, 2);
  });
  it('ângulo: 90° anti-horário, normalizado e com passo', () => {
    expect(anguloDoGesto(xy(0, 0), xy(10, 0), xy(0, 10))).toBeCloseTo(90, 3);
    expect(anguloDoGesto(xy(0, 0), xy(10, 0.1), xy(10, -0.1))).toBeCloseTo(-1.146, 2);
    expect(anguloDoGesto(xy(0, 0), xy(10, 0), xy(10, 3), { passoGraus: 15 })).toBe(15);
    expect(anguloDoGesto(xy(0, 0), xy(-10, -0.001), xy(-10, 0.001))).not.toBeNull();
  });
  it('ângulo e fator sem sentido viram null', () => {
    expect(anguloDoGesto(xy(0, 0), xy(0, 0), xy(5, 5))).toBeNull();
    expect(anguloDoGesto(xy(0, 0), xy(5, 5), xy(0, 0))).toBeNull();
    expect(fatorDoGesto(xy(0, 0), xy(0, 0), xy(5, 5))).toBeNull();
    expect(fatorDoGesto([NaN, 0], xy(1, 1), xy(2, 2))).toBeNull();
  });
  it('fator: razão das distâncias, limitado', () => {
    expect(fatorDoGesto(xy(0, 0), xy(10, 0), xy(0, 20))).toBeCloseTo(2, 3);
    expect(fatorDoGesto(xy(0, 0), xy(10, 0), xy(0.0001, 0))).toBe(0.01);
    expect(fatorDoGesto(xy(0, 0), xy(1, 0), xy(1e6, 0), { escalaMax: 50 })).toBe(50);
  });
  it('efeito: mover desloca qualquer guia; girar e escalar só o ponto', () => {
    const linha: GeometriaFeicao = { tipo: 'LineString', coordenadas: [xy(0, 0), xy(10, 0)] };
    const m = efeitoDoGesto('mover', linha, undefined, xy(0, 0), xy(5, 5))!;
    expect(m.guia?.tipo === 'LineString' && local(m.guia.coordenadas[1])[0]).toBeCloseTo(15, 2);
    expect(efeitoDoGesto('girar', linha, undefined, xy(1, 0), xy(0, 1))).toBeNull();
    expect(efeitoDoGesto('escalar', linha, undefined, xy(1, 0), xy(0, 2))).toBeNull();
    const g = efeitoDoGesto('girar', ponto, { rotacao: 350 }, xy(10, 0), xy(0, 10))!;
    expect(g.xf?.rotacao).toBeCloseTo(80, 3);
    const e = efeitoDoGesto('escalar', ponto, { escalaX: 2, escalaY: 2 }, xy(10, 0), xy(0, 30))!;
    expect(e.xf?.escalaX).toBeCloseTo(6, 3);
  });
  it('entradas hostis não lançam', () => {
    expect(efeitoDoGesto('mover', null as never, undefined, [NaN, 0], [0, 0])).toBeNull();
    expect(efeitoDoGesto('zzz' as never, ponto, undefined, xy(1, 1), xy(2, 2))).toBeNull();
    expect(origemDaGuia({ tipo: 'Polygon', aneis: [] })).toBeNull();
    expect(origemDaGuia(null as never)).toBeNull();
    expect(deslocamentoDoGesto(null as never, xy(0, 0))).toBeNull();
  });
});
