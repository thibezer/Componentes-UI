/* ====================================================
   UI Camadas - Teclado e Acessibilidade
   Escape, ativação por Enter/Espaço dos controles-ícone e
   navegação por setas entre as linhas da árvore (roving tabindex)
   ==================================================== */

import { ListenerBag } from '../../core/listener-bag';
import { focoEmCampoDeTexto } from '../../core/alvo-digitavel';
import { CamadasHostCompleto } from './camadas-host';
import { buscarPorAtributo } from './camadas-utils';
import { idsVisiveisNoHost } from './camadas-selecao-api';
import { chaveDaLinha } from './camadas-janela-dom';

const SEL_CONTROLES = '[role="button"][tabindex]';
const SEL_LINHAS = '[data-layer-row], [data-feat-row]';
const TIPOS_INPUT_NAO_TEXTUAIS = ['color', 'range', 'checkbox', 'radio', 'button'];

/**
 * Campos onde o usuário digita: Esc e as demais teclas pertencem ao campo, não ao painel.
 * Usa composedPath porque, ouvindo no host, `event.target` é reapontado para o próprio host.
 */
function ehCampoDeTexto(el: EventTarget | undefined): boolean {
  if (!el || !(el instanceof Element)) return false;
  if (el instanceof HTMLInputElement && TIPOS_INPUT_NAO_TEXTUAIS.includes(el.type)) return false;
  return focoEmCampoDeTexto({ composedPath: () => [el] } as unknown as Event);
}

function linhasNavegaveis(corpo: HTMLElement): HTMLElement[] {
  return Array.from(corpo.querySelectorAll<HTMLElement>(SEL_LINHAS)).filter((linha) => {
    const filhos = linha.closest<HTMLElement>('.ui-children-container');
    return !(filhos && filhos.style.display === 'none') && !linha.classList.contains('ui-search-hidden');
  });
}

/**
 * Linhas navegáveis a partir da linha `alvo`: pelo modelo (a ordem da tela, incluindo linhas que a lista virtual
 * deixou fora do DOM, criadas sob demanda) ou, sem modelo, pelas linhas do DOM.
 */
interface Navegacao {
  indice: number;
  total: number;
  linhaEm(i: number): HTMLElement | undefined;
}

function criarNavegacao(host: CamadasHostCompleto, corpo: HTMLElement, alvo: HTMLElement): Navegacao {
  const ordem = host.ordemLinhasNavegaveis?.() ?? null;
  const chave = chaveDaLinha(alvo);
  const indice = ordem && chave ? ordem.indexOf(chave) : -1;
  if (ordem && indice !== -1 && host.garantirLinhaRenderizada) {
    const garantir = host.garantirLinhaRenderizada.bind(host);
    return {
      indice,
      total: ordem.length,
      linhaEm: (i) => (i >= 0 && i < ordem.length ? garantir(ordem[i]) ?? undefined : undefined)
    };
  }
  const linhas = linhasNavegaveis(corpo);
  return { indice: linhas.indexOf(alvo), total: linhas.length, linhaEm: (i) => linhas[i] };
}

function focarLinha(corpo: HTMLElement, alvo: HTMLElement | undefined): void {
  if (!alvo) return;
  corpo.querySelectorAll<HTMLElement>(SEL_LINHAS).forEach((l) => l.setAttribute('tabindex', '-1'));
  alvo.setAttribute('tabindex', '0');
  alvo.focus();
}

function ativarLinha(linha: HTMLElement, e: KeyboardEvent): void {
  linha.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      ctrlKey: e.ctrlKey || e.metaKey,
      shiftKey: e.shiftKey
    })
  );
}

const eventosEscapeTratados = new WeakSet<KeyboardEvent>();

function aoPressionarEscape(host: CamadasHostCompleto, shadow: ShadowRoot, e: KeyboardEvent): void {
  if (eventosEscapeTratados.has(e) || e.defaultPrevented) return;
  if (ehCampoDeTexto(e.composedPath()[0])) return;

  // Cancela confirmação pendente de exclusão do rodapé ou drawer (restaurando rótulo e limpando timer)
  const delBtn = shadow.querySelector('.confirming') as HTMLElement | null;
  if (delBtn) {
    eventosEscapeTratados.add(e);
    e.preventDefault();
    delBtn.dispatchEvent(new Event('ui-cancelar-confirmacao'));
    delBtn.classList.remove('confirming');
    return;
  }

  if (host.activeSettingsLayerId) {
    eventosEscapeTratados.add(e);
    e.preventDefault();
    const layerId = host.activeSettingsLayerId;
    host.activeSettingsLayerId = null;
    host.solicitarRenderizacao();
    // Devolve o foco ao botão de configurações que abriu o drawer
    buscarPorAtributo(shadow, 'data-layer-settings', layerId)?.focus();
    return;
  }

  if (host.selectedFeatureIds.size > 0 || host.selectedLayerIds.size > 0) {
    eventosEscapeTratados.add(e);
    e.preventDefault();
    if (host.selectedFeatureIds.size > 0) host.limparSelecao(true);
    if (host.selectedLayerIds.size > 0) host.limparSelecaoCamadas(true);
  }
}

