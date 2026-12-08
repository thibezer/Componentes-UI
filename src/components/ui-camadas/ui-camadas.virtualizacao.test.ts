import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './ui-camadas';
import type { UICamadas } from './ui-camadas';
import type { CamadaItem, FeicaoItem } from './tipos';
import { buscarPorAtributo } from './camadas-utils';
import {
  calcularJanela,
  estruturarArvore,
  posicionarJanelas,
  scrollParaRevelar,
  chavesLinhasNavegaveis,
  LIMIAR_VIRTUALIZACAO
} from './camadas-virtual';
import { construirHierarquiaCamadas } from './camadas-hierarquia';
import { mesclarMudancasFeicoes, posicaoDaFeicao } from './camadas-colecao';

/** Altura visível simulada da árvore (o happy-dom não tem layout: sem altura, não há virtualização). */
const ALTURA_ARVORE = 500;
const H = 25;

const QUADRADO: [number, number][] = [
  [-23.5, -46.6],
  [-23.51, -46.6],
  [-23.51, -46.61],
  [-23.5, -46.61],
  [-23.5, -46.6]
];

const feicao = (id: string, layerId: string, extra: Partial<FeicaoItem> = {}): FeicaoItem => ({
  id,
  name: `Feição ${id}`,
  layerId,
  type: 'Polygon',
  coordinates: QUADRADO,
  ...extra
});

/** `n` feições distribuídas em blocos contíguos pelas camadas (c0: f0..f{n/k-1}, c1: ...). */
function feicoesEmCamadas(n: number, camadas: number): FeicaoItem[] {
  const porCamada = Math.ceil(n / camadas);
  return Array.from({ length: n }, (_, i) => feicao(`f${i}`, `c${Math.floor(i / porCamada)}`));
}

const camadasN = (n: number): CamadaItem[] => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: `Camada ${i}` }));

function criarPainel(camadas: CamadaItem[], feicoes: FeicaoItem[], limite?: number): UICamadas {
  const el = document.createElement('ui-camadas') as UICamadas;
  el.setAttribute('persistir', 'false');
  document.body.appendChild(el);
  if (limite !== undefined) camadas.forEach((c) => el.expandedFeatureLimits.set(c.id, limite));
  el.definirCamadas(camadas, feicoes);
  return el;
}

const sr = (el: UICamadas) => el.shadowRoot!;
const arvore = (el: UICamadas) => sr(el).getElementById('ui-layer-tree-mount') as HTMLElement;
const linha = (el: UICamadas, id: string) => buscarPorAtributo(sr(el), 'data-feat-row', id);
const idsRenderizados = (el: UICamadas) =>
  Array.from(sr(el).querySelectorAll('[data-feat-row]')).map((r) => r.getAttribute('data-feat-row'));

/** Altura total do conteúdo: linhas no DOM + espaçadores (o que a barra de rolagem enxerga). */
function alturaVirtualDoContainer(el: UICamadas, camadaId: string): number {
  const container = sr(el).querySelector(`[data-layer-id="${camadaId}"] > .ui-children-container`)!;
  let total = 0;
  for (const filho of Array.from(container.children) as HTMLElement[]) {
    if (filho.classList.contains('ui-feat-row')) total += H;
    else if (filho.classList.contains('ui-virtual-espaco')) total += parseFloat(filho.style.height) || 0;
  }
  return total;
}

const normalizar = (html: string): string =>
  html
    .replace(/>\s+</g, '><')
    .replace(/class="([^"]*)"/g, (_, c: string) => `class="${c.split(/\s+/).filter(Boolean).sort().join(' ')}"`)
    .trim();
const arvoreHtml = (el: UICamadas) => normalizar(arvore(el).innerHTML);

