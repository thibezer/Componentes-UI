import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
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

describe('<ui-ribbon> — customização das abas', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('expõe part="aba", "aba-ativa" e "aba-contextual" nos botões de aba', () => {
    const r = document.createElement('ui-ribbon') as UIRibbon;
    r.abas = [
      { id: 'a', rotulo: 'Início', grupos: [] },
      { id: 'b', rotulo: 'Editar', contextual: true, grupos: [] }
    ];
    document.body.appendChild(r);

    const tabs = r.shadowRoot!.querySelectorAll('.ui-ribbon__aba');
    expect(tabs[0].getAttribute('part')).toBe('aba aba-ativa');
    expect(tabs[1].getAttribute('part')).toBe('aba aba-contextual');

    r.selecionarAba('b');
    const tabsAtualizadas = r.shadowRoot!.querySelectorAll('.ui-ribbon__aba');
    expect(tabsAtualizadas[0].getAttribute('part')).toBe('aba');
    expect(tabsAtualizadas[1].getAttribute('part')).toBe('aba aba-ativa aba-contextual');
  });

  it('usa tokens CSS customizáveis na altura do cabeçalho e das abas (sem altura rígida fixa)', () => {
    const css = fs.readFileSync(path.resolve(__dirname, 'ui-ribbon.css'), 'utf-8');

    expect(css).toContain('var(--ui-ribbon-cabecalho-altura, var(--ui-ribbon-abas-altura, var(--_ribbon-cabecalho-altura, 30px)))');
    expect(css).toContain('var(--ui-ribbon-aba-altura, auto)');
    expect(css).toContain('var(--ui-ribbon-aba-ativa-altura, var(--ui-ribbon-aba-altura, auto))');
    expect(css).toContain('var(--ui-ribbon-min-altura, 0)');
    expect(css).toContain('var(--ui-ribbon-recolhido-min-altura, 0)');
  });
});
