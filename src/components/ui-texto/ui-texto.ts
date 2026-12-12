import estilos from './ui-texto.css?inline';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { escolherInteiro, escolherOpcao, escolherOpcaoOpcional } from '../../core/opcoes';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

export type VarianteTexto = 
  | 'h1' 
  | 'h2' 
  | 'h3' 
  | 'h4' 
  | 'h5' 
  | 'h6' 
  | 'corpo' 
  | 'corpo-sm' 
  | 'caption' 
  | 'codigo';

export type CorTexto = 'primaria' | 'secundaria' | 'destaque' | 'erro' | 'sucesso' | 'alerta';
export type PesoTexto = 'normal' | 'medio' | 'seminegrito' | 'negrito';
export type AlinhamentoTexto = 'esquerda' | 'centro' | 'direita' | 'justificado';

const VARIANTES: readonly VarianteTexto[] = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'corpo', 'corpo-sm', 'caption', 'codigo'];
const CORES: readonly CorTexto[] = ['primaria', 'secundaria', 'destaque', 'erro', 'sucesso', 'alerta'];
const PESOS: readonly PesoTexto[] = ['normal', 'medio', 'seminegrito', 'negrito'];
const ALINHAMENTOS: readonly AlinhamentoTexto[] = ['esquerda', 'centro', 'direita', 'justificado'];

const TAGS_PERMITIDAS = new Set([
  'p', 'span', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'small', 'code', 'strong', 'em', 'label', 'blockquote', 'pre', 'b', 'i'
]);

const LINHAS_MAXIMO = 50;

const HTML_INTERNO_TEXTO = '<p class="ui-texto ui-texto--corpo" part="base"><slot></slot></p>';

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