describe('UICamadas - lista virtual', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.id === 'ui-layer-tree-mount' || this.classList.contains('ui-camadas-corpo') ? ALTURA_ARVORE : 0;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('quantidade de elementos', () => {
    it('20 mil feições em 5 camadas expandidas: a árvore fica com menos de 1.000 elementos', () => {
      const el = criarPainel(camadasN(5), feicoesEmCamadas(20_000, 5));
      expect(arvore(el).querySelectorAll('*').length).toBeLessThan(1000);
      // Só a janela visível (500 px ≈ 20 linhas + margem) vira linha de feição
      expect(sr(el).querySelectorAll('[data-feat-row]').length).toBeLessThanOrEqual(ALTURA_ARVORE / H + 2 * 4 + 1);
    }, 30_000);

    it('mesmo sem o limite de 80 linhas (todas as 20 mil na lista), continua abaixo de 1.000 elementos', () => {
      const el = criarPainel(camadasN(5), feicoesEmCamadas(20_000, 5), Infinity);
      expect(arvore(el).querySelectorAll('*').length).toBeLessThan(1000);
      // A barra de rolagem continua certa: espaçadores + linhas = 4.000 linhas na primeira camada
      expect(alturaVirtualDoContainer(el, 'c0')).toBe(4000 * H);
      expect(sr(el).querySelector('.ui-truncate-notice')).toBeNull();
    }, 30_000);

    it('camadas recolhidas não criam linhas de feição', () => {
      const el = criarPainel(camadasN(5), feicoesEmCamadas(20_000, 5), Infinity);
      el.colapsarTodas();
      expect(sr(el).querySelectorAll('[data-feat-row]')).toHaveLength(0);
      expect(sr(el).querySelectorAll('.ui-virtual-espaco')).toHaveLength(0);
      expect(arvore(el).querySelectorAll('*').length).toBeLessThan(400);
    }, 30_000);

    it('corrida curta (até o limiar) continua inteira no DOM, sem espaçadores nem ARIA extra', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(LIMIAR_VIRTUALIZACAO, 1));
      expect(sr(el).querySelectorAll('[data-feat-row]')).toHaveLength(LIMIAR_VIRTUALIZACAO);
      expect(sr(el).querySelector('.ui-virtual-espaco')).toBeNull();
      expect(sr(el).querySelector('[aria-posinset]')).toBeNull();
    });

    it('com a lista virtual não há limite de 80 linhas nem "Mostrar mais"', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1));
      expect(sr(el).querySelector('.ui-truncate-notice')).toBeNull();
      expect(alturaVirtualDoContainer(el, 'c0')).toBe(500 * H);
      expect(el.rolarAteFeicao('f450')).toBe(true);
      expect(linha(el, 'f450')!.getAttribute('aria-setsize')).toBe('500');
    });

    it('sem altura o limite de 80 linhas continua; ao ganhar altura ele some', () => {
      vi.restoreAllMocks();
      let altura = 0;
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return this.id === 'ui-layer-tree-mount' || this.classList.contains('ui-camadas-corpo') ? altura : 0;
      });
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1));
      expect(sr(el).querySelectorAll('[data-feat-row]')).toHaveLength(80);
      expect(sr(el).querySelector('.ui-truncate-notice')).not.toBeNull();

      altura = ALTURA_ARVORE;
      el.atualizarJanelaVirtual();
      expect(sr(el).querySelector('.ui-truncate-notice')).toBeNull();
      expect(alturaVirtualDoContainer(el, 'c0')).toBe(500 * H);
    });

    it('Shift e Ctrl+A alcançam além das 80 primeiras com o limite padrão', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1));
      el.selecionarFeicao('f1');
      el.selecionarFeicao('f400', false, true);
      expect(el.selectedFeatureIds.size).toBe(400);
      el.rolarAteFeicao('f1');
      const primeira = linha(el, 'f1')!;
      primeira.focus();
      primeira.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, composed: true }));
      expect(el.selectedFeatureIds.size).toBe(500);
    });

    it('sem altura (painel oculto, sem layout), nada é virtualizado', () => {
      vi.restoreAllMocks();
      const el = criarPainel(camadasN(1), feicoesEmCamadas(200, 1), Infinity);
      expect(sr(el).querySelectorAll('[data-feat-row]')).toHaveLength(200);
      expect(sr(el).querySelector('.ui-virtual-espaco')).toBeNull();
    });
  });

  describe('rolagem', () => {
    it('rolar troca as linhas da janela e mantém a altura total', () => {
      const el = criarPainel(camadasN(5), feicoesEmCamadas(20_000, 5), Infinity);
      const alturaAntes = alturaVirtualDoContainer(el, 'c0');
      expect(linha(el, 'f0')).not.toBeNull();

      // Linha da camada c0 (25 px) + 2.000 feições
      arvore(el).scrollTop = H + 2000 * H;
      el.atualizarJanelaVirtual();
      expect(linha(el, 'f0')).toBeNull();
      expect(linha(el, 'f2000')).not.toBeNull();
      expect(linha(el, 'f2019')).not.toBeNull();
      expect(alturaVirtualDoContainer(el, 'c0')).toBe(alturaAntes);
      expect(arvore(el).querySelectorAll('*').length).toBeLessThan(1000);
    }, 30_000);

    it('a janela pode cruzar o fim de uma camada e o começo da seguinte', () => {
      const el = criarPainel(camadasN(2), feicoesEmCamadas(200, 2), Infinity);
      // c0: linha (25) + 100 feições; c1 começa em 25 + 2500 + 1 (borda)
      arvore(el).scrollTop = H + 95 * H;
      el.atualizarJanelaVirtual();
      const ids = idsRenderizados(el);
      expect(ids).toContain('f99');
      expect(ids).toContain('f100');
      expect(ids).not.toContain('f0');
      expect(ids).not.toContain('f199');
    });

    it('o evento scroll agenda a atualização para o próximo quadro', async () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1), Infinity);
      arvore(el).scrollTop = 300 * H;
      arvore(el).dispatchEvent(new Event('scroll'));
      expect(linha(el, 'f300')).toBeNull();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      await new Promise((r) => setTimeout(r, 0));
      expect(linha(el, 'f300')).not.toBeNull();
    });

    it('a rolagem liga os eventos das linhas novas (clique seleciona)', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1), Infinity);
      arvore(el).scrollTop = 300 * H;
      el.atualizarJanelaVirtual();
      const ouvinte = vi.fn();
      el.addEventListener('ui-feicoes-selecionadas', ouvinte);
      linha(el, 'f305')!.click();
      expect(el.selectedFeatureIds.has('f305')).toBe(true);
      expect(ouvinte).toHaveBeenCalledTimes(1);
      linha(el, 'f306')!.querySelector<HTMLElement>('[data-feat-eye]')!.click();
      expect(el.obterFeicao('f306')!.visible).toBe(false);
    });

    it('a rolagem dá o mesmo DOM que um render completo na mesma posição', () => {
      const el = criarPainel(camadasN(3), feicoesEmCamadas(600, 3), Infinity);
      arvore(el).scrollTop = 4321;
      el.atualizarJanelaVirtual();
      const noLugar = arvoreHtml(el);
      el.solicitarRenderizacao();
      expect(arvoreHtml(el)).toBe(noLugar);
    });
  });

  describe('seleção fora da tela', () => {
    it('selecionarFeicoes de um id fora da tela rola e destaca a linha certa', () => {
      const el = criarPainel(camadasN(5), feicoesEmCamadas(20_000, 5), Infinity);
      expect(linha(el, 'f9000')).toBeNull();
      el.selecionarFeicoes(['f9000']);
      expect(arvore(el).scrollTop).toBeGreaterThan(0);
      const alvo = linha(el, 'f9000');
      expect(alvo).not.toBeNull();
      expect(alvo!.classList.contains('selected-row')).toBe(true);
      expect(alvo!.getAttribute('aria-selected')).toBe('true');
      expect(alvo!.querySelector('.ui-target-circle')!.classList.contains('selected')).toBe(true);
      // A linha ficou dentro da área visível
      const topoLinha = el.planoVirtual!.janelas.get('c2#0')!.topo + (9000 - 8000) * H;
      expect(topoLinha).toBeGreaterThanOrEqual(arvore(el).scrollTop);
      expect(topoLinha + H).toBeLessThanOrEqual(arvore(el).scrollTop + ALTURA_ARVORE);
    }, 30_000);

    it('não rola se alguma das selecionadas já está visível', () => {
      const el = criarPainel(camadasN(2), feicoesEmCamadas(2000, 2), Infinity);
      el.selecionarFeicoes(['f1500', 'f3']);
      expect(arvore(el).scrollTop).toBe(0);
    });

    it('selecionarFeicao (uma) também revela a linha; rolarAteFeicao não expande sem pedir', () => {
      const el = criarPainel(camadasN(2), feicoesEmCamadas(2000, 2), Infinity);
      el.selecionarFeicao('f1999');
      expect(linha(el, 'f1999')!.classList.contains('selected-row')).toBe(true);
      const rolagem = arvore(el).scrollTop;
      expect(rolagem).toBeGreaterThan(0);

      el.alternarExpansao('c0');
      expect(el.rolarAteFeicao('f10')).toBe(false);
      expect(el.expandedLayers.has('c0')).toBe(false);
      expect(el.rolarAteFeicao('nao-existe')).toBe(false);
      expect(el.rolarAteFeicao('nao-existe', true)).toBe(false);
      expect(el.rolarAteFeicao('f10', true)).toBe(true);
      expect(el.expandedLayers.has('c0')).toBe(true);
    });

    it('seleção só em camada recolhida expande a camada (e os grupos acima) e rola até a linha', () => {
      const camadas: CamadaItem[] = [
        { id: 'pai', name: 'Pai' },
        { id: 'sub', name: 'Sub', parentId: 'pai' },
        { id: 'outra', name: 'Outra' }
      ];
      const feicoes = [
        ...Array.from({ length: 300 }, (_, i) => feicao(`o${i}`, 'outra')),
        ...Array.from({ length: 300 }, (_, i) => feicao(`s${i}`, 'sub'))
      ];
      const el = criarPainel(camadas, feicoes);
      el.colapsarTodas();
      el.expandirTodas();
      el.alternarExpansao('pai');
      el.alternarExpansao('sub');
      expect(linha(el, 's250')).toBeNull();

      el.selecionarFeicoes(['s250']);
      expect(el.expandedLayers.has('pai')).toBe(true);
      expect(el.expandedLayers.has('sub')).toBe(true);
      const alvo = linha(el, 's250')!;
      expect(alvo).not.toBeNull();
      expect(alvo.classList.contains('selected-row')).toBe(true);
      expect(arvore(el).scrollTop).toBeGreaterThan(0);
      // Chevron e aria-expanded acompanham a expansão
      expect(buscarPorAtributo(sr(el), 'data-layer-id', 'sub')!.getAttribute('aria-expanded')).toBe('true');
    });

    it('seleção com alguma feição já visível não expande camadas recolhidas', () => {
      const el = criarPainel(camadasN(2), feicoesEmCamadas(400, 2));
      el.alternarExpansao('c1');
      el.selecionarFeicoes(['f0', 'f300']);
      expect(el.expandedLayers.has('c1')).toBe(false);
      expect(el.selectedFeatureIds.size).toBe(2);
    });

    it('Shift+clique alcança feições fora da janela', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(1000, 1), Infinity);
      el.selecionarFeicao('f1');
      el.selecionarFeicao('f900', false, true);
      expect(el.selectedFeatureIds.size).toBe(900);
      expect(linha(el, 'f900')!.classList.contains('selected-row')).toBe(true);
    });
  });

  describe('acessibilidade', () => {
    it('linhas virtuais têm aria-posinset/aria-setsize contando os irmãos fora do DOM', () => {
      const camadas: CamadaItem[] = [
        { id: 'pai', name: 'Pai' },
        { id: 'sub', name: 'Sub', parentId: 'pai' }
      ];
      const feicoes = [...Array.from({ length: 300 }, (_, i) => feicao(`f${i}`, 'pai')), feicao('s0', 'sub')];
      const el = criarPainel(camadas, feicoes, Infinity);
      arvore(el).scrollTop = 150 * H;
      el.atualizarJanelaVirtual();
      // Irmãos em "pai": 1 subcamada + 300 feições
      const f150 = linha(el, 'f150')!;
      expect(f150.getAttribute('aria-setsize')).toBe('301');
      expect(f150.getAttribute('aria-posinset')).toBe('152');
      const grupoSub = sr(el).querySelector('.ui-layer-group[data-layer-id="sub"]')!;
      expect(grupoSub.getAttribute('aria-posinset')).toBe('1');
      expect(grupoSub.getAttribute('aria-setsize')).toBe('301');
      expect(sr(el).querySelector('.ui-virtual-espaco')!.getAttribute('aria-hidden')).toBe('true');
    });
  });

  describe('teclado e foco', () => {
    it('ArrowDown na última linha da janela cria e foca a próxima feição', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1), Infinity);
      const renderizados = idsRenderizados(el);
      const ultima = renderizados[renderizados.length - 1]!;
      const proxima = `f${Number(ultima.slice(1)) + 1}`;
      expect(linha(el, proxima)).toBeNull();
      const atual = linha(el, ultima)!;
      atual.focus();
      atual.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }));
      const nova = linha(el, proxima);
      expect(nova).not.toBeNull();
      expect(sr(el).activeElement).toBe(nova);
      expect(nova!.getAttribute('tabindex')).toBe('0');
    });

    it('End vai à última feição da camada, mesmo fora do DOM', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1), Infinity);
      const primeira = linha(el, 'f0')!;
      primeira.focus();
      primeira.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, composed: true }));
      expect(sr(el).activeElement).toBe(linha(el, 'f499'));
    });

    it('linha focada que sai da janela passa o foco para a árvore, e as setas continuam dela', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1), Infinity);
      linha(el, 'f2')!.focus();
      expect(el.chaveLinhaFocada).toBe('F:f2');
      arvore(el).scrollTop = 300 * H;
      el.atualizarJanelaVirtual();
      expect(linha(el, 'f2')).toBeNull();
      expect(sr(el).activeElement).toBe(arvore(el));
      arvore(el).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }));
      expect(sr(el).activeElement).toBe(linha(el, 'f3'));
    });

    it('Ctrl+A seleciona todas as feições da lista, inclusive as fora do DOM', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1), Infinity);
      const primeira = linha(el, 'f0')!;
      primeira.focus();
      primeira.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, composed: true }));
      expect(el.selectedFeatureIds.size).toBe(500);
    });
  });

  describe('arrastar', () => {
    it('linha sendo arrastada fica no DOM (oculta) ao sair da janela, até o dragend', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1), Infinity);
      const arrastada = linha(el, 'f1')!;
      arrastada.dispatchEvent(new Event('dragstart', { bubbles: true }));
      expect(arrastada.classList.contains('dragging')).toBe(true);
      arvore(el).scrollTop = 300 * H;
      el.atualizarJanelaVirtual();
      expect(arrastada.isConnected).toBe(true);
      expect(arrastada.classList.contains('ui-virtual-retida')).toBe(true);
      arrastada.dispatchEvent(new Event('dragend', { bubbles: true }));
      el.atualizarJanelaVirtual();
      // A próxima passada (sem mudança de janela, nada a fazer) não a recria; uma rolagem a remove
      arvore(el).scrollTop = 310 * H;
      el.atualizarJanelaVirtual();
      expect(arrastada.isConnected).toBe(false);
    });

    it('soltar numa linha criada pela rolagem reordena', () => {
      const el = criarPainel(camadasN(1), feicoesEmCamadas(500, 1), Infinity);
      const origem = linha(el, 'f300');
      expect(origem).toBeNull();
      arvore(el).scrollTop = 300 * H;
      el.atualizarJanelaVirtual();
      const ouvinte = vi.fn();
      el.addEventListener('ui-feicoes-reordenadas', ouvinte);
      linha(el, 'f300')!.dispatchEvent(new Event('dragstart', { bubbles: true }));
      linha(el, 'f305')!.dispatchEvent(new Event('drop', { bubbles: true }));
      expect(ouvinte).toHaveBeenCalledTimes(1);
      const ordem = el.feicoes.map((f) => f.id);
      expect(ordem.indexOf('f300')).toBe(ordem.indexOf('f305') + 1);
    });
  });

  describe('atualização por diferença', () => {
    it('adicionar/atualizar/remover em modo virtual dá o mesmo DOM do render completo', () => {
      const el = criarPainel(camadasN(3), feicoesEmCamadas(600, 3), Infinity);
      arvore(el).scrollTop = 2000;
      el.atualizarJanelaVirtual();
      const vizinha = linha(el, 'f85');
      el.adicionarFeicao(feicao('nova', 'c0'));
      el.atualizarFeicao({ id: 'f86', name: 'Renomeada' } as FeicaoItem);
      el.removerFeicao('f84');
      expect(linha(el, 'f85')).toBe(vizinha);
      expect(linha(el, 'f86')!.textContent).toContain('Renomeada');
      const incremental = arvoreHtml(el);
      el.solicitarRenderizacao();
      expect(arvoreHtml(el)).toBe(incremental);
    });

    it('emLote só com feições não redesenha a árvore: as linhas que não mudaram são as mesmas', () => {
      const el = criarPainel(camadasN(5), feicoesEmCamadas(20_000, 5));
      const grupo = sr(el).querySelector('.ui-layer-group[data-layer-id="c0"]');
      const f1 = linha(el, 'f1');
      el.emLote(() => {
        el.atualizarFeicao({ id: 'f2', name: 'Alterada' } as FeicaoItem);
        el.adicionarFeicao(feicao('extra', 'c4'));
        el.removerFeicao('f19999');
      });
      expect(sr(el).querySelector('.ui-layer-group[data-layer-id="c0"]')).toBe(grupo);
      expect(linha(el, 'f1')).toBe(f1);
      expect(linha(el, 'f2')!.textContent).toContain('Alterada');
      expect(q(el, '[data-layer-row="c4"] .ui-count-chip').textContent).toBe('4000');
    }, 30_000);

    it('emLote com camadas cai no render completo (estrutura nova)', () => {
      const el = criarPainel(camadasN(2), feicoesEmCamadas(100, 2));
      const grupo = sr(el).querySelector('.ui-layer-group[data-layer-id="c0"]');
      el.emLote(() => {
        el.adicionarCamada({ id: 'c9', name: 'Nova' });
        el.adicionarFeicao(feicao('x', 'c9'));
      });
      expect(sr(el).querySelector('.ui-layer-group[data-layer-id="c0"]')).not.toBe(grupo);
      expect(linha(el, 'x')).not.toBeNull();
    });
  });
});

