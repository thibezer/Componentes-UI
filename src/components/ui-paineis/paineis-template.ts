/* ====================================================
   UI Painéis - Template Estático e AdoptedStyleSheets
   ==================================================== */

const HTML_INTERNO_PAINEIS = '<slot></slot>';

let _sheetCache: CSSStyleSheet | null = null;

/** Monta o Shadow DOM do `<ui-paineis>` (com fallback seguro para `<style>`). */
export function montarShadowPaineis(shadow: ShadowRoot, estilos: string): void {
  const suportaAdopted =
    typeof CSSStyleSheet !== 'undefined' &&
    'adoptedStyleSheets' in shadow &&
    typeof CSSStyleSheet.prototype.replaceSync === 'function';

  if (suportaAdopted) {
    if (!_sheetCache) {
      _sheetCache = new CSSStyleSheet();
      _sheetCache.replaceSync(estilos);
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.innerHTML = HTML_INTERNO_PAINEIS;
    return;
  }

  shadow.innerHTML = `<style>${estilos}</style>${HTML_INTERNO_PAINEIS}`;
}
