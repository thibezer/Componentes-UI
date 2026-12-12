/* ====================================================
   UI Modal - Template Estático e AdoptedStyleSheets
   ==================================================== */

const HTML_INTERNO_MODAL = `
  <div class="ui-modal__backdrop" part="fundo"></div>
  <div class="ui-modal__dialog" part="painel" role="dialog" aria-modal="true" tabindex="-1">
    <div class="ui-modal__handle" part="alca"></div>
    <div class="ui-modal__header" part="cabecalho">
      <h3 class="ui-modal__titulo" part="titulo"></h3>
      <button class="ui-modal__close" part="fechar" type="button" aria-label="Fechar modal" title="Fechar">✕</button>
    </div>
    <div class="ui-modal__body" part="corpo">
      <slot></slot>
    </div>
    <div class="ui-modal__footer" part="rodape">
      <slot name="rodape"></slot>
      <slot name="footer"></slot>
    </div>
  </div>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

/**
 * Monta o Shadow DOM do `<ui-modal>` usando `<template>` estático cacheado
 * e `adoptedStyleSheets` compartilhado (com fallback seguro para `<style>`).
 */
export function montarShadowModal(shadow: ShadowRoot, estilos: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_MODAL;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${estilos}</style>${HTML_INTERNO_MODAL}`;
}
