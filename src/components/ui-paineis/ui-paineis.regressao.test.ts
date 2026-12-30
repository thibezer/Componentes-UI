import { describe, it, expect, afterEach } from 'vitest';
import './ui-paineis';

const trocarSlot = (el: any) => el.shadowRoot.querySelector('slot').dispatchEvent(new Event('slotchange'));

describe('UIPaineis regressão', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('preserva o inert que a aplicação colocou num painel', () => {
    document.body.innerHTML = '<ui-paineis><div data-painel="a" inert></div><div data-painel="b"></div></ui-paineis>';
    const el: any = document.body.firstElementChild;
    el.ativo = 'b';
    el.ativo = 'a';
    expect(el.children[0].hasAttribute('inert')).toBe(true);
    expect(el.children[1].hasAttribute('inert')).toBe(true);
  });

  it('devolve o painel retirado sem os atributos do componente', () => {
    document.body.innerHTML = '<ui-paineis><div data-painel="a"></div><div data-painel="b"></div></ui-paineis>';
    const el: any = document.body.firstElementChild;
    const retirado = el.children[1];
    document.body.appendChild(retirado);
    trocarSlot(el);
    expect(retirado.hasAttribute('inert')).toBe(false);
    expect(retirado.hasAttribute('data-painel-ativo')).toBe(false);
  });
});
