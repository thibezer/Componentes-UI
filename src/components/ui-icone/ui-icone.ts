import estilos from './ui-icone.css?inline';
import { ListenerBag } from '../../core/listener-bag';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { higienizarSvg } from '../../core/svg-seguro';

export type TamanhoIcone = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | string | number;
export type CorSemanticaIcone = 'primaria' | 'secundaria' | 'erro' | 'sucesso' | 'alerta' | 'info';

const TAMANHOS_PADRAO_PX: Record<string, string> = {
  xs: '14px',
  sm: '16px',
  md: '20px',
  lg: '24px',
  xl: '32px'
};

const CORES_SEMANTICAS = new Set<string>([
  'primaria',
  'secundaria',
  'erro',
  'sucesso',
  'alerta',
  'info'
]);

const VALOR_CSS_INSEGURO = /[;{}]|url\s*\(|expression\s*\(/i;

const ICONES_SVG_NATIVOS: Record<string, string> = {
  search:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>',
  check:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
  eye:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>',
  eyeOff:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>',
  lock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>',
  trash:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
  gear:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',
  bell:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>',
  alert:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>',
  close:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>'
};

const ALIASES_ICONES: Record<string, string> = {
  'eye-off': 'eyeOff'
};

const HTML_INTERNO_ICONE =
  '<span class="ui-icone" part="base" aria-hidden="true">' +
  '<span class="ui-icone__svg" part="svg" style="display: none;"></span>' +
  '<slot></slot>' +
  '</span>';

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;
const _iconesNativosCache = new Map<string, SVGSVGElement>();

function montarShadowIcone(shadow: ShadowRoot, cssText: string): void {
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
      _templateCache.innerHTML = HTML_INTERNO_ICONE;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_ICONE}`;
}

function clonarIconeNativo(nomeBruto: string): SVGSVGElement | null {
  const chave = ALIASES_ICONES[nomeBruto] ?? nomeBruto;
  const cached = _iconesNativosCache.get(chave);
  if (cached) return cached.cloneNode(true) as SVGSVGElement;

  const markup = ICONES_SVG_NATIVOS[chave];
  if (!markup || typeof document === 'undefined') return null;

  const tpl = document.createElement('template');
  tpl.innerHTML = markup;
  const svg = tpl.content.querySelector('svg');
  if (!svg) return null;

  _iconesNativosCache.set(chave, svg);
  return svg.cloneNode(true) as SVGSVGElement;
}

/**
 * Renderizador seguro de ícones SVG com sanitização contra XSS, suporte a ícones nativos,
 * SVG customizado, conteúdo via slot e controle de tamanho e cor via tokens.
 *
 * @tag ui-icone
 *
 * @attr {string} nome - Nome de ícone nativo (`search` | `check` | `eye` | `eyeOff` | `eye-off` | `lock` | `trash` | `gear` | `bell` | `alert` | `close`) (sinônimo: `name`)
 * @attr {string} svg - Markup SVG externo higienizado automaticamente contra XSS
 * @attr {string|number} tamanho - Tamanho predefinido (`xs` | `sm` | `md` | `lg` | `xl`), número em px ou unidade CSS válida (sinônimo: `size`)
 * @attr {string} cor - Cor semântica (`primaria` | `secundaria` | `erro` | `sucesso` | `alerta` | `info`) ou cor CSS customizada (sinônimo: `color`)
 * @attr {string} label - Rótulo acessível do ícone (remove `aria-hidden` e aplica `role="img"`)
 * @attr {string} aria-label - Rótulo acessível padrão ARIA (sobrescreve `label`)
 *
 * @slot - SVG ou elemento personalizado exibido com prioridade sobre `svg` e `nome`
 *
 * @csspart base - Contêiner raiz do ícone
 * @csspart svg - Contêiner interno do SVG renderizado via `nome` ou `svg`
 *
 * @cssprop --ui-tamanho-icone - Dimensão (largura e altura) do ícone (padrão: `20px`)
 * @cssprop --ui-cor-icone - Cor customizada aplicada ao ícone
 */
export class UIIcone extends SafeHTMLElement {
  static get observedAttributes() {
    return ['tamanho', 'size', 'cor', 'color', 'nome', 'name', 'svg', 'label', 'aria-label'];
  }

  private iconContainer: HTMLSpanElement;
  private svgContainer: HTMLSpanElement;
  private slotElement: HTMLSlotElement;
  private listeners = new ListenerBag();
  private _svgProp: string | null = null;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowIcone(shadow, estilos);
    this.iconContainer = shadow.querySelector('.ui-icone')!;
    this.svgContainer = shadow.querySelector('.ui-icone__svg')!;
    this.slotElement = shadow.querySelector('slot')!;
  }

  get nome(): string | null {
    return this.getAttribute('nome') ?? this.getAttribute('name');
  }

  set nome(valor: string | null) {
    if (valor === null || valor === undefined) {
      this.removeAttribute('nome');
    } else {
      this.setAttribute('nome', String(valor));
    }
  }

  get name(): string | null {
    return this.nome;
  }

  set name(valor: string | null) {
    this.nome = valor;
  }

  get tamanho(): TamanhoIcone | null {
    return this.getAttribute('tamanho') ?? this.getAttribute('size');
  }

  set tamanho(valor: TamanhoIcone | null) {
    if (valor === null || valor === undefined) {
      this.removeAttribute('tamanho');
    } else {
      this.setAttribute('tamanho', String(valor));
    }
  }

  get size(): TamanhoIcone | null {
    return this.tamanho;
  }

  set size(valor: TamanhoIcone | null) {
    this.tamanho = valor;
  }

  get cor(): string | null {
    return this.getAttribute('cor') ?? this.getAttribute('color');
  }

  set cor(valor: string | null) {
    if (valor === null || valor === undefined) {
      this.removeAttribute('cor');
    } else {
      this.setAttribute('cor', String(valor));
    }
  }

  get color(): string | null {
    return this.cor;
  }

  set color(valor: string | null) {
    this.cor = valor;
  }

  get svg(): string | null {
    return this._svgProp ?? this.getAttribute('svg');
  }

  set svg(valor: string | null) {
    if (valor === null || valor === undefined) {
      this._svgProp = null;
      this.removeAttribute('svg');
    } else {
      this._svgProp = String(valor);
    }
    this.syncState();
  }

  get label(): string | null {
    return this.getAttribute('label');
  }

  set label(valor: string | null) {
    if (valor === null || valor === undefined) {
      this.removeAttribute('label');
    } else {
      this.setAttribute('label', String(valor));
    }
  }

  connectedCallback() {
    this.listeners.add(this.slotElement, 'slotchange', this.handleSlotChange);
    this.syncState();
  }

  disconnectedCallback() {
    this.listeners.cleanup();
  }

  attributeChangedCallback(name: string, _old: string | null, _value: string | null) {
    if (name === 'svg') {
      this._svgProp = null;
    }
    this.syncState();
  }

  private handleSlotChange = () => {
    this.syncState();
  };

  private resolveTamanhoPx(): string {
    const bruto = (this.getAttribute('tamanho') || this.getAttribute('size') || 'md').trim();
    if (!bruto) return '20px';

    const padrao = TAMANHOS_PADRAO_PX[bruto.toLowerCase()];
    if (padrao) return padrao;

    const numerico = Number(bruto);
    if (!Number.isNaN(numerico)) {
      return Number.isFinite(numerico) && numerico > 0 ? `${numerico}px` : '20px';
    }

    return VALOR_CSS_INSEGURO.test(bruto) ? '20px' : bruto;
  }

  private temConteudoSlotAtivo(): boolean {
    return this.slotElement
      .assignedNodes()
      .some(
        (node) =>
          node.nodeType === 1 || (node.nodeType === 3 && (node.textContent?.trim().length ?? 0) > 0)
      );
  }

  private syncState() {
    const tamanhoPx = this.resolveTamanhoPx();
    this.style.setProperty('--ui-tamanho-icone', tamanhoPx);

    const corBruta = (this.getAttribute('cor') || this.getAttribute('color') || '').trim();
    if (corBruta && !CORES_SEMANTICAS.has(corBruta) && !VALOR_CSS_INSEGURO.test(corBruta)) {
      this.style.setProperty('--ui-cor-icone', corBruta);
    } else {
      this.style.removeProperty('--ui-cor-icone');
    }

    const ariaLabel = this.getAttribute('aria-label')?.trim();
    const label = this.getAttribute('label')?.trim();
    const rotuloAcessivel = ariaLabel || label || '';

    if (rotuloAcessivel) {
      this.iconContainer.removeAttribute('aria-hidden');
      this.iconContainer.setAttribute('role', 'img');
      this.iconContainer.setAttribute('aria-label', rotuloAcessivel);
    } else {
      this.iconContainer.setAttribute('aria-hidden', 'true');
      this.iconContainer.removeAttribute('role');
      this.iconContainer.removeAttribute('aria-label');
    }

    const temSlotConteudo = this.temConteudoSlotAtivo();
    if (temSlotConteudo) {
      this.limparSvgContainer();
      return;
    }

    const svgBruto = this._svgProp ?? this.getAttribute('svg');
    if (svgBruto && svgBruto.trim().length > 0) {
      const svgSeguro = higienizarSvg(svgBruto);
      if (svgSeguro) {
        this.svgContainer.replaceChildren(svgSeguro);
        this.svgContainer.style.display = 'inline-flex';
        return;
      }
      this.limparSvgContainer();
      return;
    }

    const nome = (this.getAttribute('nome') || this.getAttribute('name') || '').trim();
    if (nome) {
      const svgNativo = clonarIconeNativo(nome);
      if (svgNativo) {
        this.svgContainer.replaceChildren(svgNativo);
        this.svgContainer.style.display = 'inline-flex';
        return;
      }
    }

    this.limparSvgContainer();
  }

  private limparSvgContainer() {
    this.svgContainer.replaceChildren();
    this.svgContainer.style.display = 'none';
  }
}

definirCustomElement('ui-icone', UIIcone);
