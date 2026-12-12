import estilos from './ui-skeleton.css?inline';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

/** Limite de linhas: um atributo hostil (`linhas="100000000"`) não pode criar milhões de nós. */
const MAX_LINHAS = 100;
const NUMERO_PURO_RE = /^\d+(\.\d+)?$/;

export type VarianteSkeleton = 'texto' | 'circular' | 'retangular' | 'card';
export type AnimacaoSkeleton = 'shimmer' | 'pulso' | 'nenhum';

const HTML_INTERNO_SKELETON = '<div class="ui-skeleton-container"></div>';

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

function montarShadowSkeleton(shadow: ShadowRoot, cssText: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_SKELETON;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_SKELETON}`;
}

function normalizarMedida(valor: string | null): string | null {
  if (!valor) return null;
  const limpo = valor.trim();
  if (!limpo) return null;
  return NUMERO_PURO_RE.test(limpo) ? `${limpo}px` : limpo;
}

/**
 * Placeholder estrutural animado (Skeleton Loader) para estados de carregamento.
 *
 * @tag ui-skeleton
 * @alias ui-esqueleto
 *
 * @attr {string} variante - Forma do placeholder: `texto` | `circular` | `retangular` | `card` (sinônimo: `variant`)
 * @attr {string} largura - Largura CSS ou número em px (sinônimo: `width`)
 * @attr {string} altura - Altura CSS ou número em px (sinônimo: `height`)
 * @attr {string} raio - Raio de borda CSS ou número em px (sinônimo: `radius`)
 * @attr {number} linhas - Quantidade de linhas de texto, limitado a 100 (sinônimos: `lines`, `count`)
 * @attr {string} animado - Tipo de animação: `shimmer` | `pulso` | `nenhum` (sinônimo: `animated`)
 * @attr {boolean} inline - Exibe o componente como `inline-block`
 * @attr {string} aria-label - Quando definido, promove o esqueleto para região de status anunciável
 *
 * @csspart base - Elemento ou contêiner principal do esqueleto.
 * @csspart midia - Bloco de mídia na variante `card`.
 * @csspart cabecalho - Cabeçalho na variante `card`.
 * @csspart avatar - Bloco circular na variante `card`.
 * @csspart titulo - Bloco de título na variante `card`.
 * @csspart corpo - Contêiner de linhas na variante `card`.
 * @csspart linha - Cada linha individual de texto.
 *
 * @cssprop --ui-skeleton-fundo - Cor de fundo customizada do esqueleto
 * @cssprop --ui-skeleton-largura - Largura padrão da variante `circular`
 * @cssprop --ui-skeleton-altura - Altura padrão da variante `circular`
 */
export class UISkeleton extends SafeHTMLElement {
  static get observedAttributes() {
    return [
      'variante',
      'variant',
      'largura',
      'width',
      'altura',
      'height',
      'raio',
      'radius',
      'linhas',
      'lines',
      'count',
      'animado',
      'animated',
      'inline',
      'aria-label',
      'aria-hidden',
      'role',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private rootElement: HTMLDivElement;
  /** O que este componente escreveu em aria-hidden / role (para não sobrescrever o consumidor). */
  private _ocultoAuto = false;
  private _papelAuto = false;
  private _sincronizando = false;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowSkeleton(shadow, estilos);
    this.rootElement = shadow.querySelector('.ui-skeleton-container')!;
  }

  connectedCallback() {
    this.sincronizarAcessibilidade();
    this.syncState();
  }

  attributeChangedCallback(name: string, _old: string | null, _value: string | null) {
    if (this._sincronizando) return;
    if (name === 'aria-hidden') {
      this._ocultoAuto = false;
    } else if (name === 'role') {
      this._papelAuto = false;
    }
    this.sincronizarAcessibilidade();
    this.syncState();
  }

  /**
   * Decorativo por padrão (`aria-hidden`). Com `aria-label` vira uma região de status anunciável
   * ("Carregando tabela"). O que o consumidor definiu em aria-hidden/role é preservado.
   */
  private sincronizarAcessibilidade() {
    this._sincronizando = true;
    const rotulado = !!this.getAttribute('aria-label')?.trim();
    const ocultoDoConsumidor = this.hasAttribute('aria-hidden') && !this._ocultoAuto;
    if (rotulado) {
      if (this._ocultoAuto) this.removeAttribute('aria-hidden');
      this._ocultoAuto = false;
      if (!this.hasAttribute('role')) {
        this.setAttribute('role', 'status');
        this._papelAuto = true;
      }
    } else {
      if (this._papelAuto) this.removeAttribute('role');
      this._papelAuto = false;
      if (!ocultoDoConsumidor) {
        this.setAttribute('aria-hidden', 'true');
        this._ocultoAuto = true;
      }
    }
    this._sincronizando = false;
  }

  get variante(): VarianteSkeleton {
    const v = (this.getAttribute('variante') || this.getAttribute('variant') || 'texto').toLowerCase();
    if (v === 'circulo' || v === 'circular') return 'circular';
    if (v === 'retangulo' || v === 'retangular') return 'retangular';
    if (v === 'card') return 'card';
    return 'texto';
  }

  set variante(val: VarianteSkeleton) {
    this.setAttribute('variante', val);
  }

  get animado(): AnimacaoSkeleton {
    const a = (this.getAttribute('animado') || this.getAttribute('animated') || 'shimmer').toLowerCase();
    if (a === 'pulse' || a === 'pulso') return 'pulso';
    if (a === 'none' || a === 'nenhum' || a === 'estatico') return 'nenhum';
    return 'shimmer';
  }

  set animado(val: AnimacaoSkeleton) {
    this.setAttribute('animado', val);
  }

  get linhas(): number {
    const l = parseInt(this.getAttribute('linhas') || this.getAttribute('lines') || this.getAttribute('count') || '1', 10);
    return isNaN(l) || l < 1 ? 1 : Math.min(l, MAX_LINHAS);
  }

  set linhas(val: number) {
    this.setAttribute('linhas', String(val));
  }

  get largura(): string | null {
    return this.getAttribute('largura') ?? this.getAttribute('width');
  }

  set largura(val: string | null) {
    if (val === null || val === '') this.removeAttribute('largura');
    else this.setAttribute('largura', val);
  }

  get altura(): string | null {
    return this.getAttribute('altura') ?? this.getAttribute('height');
  }

  set altura(val: string | null) {
    if (val === null || val === '') this.removeAttribute('altura');
    else this.setAttribute('altura', val);
  }

  get raio(): string | null {
    return this.getAttribute('raio') ?? this.getAttribute('radius');
  }

  set raio(val: string | null) {
    if (val === null || val === '') this.removeAttribute('raio');
    else this.setAttribute('raio', val);
  }

  get inline(): boolean {
    return this.hasAttribute('inline');
  }

  set inline(val: boolean) {
    if (val) this.setAttribute('inline', '');
    else this.removeAttribute('inline');
  }

  private syncState() {
    const variante = this.variante;
    const animado = this.animado;
    const largura = normalizarMedida(this.getAttribute('largura') || this.getAttribute('width'));
    const altura = normalizarMedida(this.getAttribute('altura') || this.getAttribute('height'));
    const raio = normalizarMedida(this.getAttribute('raio') || this.getAttribute('radius'));
    const totalLinhas = this.linhas;

    const animClasse = animado === 'pulso'
      ? 'ui-skeleton--pulso'
      : animado === 'nenhum'
        ? 'ui-skeleton--estatico'
        : '';

    if (variante === 'card') {
      const card = document.createElement('div');
      card.className = 'ui-skeleton ui-skeleton--card';
      card.setAttribute('part', 'base');
      if (largura) card.style.width = largura;
      if (altura) card.style.height = altura;
      if (raio) card.style.borderRadius = raio;

      const media = document.createElement('div');
      media.className = `ui-skeleton ui-skeleton__card-media ${animClasse}`.trim();
      media.setAttribute('part', 'midia');

      const header = document.createElement('div');
      header.className = 'ui-skeleton__card-header';
      header.setAttribute('part', 'cabecalho');

      const avatar = document.createElement('div');
      avatar.className = `ui-skeleton ui-skeleton__card-avatar ${animClasse}`.trim();
      avatar.setAttribute('part', 'avatar');

      const title = document.createElement('div');
      title.className = `ui-skeleton ui-skeleton__card-title ${animClasse}`.trim();
      title.setAttribute('part', 'titulo');

      header.appendChild(avatar);
      header.appendChild(title);

      const body = document.createElement('div');
      body.className = 'ui-skeleton__linhas';
      body.setAttribute('part', 'corpo');

      const temLinhasExplicito =
        this.hasAttribute('linhas') || this.hasAttribute('lines') || this.hasAttribute('count');
      const linhasCard = temLinhasExplicito ? totalLinhas : 2;

      for (let i = 0; i < linhasCard; i++) {
        const linha = document.createElement('div');
        linha.className = `ui-skeleton ui-skeleton--texto ${animClasse}`.trim();
        linha.setAttribute('part', 'linha');
        body.appendChild(linha);
      }

      card.appendChild(media);
      card.appendChild(header);
      card.appendChild(body);
      this.rootElement.replaceChildren(card);
      aplicarDegradeNoElemento(this, this.rootElement);
      return;
    }

    if (totalLinhas > 1 && variante === 'texto') {
      const containerLinhas = document.createElement('div');
      containerLinhas.className = 'ui-skeleton__linhas';
      containerLinhas.setAttribute('part', 'base');

      for (let i = 0; i < totalLinhas; i++) {
        const linha = document.createElement('div');
        linha.className = `ui-skeleton ui-skeleton--texto ${animClasse}`.trim();
        linha.setAttribute('part', 'linha');
        if (altura) linha.style.height = altura;
        if (raio) linha.style.borderRadius = raio;
        containerLinhas.appendChild(linha);
      }

      if (largura) {
        containerLinhas.style.width = largura;
      }
      this.rootElement.replaceChildren(containerLinhas);
      aplicarDegradeNoElemento(this, this.rootElement);
      return;
    }

    // Item individual
    const el = document.createElement('div');
    el.className = `ui-skeleton ui-skeleton--${variante} ${animClasse}`.trim();
    el.setAttribute('part', 'base');

    if (largura) el.style.width = largura;
    if (altura) el.style.height = altura;
    if (raio) el.style.borderRadius = raio;

    this.rootElement.replaceChildren(el);
    aplicarDegradeNoElemento(this, this.rootElement);
  }
}

export class UIEsqueleto extends UISkeleton {}

definirCustomElement('ui-skeleton', UISkeleton);
definirCustomElement('ui-esqueleto', UIEsqueleto);
