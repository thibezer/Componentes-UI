import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './ui-paleta-ferramentas';
import { UIPaletaFerramentas } from './ui-paleta-ferramentas';
import type { FerramentaItem } from './tipos';

const cast = (v: unknown) => v as FerramentaItem[];

describe('ui-paleta-ferramentas — entradas hostis', () => {
  let p: UIPaletaFerramentas;
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    p = document.createElement('ui-paleta-ferramentas') as UIPaletaFerramentas;
    document.body.appendChild(p);
  });
  afterEach(() => {
    p.remove();
    vi.restoreAllMocks();
  });

  it('itens null/primitivos na lista são ignorados sem lançar', () => {
    expect(() => {
      p.ferramentas = cast([null, undefined, 5, 'x', { id: 'a', rotulo: 'A' }]);
    }).not.toThrow();
    const botoes = p.shadowRoot!.querySelectorAll('.ui-ferr-btn');
    expect(botoes.length).toBe(1);
    expect(() => p.ativar('a')).not.toThrow();
    expect(p.valor).toBe('a');
  });

  it('itens null com modo-controlado não lançam', () => {
    p.setAttribute('modo-controlado', '');
    expect(() => {
      p.ferramentas = cast([null, { id: 'a', filhos: [null, { id: 'b' }] }]);
    }).not.toThrow();
    expect(() => p.ativar('b')).not.toThrow();
  });

  it('filhos que não é array não lança', () => {
    expect(() => {
      p.ferramentas = cast([{ id: 'a', filhos: 'abc' }, { id: 'b', filhos: 7 }, { id: 'c', filhos: { x: 1 } }]);
    }).not.toThrow();
    expect(() => p.ativar('b')).not.toThrow();
  });

  it('ativar com id não-string não lança', () => {
    p.ferramentas = [{ id: 'a' }];
    expect(() => p.ativar(123 as unknown as string)).not.toThrow();
    expect(() => p.ativar({} as unknown as string)).not.toThrow();
    expect(p.valor).toBe('');
  });

  it('atualizarItem com parcial null não lança', () => {
    p.ferramentas = [{ id: 'a' }];
    expect(() => p.atualizarItem('a', null as unknown as Partial<FerramentaItem>)).not.toThrow();
  });

  it('rótulo com HTML não vira marcação', () => {
    p.ferramentas = [{ id: 'a', rotulo: '<img src=x onerror=alert(1)>' }];
    expect(p.shadowRoot!.querySelector('.ui-paleta img')).toBeNull();
  });

  it('reconexão rápida não duplica listeners (um clique = um evento)', () => {
    p.ferramentas = [{ id: 'a' }, { id: 'b' }];
    const host = p.parentElement!;
    p.remove();
    host.appendChild(p);
    p.remove();
    host.appendChild(p);
    const fn = vi.fn();
    p.addEventListener('ui-ferramenta', fn);
    p.shadowRoot!.querySelector<HTMLButtonElement>('.ui-ferr-btn[data-id="a"]')!.click();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('10.000 ferramentas renderizam sem lançar', () => {
    const itens = Array.from({ length: 10000 }, (_, i) => ({ id: `f${i}` }));
    expect(() => {
      p.ferramentas = itens;
    }).not.toThrow();
  });
});

describe('ui-paleta-ferramentas — rótulo (tooltip) não fica preso', () => {
  let p: UIPaletaFerramentas;
  beforeEach(() => {
    vi.useFakeTimers();
    p = document.createElement('ui-paleta-ferramentas') as UIPaletaFerramentas;
    document.body.appendChild(p);
    p.ferramentas = [{ id: 'a', rotulo: 'Medir' }];
  });
  afterEach(() => {
    p.remove();
    vi.useRealTimers();
  });

  it('não aparece se o mouse sai antes do atraso terminar', () => {
    const btn = p.shadowRoot!.querySelector('.ui-ferr-btn')!;
    btn.dispatchEvent(new Event('pointerover', { bubbles: true }));
    btn.dispatchEvent(new Event('pointerout', { bubbles: true }));
    vi.advanceTimersByTime(500);
    expect(p.shadowRoot!.querySelector('.ui-ferr-tooltip--visivel')).toBeNull();
  });

  it('foco que não veio do teclado não abre o rótulo', () => {
    const btn = p.shadowRoot!.querySelector<HTMLButtonElement>('.ui-ferr-btn')!;
    vi.spyOn(btn, 'matches').mockImplementation((s: string) => s === ':focus');
    btn.dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(p.shadowRoot!.querySelector('.ui-ferr-tooltip--visivel')).toBeNull();
  });
});
