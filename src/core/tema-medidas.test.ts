// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  normalizarDensidade,
  definirTemaMedidas,
  lerTemaMedidas,
  limparTemaMedidas,
  EVENTO_TEMA_MEDIDAS
} from './tema-medidas';

afterEach(() => limparTemaMedidas());

describe('normalizarDensidade', () => {
  it('reconhece nomes e sinônimos; lixo vira null', () => {
    expect(normalizarDensidade('compacta')).toBe('compacta');
    expect(normalizarDensidade(' SM ')).toBe('compacta');
    expect(normalizarDensidade('padrão')).toBe('padrao');
    expect(normalizarDensidade('lg')).toBe('confortavel');
    expect(normalizarDensidade('relaxada')).toBe('confortavel');
    for (const ruim of [null, undefined, '', 'xx', '__proto__', 'constructor']) {
      expect(normalizarDensidade(ruim as string)).toBeNull();
    }
  });
});

describe('definirTemaMedidas / lerTemaMedidas', () => {
  it('aplica densidade no <html> por padrão e lê de volta', () => {
    definirTemaMedidas({ densidade: 'compacta' });
    expect(document.documentElement.getAttribute('data-densidade')).toBe('compacta');
    expect(lerTemaMedidas()).toEqual({ densidade: 'compacta', altura: null, raio: null });
  });

  it('altura e raio explícitos viram variáveis inline, limitados e validados', () => {
    definirTemaMedidas({ altura: 40, raio: '8px' });
    const s = document.documentElement.style;
    expect(s.getPropertyValue('--ui-campo-altura')).toBe('40px');
    expect(s.getPropertyValue('--ui-raio-borda')).toBe('8px');
    definirTemaMedidas({ altura: 9999, raio: 9999 });
    expect(s.getPropertyValue('--ui-campo-altura')).toBe('200px');
    expect(s.getPropertyValue('--ui-raio-borda')).toBe('48px');
  });

  it('entradas hostis são ignoradas sem lançar e sem sujar o estilo', () => {
    expect(() => definirTemaMedidas({ densidade: 'x', altura: 'calc(1px)', raio: -3 } as never)).not.toThrow();
    expect(() => definirTemaMedidas(null as never)).not.toThrow();
    const s = document.documentElement.style;
    expect(s.getPropertyValue('--ui-campo-altura')).toBe('');
    expect(s.getPropertyValue('--ui-raio-borda')).toBe('');
    expect(document.documentElement.hasAttribute('data-densidade')).toBe(false);
  });

  it('funciona em um contêiner (escopo) sem tocar no <html>', () => {
    const caixa = document.createElement('div');
    definirTemaMedidas({ densidade: 'confortavel' }, caixa);
    expect(caixa.getAttribute('data-densidade')).toBe('confortavel');
    expect(document.documentElement.hasAttribute('data-densidade')).toBe(false);
  });

  it('chamar de novo troca os valores e null remove o que foi escrito', () => {
    definirTemaMedidas({ densidade: 'compacta', altura: 30 });
    definirTemaMedidas({ densidade: 'confortavel', altura: null });
    expect(document.documentElement.getAttribute('data-densidade')).toBe('confortavel');
    expect(document.documentElement.style.getPropertyValue('--ui-campo-altura')).toBe('');
  });

  it('preserva variável inline do consumidor que não escrevemos', () => {
    document.documentElement.style.setProperty('--ui-campo-altura', '31px');
    definirTemaMedidas({ densidade: 'compacta' });
    expect(document.documentElement.style.getPropertyValue('--ui-campo-altura')).toBe('31px');
    document.documentElement.style.removeProperty('--ui-campo-altura');
  });

  it('emite evento com o estado resultante', () => {
    const ouvinte = vi.fn();
    document.addEventListener(EVENTO_TEMA_MEDIDAS, ouvinte);
    definirTemaMedidas({ densidade: 'padrao' });
    document.removeEventListener(EVENTO_TEMA_MEDIDAS, ouvinte);
    expect(ouvinte).toHaveBeenCalledTimes(1);
    expect((ouvinte.mock.calls[0][0] as CustomEvent).detail.densidade).toBe('padrao');
  });
});

describe('presets CSS (spacing.css)', () => {
  const css = fs.readFileSync(path.resolve(__dirname, '../tokens/spacing.css'), 'utf-8');
  it.each(['compacta', 'padrao', 'confortavel'])('define o preset %s com altura e escala', (d) => {
    const i = css.indexOf(`[data-densidade="${d}"]`);
    expect(i).toBeGreaterThan(-1);
    const bloco = css.slice(css.indexOf('{', i), css.indexOf('}', i));
    for (const v of ['--ui-altura-sm', '--ui-altura-md', '--ui-altura-lg', '--ui-campo-altura', '--ui-espaco-sm']) {
      expect(bloco).toContain(v);
    }
  });
});
