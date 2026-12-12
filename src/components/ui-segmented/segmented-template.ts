import { UISegmentedOpcao } from './ui-segmented';
import { ATRIBUTOS_DEGRADE } from '../../core/degrade';

export const ATRIBUTOS_OBSERVADOS_SEGMENTED = [
  'valor',
  'value',
  'name',
  'disabled',
  'tamanho',
  'size',
  'densidade',
  'altura',
  'height',
  'largura-total',
  'full-width',
  'obrigatorio',
  'required',
  'mensagem-validacao',
  ...ATRIBUTOS_DEGRADE
];

const HTML_INTERNO_SEGMENTED = `
  <div class="ui-segmented ui-segmented--md" part="base" role="radiogroup">
    <div class="ui-segmented__indicador" part="indicador"></div>
    <div class="ui-segmented__track" style="display: contents;"></div>
    <slot style="display: none;"></slot>
  </div>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

/**
 * Monta o Shadow DOM do `<ui-segmented>` usando `<template>` estático cacheado
 * e `adoptedStyleSheets` compartilhado (com fallback seguro para `<style>`).
 */
export function montarShadowSegmented(shadow: ShadowRoot, estilos: string): void {
  const suportaAdopted =
    typeof CSSStyleSheet !== 'undefined' &&
    'adoptedStyleSheets' in shadow &&
    typeof CSSStyleSheet.prototype.replaceSync === 'function';

  if (suportaAdopted && typeof document !== 'undefined') {
    if (!_sheetCache) {
      _sheetCache = new CSSStyleSheet();
      _sheetCache.replaceSync(estilos);
    }
    if (!_templateCache) {
      _templateCache = document.createElement('template');
      _templateCache.innerHTML = HTML_INTERNO_SEGMENTED;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${estilos}</style>${HTML_INTERNO_SEGMENTED}`;
}

export function criarBotaoOpcao(
  opcao: UISegmentedOpcao,
  indice: number,
  valorAtual: string,
  desabilitadoGeral: boolean,
  onClique: () => void
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('role', 'radio');
  btn.className = 'ui-segmented__item';
  btn.setAttribute('part', opcao.valor === valorAtual ? 'opcao opcao-selecionada' : 'opcao');
  btn.dataset.valor = opcao.valor;
  btn.dataset.indice = String(indice);

  const isAtivo = opcao.valor === valorAtual;
  btn.setAttribute('aria-checked', String(isAtivo));
  btn.tabIndex = isAtivo ? 0 : -1;

  if (isAtivo) {
    btn.classList.add('ui-segmented__item--ativo');
  }

  if (desabilitadoGeral || opcao.disabled) {
    btn.disabled = true;
  }

  if (opcao.icone) {
    const spanIcone = document.createElement('span');
    spanIcone.className = 'ui-segmented__icone';
    spanIcone.setAttribute('part', 'icone');
    const iconeEl = document.createElement('ui-icone');
    iconeEl.setAttribute('nome', opcao.icone);
    iconeEl.setAttribute('tamanho', '14');
    spanIcone.appendChild(iconeEl);
    btn.appendChild(spanIcone);
  }

  const spanTexto = document.createElement('span');
  spanTexto.className = 'ui-segmented__texto';
  spanTexto.setAttribute('part', 'texto');
  spanTexto.textContent = opcao.rotulo;
  btn.appendChild(spanTexto);

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClique();
  });

  return btn;
}