const q = (el: UICamadas, sel: string) => sr(el).querySelector(sel) as HTMLElement;

describe('UICamadas - desempenho da lista virtual (20 mil feições)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.id === 'ui-layer-tree-mount' || this.classList.contains('ui-camadas-corpo') ? ALTURA_ARVORE : 0;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
  // Meta de produto: ≤ 30 ms (medido isolado no Chrome: ~1 ms pontual, ~12–17 ms trocando a lista). Na suíte inteira
  // em paralelo a mesma conta chega a ~60 ms por disputa de CPU, então o orçamento aqui tem folga, como nos demais
  // testes de desempenho (docs/desempenho-feicoes.md). Ainda reprova a regressão que importa: antes do diff eram 150–400 ms.
  const ORCAMENTO_LOTE_MS = 100;

  it('emLote com 20 mil feições fica no orçamento (meta 30 ms)', () => {
    const el = criarPainel(camadasN(5), feicoesEmCamadas(20_000, 5));
    const tempos: number[] = [];
    for (let rodada = 0; rodada < 5; rodada++) {
      const t = performance.now();
      el.emLote(() => {
        // Atualização típica do consumidor: todas as feições passam de novo, algumas mudam
        for (let i = 0; i < 20_000; i += 1) {
          if (i % 1000 === rodada) el.atualizarFeicao({ id: `f${i}`, name: `R${rodada} ${i}` } as FeicaoItem);
        }
        el.adicionarFeicao(feicao(`novo${rodada}`, 'c1'));
      });
      tempos.push(performance.now() - t);
    }
    expect(el.feicoes).toHaveLength(20_005);
    expect(mediana(tempos)).toBeLessThan(ORCAMENTO_LOTE_MS);
  }, 60_000);

  it('emLote trocando a lista inteira (definirFeicoes com 20 mil) fica no orçamento (meta 30 ms)', () => {
    const el = criarPainel(camadasN(5), feicoesEmCamadas(20_000, 5));
    // Uma rodada de aquecimento (JIT) fora da medida, como num app que já está rodando
    el.emLote(() => el.definirFeicoes(feicoesEmCamadas(20_000, 5)));
    const tempos: number[] = [];
    for (let rodada = 0; rodada < 9; rodada++) {
      const nova = feicoesEmCamadas(20_000, 5);
      nova[rodada * 7] = { ...nova[rodada * 7], name: `Rodada ${rodada}` };
      const t = performance.now();
      el.emLote(() => el.definirFeicoes(nova));
      tempos.push(performance.now() - t);
    }
    expect(mediana(tempos)).toBeLessThan(ORCAMENTO_LOTE_MS);
  }, 60_000);

  it('20 mil atualizarFeicao em lote não são quadráticos', () => {
    const el = criarPainel(camadasN(5), feicoesEmCamadas(20_000, 5));
    const t = performance.now();
    el.emLote(() => {
      for (let i = 0; i < 20_000; i++) el.atualizarFeicao({ id: `f${i}`, visible: i % 2 === 0 } as FeicaoItem);
    });
    expect(performance.now() - t).toBeLessThan(500);
  }, 60_000);
});

