import { describe, it, expect, afterEach } from 'vitest';
import './ui-lista-flutuante';
import type { UIListaFlutuante } from './ui-lista-flutuante';

afterEach(() => { document.body.innerHTML = ''; });

function criar(valor = ''): UIListaFlutuante {
  const el = document.createElement('ui-lista-flutuante') as UIListaFlutuante;
  if (valor) el.setAttribute('value', valor);
  el.itens = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }];
  document.body.appendChild(el);
  return el;
}
const sr = (el: UIListaFlutuante) => el.shadowRoot!;
const itens = (el: UIListaFlutuante) => Array.from(sr(el).querySelectorAll<HTMLElement>('.ui-lista-flutuante__item'));
const tecla = (alvo: Element, key: string) => alvo.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));

describe('ui-lista-flutuante: revisão', () => {
  it('formReset volta ao valor inicial mesmo depois de mover o elemento no DOM', () => {
    const el = criar('a');
    el.value = 'c';
    const outro = document.createElement('div');
    document.body.appendChild(outro);
    outro.appendChild(el); // desconecta e reconecta com value="c" no atributo
    el.formResetCallback();
    expect(el.value).toBe('a');
  });

  it('input dispara antes de change, como no <select> nativo', () => {
    const el = criar();
    const ordem: string[] = [];
    el.addEventListener('input', () => ordem.push('input'));
    el.addEventListener('change', () => ordem.push('change'));
    el.abrir();
    itens(el)[1].click();
    expect(ordem).toEqual(['input', 'change']);
    expect(el.value).toBe('b');
  });

  it('abrir com Enter e descer entra pelo item selecionado; Home/End percorrem a lista', () => {
    const el = criar('b');
    const gatilho = sr(el).querySelector('.ui-lista-flutuante__gatilho') as HTMLElement;
    tecla(gatilho, 'Enter');
    tecla(gatilho, 'ArrowDown');
    expect(sr(el).activeElement).toBe(itens(el)[1]);
    const conteudo = sr(el).querySelector('.ui-lista-flutuante__conteudo')!;
    tecla(conteudo, 'End');
    expect(sr(el).activeElement).toBe(itens(el)[2]);
    tecla(conteudo, 'Home');
    expect(sr(el).activeElement).toBe(itens(el)[0]);
  });

  it('Escape no gatilho fecha; Tab dentro da lista fecha', () => {
    const el = criar();
    const gatilho = sr(el).querySelector('.ui-lista-flutuante__gatilho') as HTMLElement;
    el.abrir();
    tecla(gatilho, 'Escape');
    expect(el.hasAttribute('aberta')).toBe(false);
    el.abrir();
    tecla(gatilho, 'ArrowDown');
    tecla(sr(el).querySelector('.ui-lista-flutuante__conteudo')!, 'Tab');
    expect(el.hasAttribute('aberta')).toBe(false);
  });

  it('escolher pelo teclado devolve o foco ao gatilho', () => {
    const el = criar();
    const gatilho = sr(el).querySelector('.ui-lista-flutuante__gatilho') as HTMLElement;
    tecla(gatilho, 'Enter');
    tecla(gatilho, 'ArrowDown');
    tecla(sr(el).querySelector('.ui-lista-flutuante__conteudo')!, 'Enter');
    expect(el.value).toBe('a');
    expect(sr(el).activeElement).toBe(gatilho);
  });

  it('busca por digitação (typeahead) navega para a opção correspondente ignorando desabilitadas', () => {
    const el = document.createElement('ui-lista-flutuante') as UIListaFlutuante;
    el.itens = [
      { id: '1', label: 'Abacaxi' },
      { id: '2', label: 'Banana', desabilitado: true },
      { id: '3', label: 'Bergamota' },
      { id: '4', label: 'Caju' }
    ];
    document.body.appendChild(el);
    el.abrir();
    const conteudo = sr(el).querySelector('.ui-lista-flutuante__conteudo')!;
    tecla(conteudo, 'b');
    expect(sr(el).activeElement?.getAttribute('data-id')).toBe('3');
    tecla(conteudo, 'c');
    expect(sr(el).activeElement?.getAttribute('data-id')).toBe('4');
  });

  it('remover todos os <option> filhos limpa a lista renderizada', () => {
    const el = document.createElement('ui-lista-flutuante') as UIListaFlutuante;
    el.innerHTML = '<option value="1">Um</option><option value="2">Dois</option>';
    document.body.appendChild(el);
    expect(itens(el).length).toBe(2);
    el.innerHTML = '';
    el.carregarItensFilhos();
    expect(itens(el).length).toBe(0);
    expect(el.itens.length).toBe(0);
  });

  it('disabled e required dinâmicos fecham a lista aberta e atualizam validade/rótulo', () => {
    const el = document.createElement('ui-lista-flutuante') as UIListaFlutuante;
    el.setAttribute('label', 'Cidade');
    el.setAttribute('texto-padrao', 'Escolha');
    el.itens = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }];
    document.body.appendChild(el);
    el.setAttribute('required', '');
    expect(sr(el).querySelector('.ui-lista-flutuante__asterisco')).not.toBeNull();
    expect(el.checkValidity()).toBe(false);

    el.abrir();
    expect(el.hasAttribute('aberta')).toBe(true);
    el.setAttribute('disabled', '');
    expect(el.hasAttribute('aberta')).toBe(false);
    expect(el.checkValidity()).toBe(true);
  });

  it('resiste a entradas hostis (null/undefined/removeAttribute) e reconexões no DOM sem vazar eventos', () => {
    const el = criar('a');
    expect(() => {
      el.value = null as any;
      el.itens = null as any;
      el.removeAttribute('value');
    }).not.toThrow();
    expect(el.value).toBe('');
    expect(el.itens).toEqual([]);

    el.itens = [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }];
    el.remove();
    document.body.appendChild(el);
    let disparos = 0;
    el.addEventListener('ui-selecionar', () => { disparos++; });
    el.abrir();
    itens(el)[1].click();
    expect(disparos).toBe(1);
    expect(el.value).toBe('y');
  });
});
