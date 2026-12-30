import { describe, it, expect, afterEach, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { criarListaInterna } from './lista-interna';
import { focoEmCampoDeTexto } from '../../core/alvo-digitavel';

const itens = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'x', label: 'Varia', oculto: true }];
const opcao = (el: Element, id: string) => el.shadowRoot!.querySelector<HTMLElement>(`li[data-id="${id}"]`);

describe('lista interna do kit (substituta do <select>)', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('item oculto rotula o valor atual mas não aparece na lista', () => {
    const lista = criarListaInterna(itens, 'x', 'Modo');
    document.body.appendChild(lista);
    expect(lista.shadowRoot!.querySelector('.ui-lista-flutuante__texto')!.textContent).toBe('Varia');
    expect(opcao(lista, 'x')).toBeNull();
  });

  it('change não atravessa o shadow root e reescolher o mesmo valor não emite', () => {
    const casca = document.createElement('div');
    const raiz = casca.attachShadow({ mode: 'open' });
    document.body.appendChild(casca);
    const lista = criarListaInterna(itens, 'a');
    raiz.appendChild(lista);
    const dentro = vi.fn();
    const fora = vi.fn();
    raiz.addEventListener('change', dentro);
    document.body.addEventListener('change', fora);

    opcao(lista, 'a')!.click();
    expect(dentro).not.toHaveBeenCalled();
    opcao(lista, 'b')!.click();
    expect(lista.value).toBe('b');
    expect(dentro).toHaveBeenCalledTimes(1);
    expect(fora).not.toHaveBeenCalled();
  });

  it('focus() foca o gatilho e atalhos globais tratam a lista como campo', () => {
    const lista = criarListaInterna(itens, 'a');
    document.body.appendChild(lista);
    lista.focus();
    const gatilho = lista.shadowRoot!.querySelector('button')!;
    expect(lista.shadowRoot!.activeElement).toBe(gatilho);
    let emCampo = false;
    document.body.addEventListener('keydown', (e) => (emCampo = focoEmCampoDeTexto(e)), { once: true });
    gatilho.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true, composed: true }));
    expect(emCampo).toBe(true);
  });

  it('nenhum componente do kit desenha <select> nativo', () => {
    const raiz = join(__dirname, '..');
    const com = (readdirSync(raiz, { recursive: true }) as string[])
      .filter((a) => a.endsWith('.ts') && !a.endsWith('.test.ts'))
      .filter((a) => /<select[\s>]+[a-z-]+=|<select>\$|(createElement|el)\(['"]select['"]/.test(readFileSync(join(raiz, a), 'utf8')));
    expect(com).toEqual([]);
  });
});
