/* ====================================================
   UI Texto Editável - Template e Atributos Observados
   ==================================================== */

export const ATRIBUTOS_OBSERVADOS_TEXTO_EDITAVEL = [
  'valor',
  'value',
  'placeholder',
  'variante',
  'tamanho',
  'disabled',
  'desabilitado',
  'readonly',
  'somente-leitura',
  'ao-perder-foco',
  'obrigatorio',
  'required',
  'maxlength',
  'limite-caracteres',
  'name',
  'nome',
  'aria-label'
] as const;

const HTML_INTERNO_TEXTO_EDITAVEL = `
  <div class="ui-texto-editavel ui-texto-editavel--secundario" data-modo="leitura" part="base">
    <button 
      class="ui-texto-editavel__botao" 
      part="botao" 
      type="button"
      aria-description="Pressione Enter ou clique duas vezes para editar"
    >
      <span class="ui-texto-editavel__texto" part="texto"></span>
    </button>
    <input 
      class="ui-texto-editavel__input" 
      part="input" 
      type="text" 
      autocomplete="off" 
      spellcheck="false" 
    />
  </div>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

export function criarTemplateTextoEditavel(estilos: string): string {
  return `<style>${estilos}</style>${HTML_INTERNO_TEXTO_EDITAVEL}`;
}

/**
 * Monta o Shadow DOM usando `<template>` estático cacheado e `adoptedStyleSheets`
 * (com fallback seguro para `<style>` quando não suportado).
 */
export function montarShadowTextoEditavel(shadow: ShadowRoot, estilos: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_TEXTO_EDITAVEL;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = criarTemplateTextoEditavel(estilos);
}
