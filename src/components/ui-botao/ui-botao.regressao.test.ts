import { describe, it, expect, afterEach } from 'vitest';
import './ui-botao';

describe('ui-botao: atributo disabled alternado', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('remover o atributo disabled reabilita o botão (o callback do atributo não prende _formDisabled)', () => {
    const b = document.createElement('ui-botao') as any;
    b.setAttribute('disabled', '');
    document.body.appendChild(b);
    expect(b.shadowRoot.querySelector('button').disabled).toBe(true);
    b.removeAttribute('disabled');
    expect(b.disabled).toBe(false);
    expect(b.shadowRoot.querySelector('button').disabled).toBe(false);
  });
});

describe('ui-botao: atributos hostis', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  const criar = (attrs: Record<string, string>) => {
    const b = document.createElement('ui-botao') as any;
    Object.entries(attrs).forEach(([k, v]) => b.setAttribute(k, v));
    document.body.appendChild(b);
    return b.shadowRoot.querySelector('button') as HTMLButtonElement;
  };

  it('variante desconhecida ou com espaços/HTML cai em primario, sem injetar classes', () => {
    const btn = criar({ variante: 'x y "><img>' });
    expect(btn.className).toBe('ui-botao-primario ui-botao-primario--primario');
  });

  it('estado desconhecido é ignorado; estados válidos continuam aplicados', () => {
    expect(criar({ estado: 'foo bar' }).className).not.toMatch(/foo|bar/);
    document.body.innerHTML = '';
    expect(criar({ estado: 'hover' }).classList.contains('ui-botao-primario--hover')).toBe(true);
  });

  it('variante em caixa mista é aceita', () => {
    expect(criar({ variante: 'Destrutivo' }).classList.contains('ui-botao-primario--destrutivo')).toBe(true);
  });

  it('spinner decorativo fica oculto do leitor de tela', () => {
    const btn = criar({ carregando: '' });
    expect(btn.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
