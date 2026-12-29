import { describe, it, expect, afterEach } from 'vitest';
import './ui-paineis';

function criar(html: string, ativo?: string): any {
  const el = document.createElement('ui-paineis');
  if (ativo !== undefined) el.setAttribute('ativo', ativo);
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
}

const TRES = '<div data-painel="geral"></div><div data-painel="texto"></div><div data-painel="cor"></div>';
const visiveis = (el: Element) =>
  Array.from(el.children).filter((c) => c.hasAttribute('data-painel-ativo')).map((c) => c.getAttribute('data-painel'));
const inertes = (el: Element) =>
  Array.from(el.children).filter((c) => c.hasAttribute('inert')).map((c) => c.getAttribute('data-painel'));

describe('UIPaineis', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('mostra o primeiro painel por padrão e deixa os outros inertes', () => {
    const el = criar(TRES);
    expect(visiveis(el)).toEqual(['geral']);
    expect(inertes(el)).toEqual(['texto', 'cor']);
  });

  it('troca o painel pelo atributo ou pela propriedade', () => {
    const el = criar(TRES, 'texto');
    expect(visiveis(el)).toEqual(['texto']);
    el.ativo = 'cor';
    expect(visiveis(el)).toEqual(['cor']);
    expect(inertes(el)).toEqual(['geral', 'texto']);
  });

  it('cai no primeiro painel quando o nome não existe', () => {
    expect(visiveis(criar(TRES, 'nada'))).toEqual(['geral']);
  });

  it('não quebra sem filhos', () => {
    expect(() => criar('', 'geral')).not.toThrow();
  });

  it('atualiza quando um painel é acrescentado', () => {
    const el = criar('<div data-painel="geral"></div>', 'cor');
    el.insertAdjacentHTML('beforeend', '<div data-painel="cor"></div>');
    el.shadowRoot.querySelector('slot').dispatchEvent(new Event('slotchange'));
    expect(visiveis(el)).toEqual(['cor']);
  });
});