describe('camadas-virtual (funções puras)', () => {
  it('calcularJanela: fatia com margem, presa aos limites e tolerante a entradas hostis', () => {
    expect(calcularJanela(0, 1000, 25, 0, 500, 4)).toEqual({ inicio: 0, fim: 24 });
    expect(calcularJanela(0, 1000, 25, 2500, 500, 4)).toEqual({ inicio: 96, fim: 124 });
    expect(calcularJanela(10_000, 100, 25, 0, 500, 4)).toEqual({ inicio: 0, fim: 0 });
    expect(calcularJanela(0, 100, 25, 99_999, 500, 4)).toEqual({ inicio: 100, fim: 100 });
    expect(calcularJanela(NaN, NaN, NaN, NaN, NaN)).toEqual({ inicio: 0, fim: 0 });
    // Altura não finita conta como zero: sobra só a margem
    expect(calcularJanela(0, 10, 0, 0, Infinity, 4)).toEqual({ inicio: 0, fim: 4 });
  });

  it('posicionarJanelas: sem viewport nada é virtual; recolhidas ficam vazias', () => {
    const camadas = camadasN(2);
    const feicoes = feicoesEmCamadas(200, 2);
    const porCamada = new Map<string, FeicaoItem[]>([
      ['c0', feicoes.slice(0, 100)],
      ['c1', feicoes.slice(100)]
    ]);
    const estrutura = estruturarArvore({
      hierarquia: construirHierarquiaCamadas(camadas),
      feicoesPorCamada: porCamada,
      expandida: (id) => id === 'c0',
      limite: () => Infinity
    });
    const sem = posicionarJanelas(estrutura, null);
    expect(sem.janelas.get('c0#0')).toEqual({ topo: 25, inicio: 0, fim: 100, virtual: false });
    expect(sem.janelas.get('c1#0')).toMatchObject({ inicio: 0, fim: 0, virtual: false });

    const com = posicionarJanelas(estrutura, { topo: 0, altura: 250, alturaLinha: 25 });
    expect(com.janelas.get('c0#0')).toEqual({ topo: 25, inicio: 0, fim: 13, virtual: true });
    // Ordem de teclado: só a camada expandida mostra as feições
    const chaves = chavesLinhasNavegaveis(estrutura);
    expect(chaves[0]).toBe('L:c0');
    expect(chaves).toHaveLength(1 + 100 + 1);
    expect(chaves[chaves.length - 1]).toBe('L:c1');
  });

  it('scrollParaRevelar: nada se já visível; centraliza se fora', () => {
    expect(scrollParaRevelar(100, 25, 0, 500)).toBeNull();
    expect(scrollParaRevelar(490, 25, 0, 500)).toBeNull();
    // 1000 - (500 - 25) / 2 = 762,5, arredondado
    expect(scrollParaRevelar(1000, 25, 0, 500)).toBe(763);
    expect(scrollParaRevelar(10, 25, 1000, 500)).toBe(0);
    expect(scrollParaRevelar(NaN, 25, 0, 500)).toBeNull();
  });

  it('mesclarMudancasFeicoes acumula camadas, ids e seleção sem alterar a mudança recebida', () => {
    const a = { camadas: new Set(['c0']), idsAlterados: new Set(['f1']), selecaoAfetada: false };
    const b = { camadas: new Set(['c1']), idsAlterados: new Set(['f2']), selecaoAfetada: true };
    const acc = mesclarMudancasFeicoes(mesclarMudancasFeicoes(null, a), b);
    expect([...(acc.camadas as Set<string>)].sort()).toEqual(['c0', 'c1']);
    expect([...acc.idsAlterados].sort()).toEqual(['f1', 'f2']);
    expect(acc.selecaoAfetada).toBe(true);
    expect([...a.camadas]).toEqual(['c0']);
    expect([...b.idsAlterados]).toEqual(['f2']);
    expect(mesclarMudancasFeicoes(acc, { ...b, camadas: 'todas' }).camadas).toBe('todas');
    // Depois de 'todas', camadas novas não voltam a ser um conjunto
    expect(mesclarMudancasFeicoes(acc, a).camadas).toBe('todas');
  });

  it('posicaoDaFeicao acompanha reordenação no lugar e troca de array', () => {
    const lista = [feicao('a', 'c'), feicao('b', 'c'), feicao('c', 'c')];
    expect(posicaoDaFeicao(lista, 'b')).toBe(1);
    lista.reverse();
    expect(posicaoDaFeicao(lista, 'b')).toBe(1);
    expect(posicaoDaFeicao(lista, 'a')).toBe(2);
    expect(posicaoDaFeicao(lista, 'z')).toBe(-1);
    lista.push(feicao('d', 'c'));
    expect(posicaoDaFeicao(lista, 'd')).toBe(3);
    expect(posicaoDaFeicao(null as unknown as FeicaoItem[], 'a')).toBe(-1);
  });

  describe('cabeçalho de camada fixo no topo (sticky)', () => {
    const linhaCamada = (el: UICamadas, id: string) => buscarPorAtributo(sr(el), 'data-layer-row', id)!;

    beforeEach(() => {
      document.body.innerHTML = '';
      localStorage.clear();
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return this.id === 'ui-layer-tree-mount' || this.classList.contains('ui-camadas-corpo') ? ALTURA_ARVORE : 0;
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('marca apenas camadas expandidas cujos objetos ultrapassam a altura útil do painel', () => {
      // ALTURA_ARVORE = 500, H = 25 -> até 20 feições (500px) cabem; 21+ (525px) ultrapassam
      const camadas = camadasN(3);
      const feicoes = [
        ...Array.from({ length: 10 }, (_, i) => feicao(`a${i}`, 'c0')), // 250px <= 500px
        ...Array.from({ length: 21 }, (_, i) => feicao(`b${i}`, 'c1')), // 525px > 500px
        ...Array.from({ length: 50 }, (_, i) => feicao(`c${i}`, 'c2'))  // será recolhida
      ];
      const el = criarPainel(camadas, feicoes);
      linhaCamada(el, 'c2').querySelector<HTMLElement>('[data-layer-expand]')!.click();

      expect(linhaCamada(el, 'c0').classList.contains('ui-layer-row-fixa')).toBe(false);
      expect(linhaCamada(el, 'c1').classList.contains('ui-layer-row-fixa')).toBe(true);
      expect(linhaCamada(el, 'c2').classList.contains('ui-layer-row-fixa')).toBe(false);

      // Expandir c2 (50 feições = 1250px > 500px) ativa a classe fixa; recolher remove
      linhaCamada(el, 'c2').querySelector<HTMLElement>('[data-layer-expand]')!.click();
      expect(linhaCamada(el, 'c2').classList.contains('ui-layer-row-fixa')).toBe(true);
      linhaCamada(el, 'c2').querySelector<HTMLElement>('[data-layer-expand]')!.click();
      expect(linhaCamada(el, 'c2').classList.contains('ui-layer-row-fixa')).toBe(false);
    });

    it('atualização incremental adiciona e remove ui-layer-row-fixa ao cruzar a altura útil', () => {
      const camadas = camadasN(1);
      const iniciais = Array.from({ length: 18 }, (_, i) => feicao(`f${i}`, 'c0')); // 450px <= 500px
      const el = criarPainel(camadas, iniciais);
      expect(linhaCamada(el, 'c0').classList.contains('ui-layer-row-fixa')).toBe(false);

      // Adiciona mais 5 feições (total 23 * 25 = 575px > 500px) em lote
      el.emLote(() => {
        for (let i = 18; i < 23; i++) el.adicionarFeicao(feicao(`f${i}`, 'c0'));
      });
      expect(linhaCamada(el, 'c0').classList.contains('ui-layer-row-fixa')).toBe(true);

      // Remove 5 feições (volta para 18 * 25 = 450px <= 500px)
      el.emLote(() => {
        for (let i = 18; i < 23; i++) el.removerFeicao(`f${i}`);
      });
      expect(linhaCamada(el, 'c0').classList.contains('ui-layer-row-fixa')).toBe(false);
    });

    it('redimensionar a altura útil do painel atualiza as camadas fixas no próximo quadro', async () => {
      let alturaAtual = 500;
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return this.id === 'ui-layer-tree-mount' || this.classList.contains('ui-camadas-corpo') ? alturaAtual : 0;
      });

      const el = criarPainel(camadasN(1), Array.from({ length: 12 }, (_, i) => feicao(`f${i}`, 'c0'))); // 300px
      expect(linhaCamada(el, 'c0').classList.contains('ui-layer-row-fixa')).toBe(false);

      // Painel encolhe para 200px: 300px > 200px -> passa a fixar no topo
      alturaAtual = 200;
      arvore(el).dispatchEvent(new Event('scroll'));
      await new Promise((r) => setTimeout(r, 30));
      expect(linhaCamada(el, 'c0').classList.contains('ui-layer-row-fixa')).toBe(true);
    });

    it('subcamadas e grupo pai com objetos além da altura útil ficam ambos fixos; sem viewport fica vazio', () => {
      const camadas: CamadaItem[] = [
        { id: 'pai', name: 'Grupo Pai', isGroup: true },
        { id: 'filha', name: 'Subcamada', parentId: 'pai' }
      ];
      const feicoes = Array.from({ length: 25 }, (_, i) => feicao(`f${i}`, 'filha'));
      const porCamada = new Map<string, FeicaoItem[]>([['filha', feicoes]]);
      const estrutura = estruturarArvore({
        hierarquia: construirHierarquiaCamadas(camadas),
        feicoesPorCamada: porCamada,
        expandida: () => true,
        limite: () => Infinity
      });

      expect(posicionarJanelas(estrutura, null).camadasFixas.size).toBe(0);
      expect(posicionarJanelas(estrutura, { topo: 0, altura: 0, alturaLinha: 25 }).camadasFixas.size).toBe(0);

      const com = posicionarJanelas(estrutura, { topo: 0, altura: 500, alturaLinha: 25 });
      expect(com.camadasFixas.has('pai')).toBe(true);
      expect(com.camadasFixas.has('filha')).toBe(true);
    });
  });
});
