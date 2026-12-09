import { describe, it, expect, afterEach, vi } from 'vitest';
import './ui-camadas';
import type { UICamadas } from './ui-camadas';
import type { CamadaItem, FeicaoItem } from './tipos';
import { buscarPorAtributo } from './camadas-utils';

const QUADRADO: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]];
const comum = (id: string, layerId: string): FeicaoItem => ({ id, name: `Feição ${id}`, layerId, type: 'Polygon', coordinates: QUADRADO });
const marca = (grupo: string, papel: string, tipo = 'arvore'): Record<string, unknown> => ({ grupo_id: grupo, grupo_tipo: tipo, grupo_papel: papel, grupo_versao: 1 });
const parte = (id: string, layerId: string, grupo: string, papel: string, nome: string, tipo = 'arvore'): FeicaoItem => ({
  ...comum(id, layerId), name: nome, properties: marca(grupo, papel, tipo)
});

/** Uma árvore (mestre + copa + 6 galhos) na camada `veg`, mais feições comuns. */
function arvore(grupo = 'g1', camada = 'veg'): FeicaoItem[] {
  return [
    parte(`${grupo}-m`, camada, grupo, 'mestre', `Árvore ${grupo}`),
    parte(`${grupo}-copa`, camada, grupo, 'copa', 'Copa'),
    ...Array.from({ length: 6 }, (_, i) => parte(`${grupo}-galho${i}`, camada, grupo, 'galho', `Galho ${i}`))
  ];
}
const camadas = (): CamadaItem[] => [{ id: 'veg', name: 'Vegetação' }, { id: 'sombras', name: 'Sombras' }];

const criados: UICamadas[] = [];
function painel(cs: CamadaItem[], fs: FeicaoItem[], tipos: string[] | null = ['arvore']): UICamadas {
  const el = document.createElement('ui-camadas') as UICamadas;
  el.setAttribute('persistir', 'false');
  document.body.appendChild(el);
  criados.push(el);
  el.definirCamadas(cs, fs);
  el.expandedLayers.add('veg');
  el.expandedLayers.add('sombras');
  if (tipos) el.tiposBloco = tipos;
  else el.solicitarRenderizacao();
  return el;
}
afterEach(() => {
  criados.splice(0).forEach((e) => e.remove());
  vi.restoreAllMocks();
});

const sr = (el: UICamadas) => el.shadowRoot!;
const linha = (el: UICamadas, id: string) => buscarPorAtributo(sr(el), 'data-feat-row', id);
const ids = (el: UICamadas) => Array.from(sr(el).querySelectorAll('[data-feat-row]')).map((r) => r.getAttribute('data-feat-row'));
const eventos = (el: UICamadas, nome: string) => {
  const spy = vi.fn();
  el.addEventListener(nome, spy);
  return spy;
};
const chipDaCamada = (el: UICamadas, id: string) => buscarPorAtributo(sr(el), 'data-layer-row', id)!.querySelector('.ui-count-chip')!;