function montarShadowTexto(shadow: ShadowRoot, cssText: string): void {
  const suportaAdopted =
    typeof CSSStyleSheet !== 'undefined' &&
    'adoptedStyleSheets' in shadow &&
    typeof CSSStyleSheet.prototype.replaceSync === 'function';

  if (suportaAdopted && typeof document !== 'undefined') {
    if (!_sheetCache) {
      _sheetCache = new CSSStyleSheet();
      _sheetCache.replaceSync(cssText);
    }
    if (!_templateCache) {
      _templateCache = document.createElement('template');
      _templateCache.innerHTML = HTML_INTERNO_TEXTO;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_TEXTO}`;
}

/**
 * Tipografia semântica do kit. Texto longo: `linhas` limita o bloco a N linhas com reticências
 * e o conteúdo quebra palavras muito compridas em vez de estourar o contêiner.
 *
 * @tag ui-texto
 * @element ui-texto
 *
 * @attr {string} variante - `h1`–`h6`, `corpo` (padrão), `corpo-sm`, `caption`, `codigo`.
 * @attr {string} tag - Tag semântica do elemento interno (somente tags de texto permitidas).
 * @attr {string} cor - `primaria`, `secundaria`, `destaque`, `erro`, `sucesso`, `alerta`.
 * @attr {string} peso - `normal`, `medio`, `seminegrito`, `negrito`.
 * @attr {string} alinhamento - `esquerda`, `centro`, `direita`, `justificado`.
 * @attr {boolean} truncar - Uma linha com reticências.
 * @attr {number} linhas - Limita a N linhas (1–50) com reticências; `truncar` tem prioridade.
 * @attr {boolean} inline - Exibe o host como `inline-block` em vez de `block`.
 *
 * @prop {VarianteTexto} variante - Variante tipográfica aplicada.
 * @prop {string | null} tag - Tag semântica explícita do elemento interno.
 * @prop {CorTexto | null} cor - Cor semântica do texto.
 * @prop {PesoTexto | null} peso - Peso tipográfico explícito.
 * @prop {AlinhamentoTexto | null} alinhamento - Alinhamento horizontal do texto.
 * @prop {boolean} truncar - Trunca em uma única linha com reticências.
 * @prop {number | null} linhas - Limite de linhas (1–50) com reticências.
 * @prop {boolean} inline - Define exibição inline-block no host.
 *
 * @slot - Conteúdo textual exibido pelo componente.
 *
 * @part base - O elemento de texto interno.
 * @csspart base - O elemento de texto interno.
 */
export class UITexto extends SafeHTMLElement {
  static get observedAttributes() {
    return ['variante', 'tag', 'cor', 'peso', 'alinhamento', 'truncar', 'linhas', ...ATRIBUTOS_DEGRADE];
  }

  private container: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;

  constructor() {
    super();
    // Em SSR/ambientes sem DOM o elemento fica inerte: nenhum método abaixo é executado
    if (typeof this.attachShadow === 'function' && typeof document !== 'undefined') {
      this.shadow = this.attachShadow({ mode: 'open' });
      montarShadowTexto(this.shadow, estilos);
      this.container = this.shadow.querySelector('.ui-texto');
    }
  }

  connectedCallback() {
    this.render();
  }

  attributeChangedCallback(_name: string, oldValue: string | null, newValue: string | null) {
    if (oldValue === newValue) return;
    this.render();
  }

  get variante(): VarianteTexto {
    return escolherOpcao(this.getAttribute('variante'), VARIANTES, 'corpo');
  }

  set variante(val: string | null) {
    if (val == null || val === '') this.removeAttribute('variante');
    else this.setAttribute('variante', val);
  }

  get tag(): string | null {
    return this.getAttribute('tag');
  }

  set tag(val: string | null) {
    if (val == null || val === '') this.removeAttribute('tag');
    else this.setAttribute('tag', val);
  }

  get cor(): CorTexto | null {
    return escolherOpcaoOpcional(this.getAttribute('cor'), CORES);
  }

  set cor(val: string | null) {
    if (val == null || val === '') this.removeAttribute('cor');
    else this.setAttribute('cor', val);
  }

  get peso(): PesoTexto | null {
    return escolherOpcaoOpcional(this.getAttribute('peso'), PESOS);
  }

  set peso(val: string | null) {
    if (val == null || val === '') this.removeAttribute('peso');
    else this.setAttribute('peso', val);
  }

  get alinhamento(): AlinhamentoTexto | null {
    return escolherOpcaoOpcional(this.getAttribute('alinhamento'), ALINHAMENTOS);
  }

  set alinhamento(val: string | null) {
    if (val == null || val === '') this.removeAttribute('alinhamento');
    else this.setAttribute('alinhamento', val);
  }

  get truncar(): boolean {
    return this.hasAttribute('truncar');
  }

  set truncar(val: boolean) {
    if (val) this.setAttribute('truncar', '');
    else this.removeAttribute('truncar');
  }

  get linhas(): number | null {
    const n = escolherInteiro(this.getAttribute('linhas'), 1, LINHAS_MAXIMO, 0);
    return n > 0 ? n : null;
  }

  set linhas(val: number | string | null) {
    if (val == null || val === '') {
      this.removeAttribute('linhas');
      return;
    }
    this.setAttribute('linhas', String(val));
  }

  get inline(): boolean {
    return this.hasAttribute('inline');
  }

  set inline(val: boolean) {
    if (val) this.setAttribute('inline', '');
    else this.removeAttribute('inline');
  }

  private resolveTag(): string {
    const customTag = this.getAttribute('tag');
    if (customTag) {
      const normalizada = customTag.toLowerCase().trim();
      if (TAGS_PERMITIDAS.has(normalizada)) {
        return normalizada;
      }
      console.warn(`[ui-texto] Tag "${customTag}" não permitida ou inválida. Utilizando fallback semântico.`);
    }

    const variante = escolherOpcao(this.getAttribute('variante'), VARIANTES, 'corpo');
    switch (variante) {
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        return variante;
      case 'caption':
        return 'small';
      case 'codigo':
        return 'code';
      case 'corpo-sm':
      case 'corpo':
      default:
        return 'p';
    }
  }

  private render() {
    const { container, shadow } = this;
    if (!container || !shadow) return;

    const tagName = this.resolveTag();
    const variante = escolherOpcao(this.getAttribute('variante'), VARIANTES, 'corpo');
    const cor = escolherOpcaoOpcional(this.getAttribute('cor'), CORES);
    const peso = escolherOpcaoOpcional(this.getAttribute('peso'), PESOS);
    const alinhamento = escolherOpcaoOpcional(this.getAttribute('alinhamento'), ALINHAMENTOS);
    const truncar = this.hasAttribute('truncar');
    const linhas = truncar ? 0 : escolherInteiro(this.getAttribute('linhas'), 1, LINHAS_MAXIMO, 0);

    // Re-criar o elemento semântico se a tag mudar
    let alvo = container;
    if (container.tagName.toLowerCase() !== tagName) {
      alvo = document.createElement(tagName);
      alvo.setAttribute('part', 'base');
      alvo.appendChild(document.createElement('slot'));
      shadow.replaceChild(alvo, container);
      this.container = alvo;
    }

    const classes = ['ui-texto', `ui-texto--${variante}`];

    if (cor) classes.push(`ui-texto--cor-${cor}`);
    if (peso) classes.push(`ui-texto--peso-${peso}`);
    if (alinhamento) classes.push(`ui-texto--alinhamento-${alinhamento}`);
    if (truncar) classes.push('ui-texto--truncar');
    if (linhas > 0) classes.push('ui-texto--linhas');

    alvo.className = classes.join(' ');
    if (linhas > 0) alvo.style.setProperty('--ui-texto-linhas', String(linhas));
    else alvo.style.removeProperty('--ui-texto-linhas');
    aplicarDegradeNoElemento(this, alvo);
  }
}

definirCustomElement('ui-texto', UITexto);
