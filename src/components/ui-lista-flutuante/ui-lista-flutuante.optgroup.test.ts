import { describe, it, expect, afterEach, vi } from 'vitest';
import './ui-lista-flutuante';

describe('ui-select: <optgroup>', () => {
  let el: any;
  afterEach(() => el?.remove());

  const montar = (html: string, atributos = '') => {
    document.body.insertAdjacentHTML('beforeend', `<ui-select ${atributos}>${html}</ui-select>`);
    el = document.body.lastElementChild;
    el.carregarItensFilhos();
    return el;
  };
  const tecla = (alvo: Element, key: string) => alvo.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const abrirEEntrar = () => {
    tecla(el.button, 'ArrowDown');
    tecla(el.button, 'ArrowDown');
  };
  const focado = () => el.shadowRoot.activeElement?.getAttribute('data-id');

  const HTML = `
    <optgroup label="Frutas"><option value="a">Maçã</option><option value="b">Pera</option></optgroup>
    <optgroup label="Legumes"><option value="c">Cenoura</option><option value="d">Nabo</option></optgroup>`;

  it('desenha um cabeçalho por grupo, com role=group e aria-labelledby', () => {
    montar(HTML);
    const grupos = el.shadowRoot.querySelectorAll('li[role="group"]');
    expect(grupos.length).toBe(2);
    const rotulo = grupos[0].querySelector('.ui-lista-flutuante__grupo-rotulo');
    expect(rotulo.textContent).toBe('Frutas');
    expect(grupos[0].getAttribute('aria-labelledby')).toBe(rotulo.id);
    expect(el.shadowRoot.querySelectorAll('li[role="option"]').length).toBe(4);
  });

  it('preserva a ordem e guarda o grupo em cada item', () => {
    montar(`<option value="x">Solta</option>${HTML}`);
    expect(el.itens.map((i: any) => i.id)).toEqual(['x', 'a', 'b', 'c', 'd']);
    expect(el.itens.map((i: any) => i.grupo ?? null)).toEqual([null, 'Frutas', 'Frutas', 'Legumes', 'Legumes']);
    const ids = Array.from(el.shadowRoot.querySelectorAll('li[role="option"]')).map((l: any) => l.dataset.id);
    expect(ids).toEqual(['x', 'a', 'b', 'c', 'd']);
  });

  it('dois optgroup com o mesmo rótulo continuam grupos distintos', () => {
    montar('<optgroup label="G"><option value="1">1</option></optgroup><optgroup label="G"><option value="2">2</option></optgroup>');
    expect(el.shadowRoot.querySelectorAll('li[role="group"]').length).toBe(2);
  });

  it('teclado pula cabeçalhos: setas, Home e End só param em opções', () => {
    montar(HTML);
    abrirEEntrar();
    expect(focado()).toBe('a');
    tecla(el.content, 'ArrowDown');
    expect(focado()).toBe('b');
    tecla(el.content, 'ArrowDown');
    expect(focado()).toBe('c');
    tecla(el.content, 'End');
    expect(focado()).toBe('d');
    tecla(el.content, 'Home');
    expect(focado()).toBe('a');
    tecla(el.content, 'ArrowUp');
    expect(focado()).toBe('d');
  });

  it('Enter seleciona a opção focada (não o índice bruto)', () => {
    montar(HTML);
    abrirEEntrar();
    tecla(el.content, 'ArrowDown');
    tecla(el.content, 'ArrowDown');
    tecla(el.content, 'Enter');
    expect(el.value).toBe('c');
  });

  it('optgroup[disabled] desabilita as opções do grupo (teclado e clique)', () => {
    montar(`<optgroup label="Frutas" disabled><option value="a">Maçã</option></optgroup><optgroup label="Legumes"><option value="c">Cenoura</option></optgroup>`, 'texto-padrao="Escolha"');
    expect(el.itens.map((i: any) => !!i.desabilitado)).toEqual([true, false]);
    const desab = el.shadowRoot.querySelector('li[data-id="a"]');
    expect(desab.getAttribute('aria-disabled')).toBe('true');
    desab.click();
    expect(el.value).toBe('');
    abrirEEntrar();
    expect(focado()).toBe('c');
  });

  it('sem optgroup a saída é a lista plana de sempre', () => {
    montar('<option value="a">A</option><option value="b">B</option>');
    expect(el.shadowRoot.querySelector('li[role="group"]')).toBeNull();
    expect(el.shadowRoot.querySelector('ul.ui-lista-flutuante__lista').children.length).toBe(2);
  });

  it('rótulo do grupo com HTML vira texto', () => {
    montar('<optgroup label="<b>x</b>"><option value="a">A</option></optgroup>');
    const r = el.shadowRoot.querySelector('.ui-lista-flutuante__grupo-rotulo');
    expect(r.textContent).toBe('<b>x</b>');
    expect(r.querySelector('b')).toBeNull();
  });
});

