import { describe, it, expect, afterEach, vi } from 'vitest';
import './ui-ribbon';
import { UIRibbon } from './ui-ribbon';

/** Entradas hostis: o ribbon nunca pode estourar exceção com `abas` malformadas. */
describe('<ui-ribbon> — robustez com abas malformadas', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  const montar = (modoControlado: boolean) => {
    const r = document.createElement('ui-ribbon') as UIRibbon;
    if (modoControlado) r.setAttribute('modo-controlado', '');
    document.body.appendChild(r);
    return r;
  };

  for (const controlado of [false, true]) {
    const sufixo = controlado ? ' (modo controlado)' : '';

    it(`aba sem "grupos" não quebra${sufixo}`, () => {
      const r = montar(controlado);
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const hostil = [{ id: 'a', rotulo: 'A' }, { id: 'b', rotulo: 'B', grupos: null }] as unknown as UIRibbon['abas'];
      expect(() => (r.abas = hostil)).not.toThrow();
      expect(r.shadowRoot!.querySelectorAll('.ui-ribbon__aba').length).toBe(2);
      expect(() => r.selecionarAba('b')).not.toThrow();
    });

    it(`grupo sem "itens" não quebra${sufixo}`, () => {
      const r = montar(controlado);
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const hostil = [{ id: 'a', rotulo: 'A', grupos: [{ id: 'g', rotulo: 'G' }] }] as unknown as UIRibbon['abas'];
      expect(() => (r.abas = hostil)).not.toThrow();
      expect(() => r.atualizarItem('x', { rotulo: 'Y' })).not.toThrow();
    });

    it(`elementos nulos/inválidos dentro de abas/grupos/itens são ignorados${sufixo}`, () => {
      const r = montar(controlado);
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const hostil = [
        null,
        42,
        { id: 'a', rotulo: 'A', grupos: [null, { id: 'g', rotulo: 'G', itens: [null, undefined, { id: 'i', rotulo: 'I', tipo: 'ferramenta' }] }] }
      ] as unknown as UIRibbon['abas'];
      expect(() => (r.abas = hostil)).not.toThrow();
      expect(r.shadowRoot!.querySelectorAll('.ui-ribbon__aba').length).toBe(1);
      expect(r.shadowRoot!.querySelectorAll('.ui-ferr-btn').length).toBe(1);
    });
  }

  it('abas não-array vira lista vazia', () => {
    const r = montar(false);
    expect(() => (r.abas = 'x' as unknown as UIRibbon['abas'])).not.toThrow();
    expect(r.abas).toEqual([]);
  });
});
