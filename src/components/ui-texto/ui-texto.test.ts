import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import './ui-texto';

describe('UITexto', () => {
  let element: any;

  beforeEach(() => {
    element = document.createElement('ui-texto');
    document.body.appendChild(element);
  });

  afterEach(() => {
    if (document.body.contains(element)) document.body.removeChild(element);
  });

  it('deve registrar o custom element <ui-texto>', () => {
    expect(customElements.get('ui-texto')).toBeDefined();
  });

  it('deve renderizar tag semântica correta de acordo com a variante', () => {
    element.setAttribute('variante', 'h1');
    let innerTag = element.shadowRoot.querySelector('h1');
    expect(innerTag).not.toBeNull();

    element.setAttribute('variante', 'codigo');
    innerTag = element.shadowRoot.querySelector('code');
    expect(innerTag).not.toBeNull();
  });

  it('deve aplicar classes de cor, peso e alinhamento', () => {
    element.setAttribute('cor', 'primaria');
    element.setAttribute('peso', 'negrito');
    element.setAttribute('alinhamento', 'centro');

    const inner = element.shadowRoot.querySelector('.ui-texto');
    expect(inner.classList.contains('ui-texto--cor-primaria')).toBe(true);
    expect(inner.classList.contains('ui-texto--peso-negrito')).toBe(true);
    expect(inner.classList.contains('ui-texto--alinhamento-centro')).toBe(true);
  });

  it('deve utilizar fallback sem quebrar caso tag inválida ou insegura seja passada', () => {
    element.setAttribute('tag', '<script>');
    element.setAttribute('variante', 'h2');
    const inner = element.shadowRoot.querySelector('h2');
    expect(inner).not.toBeNull();
  });

  it('deve expor propriedades JS tipadas refletidas para atributos', () => {
    element.variante = 'h3';
    element.cor = 'destaque';
    element.peso = 'seminegrito';
    element.alinhamento = 'direita';
    element.truncar = true;
    element.inline = true;

    expect(element.getAttribute('variante')).toBe('h3');
    expect(element.variante).toBe('h3');
    expect(element.cor).toBe('destaque');
    expect(element.peso).toBe('seminegrito');
    expect(element.alinhamento).toBe('direita');
    expect(element.truncar).toBe(true);
    expect(element.inline).toBe(true);

    const inner = element.shadowRoot.querySelector('h3');
    expect(inner).not.toBeNull();
    expect(inner.classList.contains('ui-texto--cor-destaque')).toBe(true);
    expect(inner.classList.contains('ui-texto--peso-seminegrito')).toBe(true);
    expect(inner.classList.contains('ui-texto--alinhamento-direita')).toBe(true);
    expect(inner.classList.contains('ui-texto--truncar')).toBe(true);

    element.truncar = false;
    element.linhas = 4;
    expect(element.linhas).toBe(4);
    expect(inner.classList.contains('ui-texto--linhas')).toBe(true);

    element.linhas = null;
    element.cor = null;
    element.inline = false;
    expect(element.linhas).toBeNull();
    expect(element.cor).toBeNull();
    expect(element.hasAttribute('inline')).toBe(false);
  });
});