describe('ui-camadas: blocos paramétricos como uma linha', () => {
  it('sem tipos registrados nada muda: cada feição é uma linha e não há linha de bloco', () => {
    const el = painel(camadas(), arvore(), null);
    expect(ids(el)).toHaveLength(8);
    expect(sr(el).querySelector('.ui-bloco-row')).toBeNull();
    expect(chipDaCamada(el, 'veg').textContent).toBe('8');
  });

  it('mestre + copa + 6 galhos viram UMA linha recolhida, com nome do mestre, ícone e nº de membros', () => {
    const el = painel(camadas(), arvore());
    expect(ids(el)).toEqual(['g1-m']);
    const bloco = linha(el, 'g1-m')!;
    expect(bloco.classList.contains('ui-bloco-row')).toBe(true);
    expect(bloco.getAttribute('aria-expanded')).toBe('false');
    expect(bloco.querySelector('.ui-name-text')!.textContent).toBe('Árvore g1');
    expect(bloco.querySelector('.ui-bloco-chip')!.textContent).toBe('7');
    expect(bloco.querySelector('.ui-thumb-box svg')).not.toBeNull();
  });

  it('contadores mostram blocos, não membros: "1" na camada e título "1 bloco · 8 feições"', () => {
    const el = painel(camadas(), [...arvore(), comum('x', 'veg')]);
    const chip = chipDaCamada(el, 'veg');
    expect(chip.textContent).toBe('2');
    expect(chip.getAttribute('title')).toBe('1 bloco · 9 feições');
    el.selecionarFeicao('g1-m', false, false, true);
    expect(sr(el).getElementById('footer-count')!.textContent).toBe('1'); // 1 bloco selecionado, não 8
  });

  it('o chevron expande (aria-expanded) e mostra membros derivados, somente leitura', () => {
    const el = painel(camadas(), arvore());
    const spy = eventos(el, 'ui-bloco-expandido');
    (sr(el).querySelector('[data-bloco-toggle]') as HTMLElement).click();
    expect(linha(el, 'g1-m')!.getAttribute('aria-expanded')).toBe('true');
    expect(ids(el)).toHaveLength(8);
    const copa = linha(el, 'g1-copa')!;
    expect(copa.classList.contains('ui-bloco-membro')).toBe(true);
    expect(copa.getAttribute('draggable')).toBe('false');
    expect(copa.querySelector('.ui-bloco-derivado')).not.toBeNull();
    expect(copa.querySelector('[data-feat-eye], [data-feat-lock], [data-feat-name-trigger]')).toBeNull();
    expect(spy.mock.calls[0][0].detail).toEqual({ grupoId: 'g1', mestreId: 'g1-m', expandido: true });
    // o chip da camada continua contando 1
    expect(chipDaCamada(el, 'veg').textContent).toBe('1');
    (sr(el).querySelector('[data-bloco-toggle]') as HTMLElement).click();
    expect(ids(el)).toEqual(['g1-m']);
  });

  it('olho e cadeado do bloco valem para o grupo todo, com UM evento cada', () => {
    const el = painel(camadas(), arvore());
    const vis = eventos(el, 'ui-bloco-visibilidade');
    const trav = eventos(el, 'ui-bloco-bloqueio');
    const porFeicao = eventos(el, 'ui-feicao-visibilidade');
    (sr(el).querySelector('[data-feat-eye="g1-m"]') as HTMLElement).click();
    expect(vis).toHaveBeenCalledTimes(1);
    expect(vis.mock.calls[0][0].detail).toMatchObject({ grupoId: 'g1', mestreId: 'g1-m', visivel: false });
    expect(vis.mock.calls[0][0].detail.feicoesIds).toHaveLength(8);
    expect(porFeicao).not.toHaveBeenCalled();
    expect(el.feicoes.every((f) => f.visible === false)).toBe(true);
    expect(linha(el, 'g1-m')!.classList.contains('hidden-row')).toBe(true);
    (sr(el).querySelector('[data-feat-eye="g1-m"]') as HTMLElement).click();
    expect(el.feicoes.every((f) => f.visible === true)).toBe(true);

    (sr(el).querySelector('[data-feat-lock="g1-m"]') as HTMLElement).click();
    expect(trav.mock.calls[0][0].detail).toMatchObject({ mestreId: 'g1-m', bloqueado: true });
    expect(el.feicoes.every((f) => f.locked === true)).toBe(true);
  });

  it('selecionar o bloco (clique, Ctrl, Shift) seleciona o grupo todo e avisa uma vez', () => {
    const el = painel(camadas(), [comum('a', 'veg'), ...arvore(), comum('z', 'veg')]);
    const spy = eventos(el, 'ui-feicoes-selecionadas');
    linha(el, 'g1-m')!.click();
    expect(el.selectedFeatureIds.size).toBe(8);
    expect(spy.mock.calls[0][0].detail.feicoesIds).toHaveLength(8);
    expect(linha(el, 'g1-m')!.getAttribute('aria-selected')).toBe('true');
    // Ctrl no mesmo bloco desmarca o grupo todo
    linha(el, 'g1-m')!.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
    expect(el.selectedFeatureIds.size).toBe(0);
    // Shift a partir de 'a' até 'z' pega o bloco inteiro no meio
    linha(el, 'a')!.click();
    linha(el, 'z')!.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    expect(el.selectedFeatureIds.size).toBe(10);
  });

  it('clicar num membro (bloco expandido) seleciona o bloco; seleção vinda do canvas marca a linha', () => {
    const el = painel(camadas(), arvore());
    el.alternarBloco('g1', false);
    linha(el, 'g1-galho3')!.click();
    expect(el.selectedFeatureIds.size).toBe(8);
    el.limparSelecao(false);
    el.selecionarFeicoes(arvore().map((f) => f.id), false);
    expect(linha(el, 'g1-m')!.classList.contains('selected-row')).toBe(true);
    expect(linha(el, 'g1-copa')!.classList.contains('selected-row')).toBe(true);
  });

  it('membro em outra camada continua na camada dele, marcado como derivado', () => {
    const fs = [...arvore(), parte('g1-sombra', 'sombras', 'g1', 'sombra', 'Sombra')];
    const el = painel(camadas(), fs);
    const sombra = linha(el, 'g1-sombra')!;
    expect(sombra).not.toBeNull();
    expect(sombra.classList.contains('ui-bloco-membro')).toBe(true);
    expect(sombra.querySelector('.ui-bloco-derivado')).not.toBeNull();
    expect(linha(el, 'g1-m')!.querySelector('.ui-bloco-chip')!.getAttribute('title')).toBe('8 membros (1 em outras camadas)');
    sombra.click(); // vale pelo bloco
    expect(el.selectedFeatureIds.size).toBe(9);
  });

  it('feições sem definição registrada, legado e grupo sem mestre continuam linhas normais', () => {
    const legado = [parte('l-m', 'veg', 'gl', 'mestre', 'Legado', 'faixa'), parte('l-c', 'veg', 'gl', 'borda', 'Borda', 'faixa')];
    const orfao = [parte('o-1', 'veg', 'go', 'copa', 'Órfão')];
    const el = painel(camadas(), [...legado, ...orfao, comum('x', 'veg')]);
    expect(ids(el)).toEqual(['l-m', 'l-c', 'o-1', 'x']);
    expect(sr(el).querySelector('.ui-bloco-row')).toBeNull();
    // registrar o tipo do legado passa a agrupar sem recarregar os dados
    el.tiposBloco = ['arvore', 'faixa'];
    expect(ids(el)).toEqual(['l-m', 'o-1', 'x']);
  });

  it('tiposBloco ignora valores inválidos e não redesenha à toa', () => {
    const el = painel(camadas(), arvore(), null);
    el.tiposBloco = 'arvore' as never; // string não vale como lista
    el.tiposBloco = [' ', 5, null, undefined] as never;
    expect(el.tiposBloco.size).toBe(0);
    el.tiposBloco = new Set(['arvore']);
    expect(ids(el)).toEqual(['g1-m']);
    const antes = sr(el).querySelector('[data-feat-row]');
    el.tiposBloco = ['arvore'];
    expect(sr(el).querySelector('[data-feat-row]')).toBe(antes);
    el.tiposBloco = null;
    expect(ids(el)).toHaveLength(8);
  });

  it('busca: nada some; o membro achado vira linha própria marcada como derivada', () => {
    const el = painel(camadas(), arvore());
    el.searchQuery = 'Galho 2';
    el.solicitarRenderizacao();
    expect(ids(el)).toEqual(['g1-galho2']);
    expect(linha(el, 'g1-galho2')!.querySelector('.ui-bloco-derivado')).not.toBeNull();
  });

  it('mutação de feição com blocos na tela redesenha por inteiro e mantém o bloco', () => {
    const el = painel(camadas(), arvore());
    el.adicionarFeicao(comum('nova', 'veg'));
    expect(ids(el)).toEqual(['g1-m', 'nova']);
    el.adicionarFeicao(parte('g1-extra', 'veg', 'g1', 'galho', 'Extra'));
    expect(ids(el)).toEqual(['g1-m', 'nova']);
    expect(linha(el, 'g1-m')!.querySelector('.ui-bloco-chip')!.textContent).toBe('8');
    el.removerFeicao('g1-m');
    expect(ids(el)).toHaveLength(9); // sem mestre, o grupo deixa de ser bloco: todos viram linhas comuns
  });

  describe('teclado', () => {
    const tecla = (el: HTMLElement, key: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true }));
    it('ArrowRight expande, ArrowLeft recolhe; membro volta ao bloco', () => {
      const el = painel(camadas(), arvore());
      linha(el, 'g1-m')!.focus();
      tecla(linha(el, 'g1-m')!, 'ArrowRight');
      expect(linha(el, 'g1-m')!.getAttribute('aria-expanded')).toBe('true');
      tecla(linha(el, 'g1-copa')!, 'ArrowLeft');
      expect(el.shadowRoot!.activeElement?.getAttribute('data-feat-row')).toBe('g1-m');
      tecla(linha(el, 'g1-m')!, 'ArrowLeft');
      expect(linha(el, 'g1-m')!.getAttribute('aria-expanded')).toBe('false');
      expect(ids(el)).toEqual(['g1-m']);
    });
    it('Enter e Espaço no chevron ativam o bloco', () => {
      const el = painel(camadas(), arvore());
      const chevron = sr(el).querySelector('[data-bloco-toggle]') as HTMLElement;
      tecla(chevron, 'Enter');
      expect(linha(el, 'g1-m')!.getAttribute('aria-expanded')).toBe('true');
    });
  });

  describe('arraste', () => {
    it('o bloco se move como unidade: o mestre leva todos os membros, de qualquer camada', () => {
      const fs = [...arvore(), parte('g1-sombra', 'sombras', 'g1', 'sombra', 'Sombra')];
      const cs: CamadaItem[] = [...camadas(), { id: 'dest', name: 'Destino' }];
      const el = painel(cs, fs);
      el.expandedLayers.add('dest');
      el.solicitarRenderizacao();
      const spy = eventos(el, 'ui-feicao-movida');
      linha(el, 'g1-m')!.dispatchEvent(new Event('dragstart', { bubbles: true }));
      buscarPorAtributo(sr(el), 'data-layer-row', 'dest')!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
      expect(el.feicoes.filter((f) => f.layerId === 'dest')).toHaveLength(9);
      expect(spy).toHaveBeenCalledTimes(9);
    });
    it('membros não são arrastáveis sozinhos (draggable=false) e o arraste do mestre ignora o resto da camada', () => {
      const el = painel(camadas(), [...arvore(), comum('x', 'veg')]);
      el.alternarBloco('g1', false);
      expect(linha(el, 'g1-copa')!.getAttribute('draggable')).toBe('false');
      expect(linha(el, 'x')!.getAttribute('draggable')).toBe('true');
    });
    it('bloco bloqueado não troca de camada', () => {
      const cs: CamadaItem[] = [...camadas(), { id: 'dest', name: 'Destino' }];
      const el = painel(cs, arvore());
      (sr(el).querySelector('[data-feat-lock="g1-m"]') as HTMLElement).click();
      linha(el, 'g1-m')!.dispatchEvent(new Event('dragstart', { bubbles: true }));
      buscarPorAtributo(sr(el), 'data-layer-row', 'dest')!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
      expect(el.feicoes).toHaveLength(8);
      expect(el.feicoes.every((f) => f.layerId === 'veg')).toBe(true);
    });
  });

  describe('lista virtual', () => {
    it('200 blocos de 8 feições: cada um é uma linha e só a janela visível entra no DOM; expandir também é virtual', () => {
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return this.id === 'ui-layer-tree-mount' || this.classList.contains('ui-camadas-corpo') ? 500 : 0;
      });
      const fs: FeicaoItem[] = [];
      for (let i = 0; i < 200; i++) fs.push(...arvore(`g${i}`));
      const el = painel([{ id: 'veg', name: 'Vegetação' }], fs);
      const linhas = () => sr(el).querySelectorAll('[data-feat-row]').length;
      expect(linhas()).toBeLessThanOrEqual(500 / 25 + 2 * 4 + 1);
      expect(chipDaCamada(el, 'veg').textContent).toBe('200');
      expect(chipDaCamada(el, 'veg').getAttribute('title')).toBe('200 blocos · 1600 feições');
      // lista virtual: o espaçador responde pela altura de 200 linhas (não 1600)
      const total = Array.from(sr(el).querySelectorAll<HTMLElement>('.ui-virtual-espaco')).reduce((s, e) => s + parseInt(e.style.height, 10), 0);
      expect(total).toBeGreaterThan(0);
      expect(total).toBeLessThanOrEqual(200 * 25);
      el.alternarBloco('g0', false);
      expect(linhas()).toBeLessThanOrEqual(500 / 25 + 2 * 4 + 1);
      expect(linha(el, 'g0-copa')).not.toBeNull();
    });
  });

  describe('robustez', () => {
    it('propriedades hostis nas feições não quebram o painel', () => {
      const fs = [
        ...arvore(),
        { ...comum('h1', 'veg'), properties: 'texto' as never },
        { ...comum('h2', 'veg'), properties: { grupo_id: {}, grupo_tipo: [], grupo_papel: 5 } },
        { ...comum('h3', 'veg'), properties: null as never }
      ];
      const el = painel(camadas(), fs);
      expect(ids(el)).toEqual(['g1-m', 'h1', 'h2', 'h3']);
    });
    it('reconectar o painel não duplica ouvintes do chevron', () => {
      const el = painel(camadas(), arvore());
      el.remove();
      document.body.appendChild(el);
      const spy = eventos(el, 'ui-bloco-expandido');
      (sr(el).querySelector('[data-bloco-toggle]') as HTMLElement).click();
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });
});