describe('ui-select: valor inicial como o <select> nativo', () => {
  let el: any;
  afterEach(() => el?.remove());

  const montar = (html: string, atributos = '') => {
    document.body.insertAdjacentHTML('beforeend', `<ui-select ${atributos}>${html}</ui-select>`);
    el = document.body.lastElementChild;
    el.carregarItensFilhos();
    return el;
  };
  const OPCOES = '<option value="a">A</option><option value="b">B</option><option value="c">C</option>';

  it('sem selected, value nem texto-padrão: 1ª opção', () => {
    montar(OPCOES);
    expect(el.value).toBe('a');
    expect(el.shadowRoot.querySelector('.ui-lista-flutuante__texto').textContent).toBe('A');
  });

  it('pula opções desabilitadas', () => {
    montar('<option value="a" disabled>A</option><option value="b">B</option>');
    expect(el.value).toBe('b');
  });

  it('selected vence', () => {
    montar('<option value="a">A</option><option value="b" selected>B</option>');
    expect(el.value).toBe('b');
  });

  it('value no host vence', () => {
    montar(OPCOES, 'value="c"');
    expect(el.value).toBe('c');
  });

  it('texto-padrao e placeholder mantêm value vazio', () => {
    montar(OPCOES, 'texto-padrao="Escolha"');
    expect(el.value).toBe('');
    expect(el.shadowRoot.querySelector('.ui-lista-flutuante__texto').textContent).toBe('Escolha');
    el.remove();
    montar(OPCOES, 'placeholder="Escolha"');
    expect(el.value).toBe('');
  });

  it('option value="" explícita vale como opção normal (e é a 1ª)', () => {
    montar('<option value="">Herdar</option><option value="a">A</option>');
    expect(el.value).toBe('');
    expect(el.shadowRoot.querySelector('.ui-lista-flutuante__texto').textContent).toBe('Herdar');
  });

  it('não dispara input/change/ui-selecionar na inicialização', () => {
    const espiao = vi.fn();
    const form = document.createElement('div');
    ['input', 'change', 'ui-selecionar'].forEach((e) => form.addEventListener(e, espiao));
    document.body.appendChild(form);
    form.innerHTML = `<ui-select>${OPCOES}</ui-select>`;
    const s = form.firstElementChild as any;
    s.carregarItensFilhos();
    expect(s.value).toBe('a');
    expect(espiao).not.toHaveBeenCalled();
    form.remove();
  });

  it('opções que chegam depois também ganham a 1ª opção', async () => {
    document.body.insertAdjacentHTML('beforeend', '<ui-select></ui-select>');
    el = document.body.lastElementChild;
    expect(el.value).toBe('');
    el.insertAdjacentHTML('beforeend', OPCOES);
    await new Promise((r) => setTimeout(r, 30));
    expect(el.value).toBe('a');
  });

  it('o reset do formulário volta para a 1ª opção', () => {
    montar(OPCOES);
    el.value = 'c';
    el.formResetCallback();
    expect(el.value).toBe('a');
  });

  it('não sobrescreve a escolha do usuário ao recarregar as opções', () => {
    montar(OPCOES);
    el.value = 'c';
    el.carregarItensFilhos();
    expect(el.value).toBe('c');
  });
});