function aoPressionarTeclaNoCorpo(
  host: CamadasHostCompleto,
  corpo: HTMLElement,
  shadow: ShadowRoot,
  e: KeyboardEvent
): void {
  const origem = e.composedPath()[0];
  if (!(origem instanceof HTMLElement) || ehCampoDeTexto(origem)) return;
  let alvo: HTMLElement = origem;

  // Foco na própria árvore (a linha focada saiu da janela virtual): as teclas continuam da linha lembrada
  if (alvo.id === 'ui-layer-tree-mount' && host.chaveLinhaFocada && host.garantirLinhaRenderizada) {
    const lembrada = host.garantirLinhaRenderizada(host.chaveLinhaFocada);
    if (!lembrada) return;
    lembrada.focus({ preventScroll: true });
    alvo = lembrada;
  }

  // Controles-ícone (olho, cadeado, chevron, target, cards de mapa base) ativam com Enter/Espaço
  if ((e.key === 'Enter' || e.key === ' ') && alvo.matches(SEL_CONTROLES)) {
    e.preventDefault();
    alvo.click();
    return;
  }

  if (!alvo.matches(SEL_LINHAS)) return;
  const linhaAtual = alvo;
  // Só as teclas de navegação percorrem a ordem da árvore (pode ter milhares de linhas fora do DOM)
  const ehNavegacao = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'ArrowRight'].includes(e.key);
  const nav = ehNavegacao ? criarNavegacao(host, corpo, linhaAtual) : null;
  const idx = nav ? nav.indice : -1;

  // Atalho F2: renomeação inline na linha focada
  if (e.key === 'F2') {
    e.preventDefault();
    const layerId = alvo.getAttribute('data-layer-row');
    const featId = alvo.getAttribute('data-feat-row');
    const trigger = layerId
      ? buscarPorAtributo(alvo, 'data-layer-name-trigger', layerId)
      : featId
      ? buscarPorAtributo(alvo, 'data-feat-name-trigger', featId)
      : null;
    if (trigger) {
      trigger.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    }
    return;
  }

  // Atalho Ctrl+A / Cmd+A: seleciona todas as feições visíveis
  if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
    e.preventDefault();
    const visiveis = idsVisiveisNoHost(host);
    if (visiveis.length > 0) {
      host.selecionarFeicoes(visiveis, true);
    }
    return;
  }

  // Atalho Delete: aciona exclusão coletiva de feições ou de camadas selecionadas
  if (e.key === 'Delete') {
    const btnDel = shadow.getElementById('btn-footer-del');
    if (btnDel && !btnDel.hasAttribute('disabled') && host.selectedFeatureIds.size > 0) {
      e.preventDefault();
      btnDel.click();
      return;
    }
    const btnDelLayer = shadow.getElementById('btn-footer-del-layer');
    if (btnDelLayer && !btnDelLayer.hasAttribute('disabled') && host.selectedLayerIds.size > 0) {
      e.preventDefault();
      btnDelLayer.click();
      return;
    }
  }

  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault();
      if (nav) focarLinha(corpo, nav.linhaEm(Math.min(nav.total - 1, idx + 1)));
      break;
    case 'ArrowUp':
      e.preventDefault();
      if (nav) focarLinha(corpo, nav.linhaEm(Math.max(0, idx - 1)));
      break;
    case 'Home':
      e.preventDefault();
      if (nav) focarLinha(corpo, nav.linhaEm(0));
      break;
    case 'End':
      e.preventDefault();
      if (nav) focarLinha(corpo, nav.linhaEm(nav.total - 1));
      break;
    case 'ArrowRight': {
      // Linha de bloco: ArrowRight expande; já expandida, vai ao primeiro membro
      const blocoId = linhaAtual.getAttribute('data-bloco-row');
      if (blocoId && nav) {
        if (linhaAtual.getAttribute('aria-expanded') !== 'true') {
          e.preventDefault();
          host.alternarBloco?.(blocoId, true);
        } else if (idx + 1 < nav.total) {
          e.preventDefault();
          focarLinha(corpo, nav.linhaEm(idx + 1));
        }
        return;
      }
      const layerId = linhaAtual.getAttribute('data-layer-row');
      if (!layerId || !nav) return;
      const grupo = linhaAtual.closest('.ui-layer-group');
      const expandida = grupo?.getAttribute('aria-expanded') === 'true';
      if (!expandida) {
        e.preventDefault();
        buscarPorAtributo(shadow, 'data-layer-expand', layerId)?.click();
      } else if (idx + 1 < nav.total) {
        // WAI-ARIA Treeview: numa camada já expandida, ArrowRight move o foco para o primeiro filho visível
        const proxima = nav.linhaEm(idx + 1);
        if (proxima && grupo?.contains(proxima)) {
          e.preventDefault();
          focarLinha(corpo, proxima);
        }
      }
      break;
    }
    case 'ArrowLeft': {
      // Bloco expandido: ArrowLeft recolhe; membro: volta à linha do bloco (o mestre)
      const blocoAberto = alvo.getAttribute('data-bloco-row');
      if (blocoAberto && alvo.getAttribute('aria-expanded') === 'true') {
        e.preventDefault();
        host.alternarBloco?.(blocoAberto, true);
        return;
      }
      const membroDe = alvo.getAttribute('data-bloco-membro');
      const linhaMestre = membroDe ? buscarPorAtributo(corpo, 'data-bloco-row', membroDe) : null;
      if (linhaMestre) {
        e.preventDefault();
        focarLinha(corpo, linhaMestre);
        return;
      }
      const layerId = alvo.getAttribute('data-layer-row');
      if (layerId) {
        const grupo = alvo.closest('.ui-layer-group');
        const expandida = grupo?.getAttribute('aria-expanded') === 'true';
        if (expandida) {
          e.preventDefault();
          buscarPorAtributo(shadow, 'data-layer-expand', layerId)?.click();
        } else {
          // WAI-ARIA Treeview: numa subcamada recolhida, ArrowLeft move o foco para o grupo pai
          const grupoPai = grupo?.parentElement?.closest('.ui-layer-group');
          const idPai = grupoPai?.getAttribute('data-layer-id');
          const linhaPai = idPai ? buscarPorAtributo(corpo, 'data-layer-row', idPai) : null;
          if (linhaPai) {
            e.preventDefault();
            focarLinha(corpo, linhaPai);
          }
        }
        return;
      }
      // WAI-ARIA Treeview: numa feição (folha), ArrowLeft move o foco para a linha da camada pai
      const camadaPaiId = alvo.getAttribute('data-feat-layer');
      const linhaCamada = camadaPaiId ? buscarPorAtributo(corpo, 'data-layer-row', camadaPaiId) : null;
      if (linhaCamada) {
        e.preventDefault();
        focarLinha(corpo, linhaCamada);
      }
      break;
    }
    case 'Enter':
    case ' ':
      e.preventDefault();
      ativarLinha(alvo, e);
      break;
  }
}

export function conectarTecladoEAcessibilidade(
  host: CamadasHostCompleto,
  hostElement: HTMLElement,
  shadow: ShadowRoot,
  corpo: HTMLElement,
  listeners: ListenerBag
): void {
  listeners.add(hostElement, 'keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') aoPressionarEscape(host, shadow, e);
  });

  if (typeof document !== 'undefined') {
    listeners.add(document, 'keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoPressionarEscape(host, shadow, e);
    });
  }

  listeners.add(corpo, 'keydown', (e: KeyboardEvent) => aoPressionarTeclaNoCorpo(host, corpo, shadow, e));

  // Mantém exatamente uma linha na ordem de Tab: a que recebeu o foco por último
  listeners.add(corpo, 'focusin', (e: FocusEvent) => {
    const alvo = e.composedPath()[0];
    if (alvo instanceof HTMLElement && alvo.matches(SEL_LINHAS)) {
      corpo.querySelectorAll<HTMLElement>(SEL_LINHAS).forEach((l) => l.setAttribute('tabindex', '-1'));
      alvo.setAttribute('tabindex', '0');
      // Lembrada mesmo que a lista virtual tire a linha do DOM ao rolar
      host.chaveLinhaFocada = chaveDaLinha(alvo);
    }
  });
}
