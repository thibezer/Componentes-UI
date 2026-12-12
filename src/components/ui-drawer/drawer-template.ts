/* ====================================================
   UI Drawer - Template Estático e AdoptedStyleSheets
   ==================================================== */

const HTML_INTERNO_DRAWER = `
  <div class="ui-drawer__backdrop" part="fundo"></div>
  <aside class="ui-drawer__painel" part="painel" role="dialog" aria-modal="true" tabindex="-1">
    <div class="ui-drawer__header" part="cabecalho">
      <div class="ui-drawer__titulo-container">
        <h3 class="ui-drawer__titulo" part="titulo"></h3>
        <p class="ui-drawer__descricao" part="descricao" style="display: none;"></p>
      </div>
      <button type="button" class="ui-drawer__close" part="fechar" aria-label="Fechar painel lateral" title="Fechar">✕</button>
    </div>
    <div class="ui-drawer__body" part="corpo">
      <slot></slot>
    </div>
    <div class="ui-drawer__footer" part="rodape">
      <slot name="rodape"></slot>
      <slot name="footer"></slot>
    </div>
  </aside>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

/**
 * Monta o Shadow DOM do `<ui-drawer>` usando `<template>` estático cacheado
 * e `adoptedStyleSheets` compartilhado (com fallback seguro para `<style>`).
 */
export function montarShadowDrawer(shadow: ShadowRoot, estilos: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_DRAWER;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${estilos}</style>${HTML_INTERNO_DRAWER}`;
}
