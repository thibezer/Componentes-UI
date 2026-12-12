/* ====================================================
   UI Camadas - Viewport, Medição e Rolagem Virtual
   Responsabilidade única: ler área visível da árvore, medir altura de linha,
   revelar feições selecionadas e calcular o lado da borda voltada ao canvas.
   ==================================================== */

import {
  ALTURA_LINHA_PADRAO,
  scrollParaRevelar,
  topoDaFeicao,
  type PlanoArvore,
  type ViewportVirtual
} from './camadas-virtual';
import { garantirLinhaTabulavel, linhaPorChave } from './camadas-janela-dom';
import type { ResultadoParcial } from './camadas-render';

/** Lê a altura real de uma linha (com cache por densidade) ou usa o padrão do CSS. */
export function medirAlturaLinhaNoShadow(
  shadow: ShadowRoot,
  densidade: 'normal' | 'compacto',
  cache: number | null
): { altura: number; novoCache: number | null } {
  if (cache !== null) return { altura: cache, novoCache: cache };
  const linha = shadow.querySelector<HTMLElement>('.ui-feat-row, .ui-layer-row');
  const medida = linha ? linha.offsetHeight : 0;
  if (medida > 0) return { altura: medida, novoCache: medida };
  return {
    altura: densidade === 'compacto' ? ALTURA_LINHA_PADRAO.compacto : ALTURA_LINHA_PADRAO.normal,
    novoCache: null
  };
}

/** Lê a área visível atual da árvore (apenas leituras de layout). Sem altura não há virtualização. */
export function lerViewportArvore(
  shadow: ShadowRoot,
  corpoElement: HTMLElement | null | undefined,
  alturaLinha: number
): ViewportVirtual | null {
  const arvore = shadow.getElementById('ui-layer-tree-mount');
  const altura = arvore ? arvore.clientHeight : corpoElement?.clientHeight ?? 0;
  if (!(altura > 0)) return null;
  const drawer = shadow.querySelector<HTMLElement>('.ui-layer-settings-drawer');
  const aviso = shadow.querySelector<HTMLElement>('.ui-truncate-notice');
  const alturaAviso = aviso ? aviso.offsetHeight : 0;
  return {
    topo: arvore ? arvore.scrollTop : 0,
    altura,
    alturaLinha,
    alturaDrawer: drawer ? drawer.offsetHeight : undefined,
    alturaAviso: alturaAviso > 0 ? alturaAviso + 10 : undefined
  };
}

/** Aplica ajuste de foco e tabulação após atualização parcial da janela virtual. */
export function restaurarFocoAposAtualizacaoParcial(
  shadow: ShadowRoot,
  chaveLinhaFocada: string | null,
  resultado: ResultadoParcial
): void {
  if (!resultado.focoPerdido && !resultado.tabulavelRemovida) return;
  const arvore = shadow.getElementById('ui-layer-tree-mount');
  if (!arvore) return;
  garantirLinhaTabulavel(arvore, chaveLinhaFocada);
  if (resultado.focoPerdido) {
    if (!arvore.hasAttribute('tabindex')) arvore.setAttribute('tabindex', '-1');
    arvore.focus({ preventScroll: true });
  }
}

/** Calcula o lado em que o painel encosta no canvas para aplicar a borda divisória. */
export function detectarBordaCanvas(
  host: HTMLElement,
  explicito: string | null
): 'esquerda' | 'direita' | 'ambas' | 'nenhuma' {
  if (explicito === 'esquerda' || explicito === 'direita' || explicito === 'ambas' || explicito === 'nenhuma') {
    return explicito;
  }

  let lado: 'esquerda' | 'direita' | 'ambas' | 'nenhuma' = 'esquerda';
  if (typeof window !== 'undefined' && typeof host.getBoundingClientRect === 'function') {
    const rect = host.getBoundingClientRect();
    const larguraTela = window.innerWidth || 0;
    if (rect.width > 0 && larguraTela > 0) {
      const encostadoEsquerda = rect.left <= 2;
      const encostadoDireita = larguraTela - rect.right <= 2;
      if (encostadoDireita && !encostadoEsquerda) lado = 'esquerda';
      else if (encostadoEsquerda && !encostadoDireita) lado = 'direita';
      else if (encostadoEsquerda && encostadoDireita) lado = 'nenhuma';
      else lado = 'ambas';
    }
  }
  return lado;
}

/** Calcula o alvo de rolagem para revelar uma feição dentro do plano virtual. */
export function calcularAlvoScrollFeicao(
  plano: PlanoArvore,
  feicaoId: string,
  viewport: ViewportVirtual | null
): number | null {
  const topo = topoDaFeicao(plano, feicaoId);
  if (topo === null || !viewport) return null;
  return scrollParaRevelar(topo, plano.alturaLinha, viewport.topo, viewport.altura);
}

/** Retorna se a feição já está renderizada no DOM da árvore. */
export function feicaoRenderizadaNoShadow(shadow: ShadowRoot, feicaoId: string): boolean {
  return linhaPorChave(shadow, `F:${feicaoId}`) !== null;
}
